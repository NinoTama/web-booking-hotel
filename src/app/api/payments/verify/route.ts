import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { authorizeApiRequest, readJsonObject, serverError } from "@/lib/api";
import { getMidtransClients, isSuccessfulMidtransStatus } from "@/lib/midtrans";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface BookingPayment extends RowDataPacket {
  id: number;
  userId: number | string | null;
  handledBy: number | string | null;
  status: string;
  totalPrice: number;
  orderId: string | null;
  paymentExpired: number;
}

function isValidOrderId(value: string): boolean {
  return /^LVL-\d{5}-\d{13}-[a-f0-9]{6}$/.test(value);
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["guest", "admin", "manager", "staff"]);
  if ("response" in auth) return auth.response;

  const body = await readJsonObject(request);
  const bookingCode =
    typeof body?.booking_code === "string" ? body.booking_code.trim().toUpperCase() : "";
  const orderId = typeof body?.order_id === "string" ? body.order_id.trim() : "";
  if (!/^LVL-\d{5}$/.test(bookingCode) || !isValidOrderId(orderId) || !orderId.startsWith(`${bookingCode}-`)) {
    return NextResponse.json({ error: "Kode booking atau order_id tidak valid." }, { status: 400 });
  }

  try {
    const { snap } = getMidtransClients();
    const transaction = await snap.transaction.status(orderId);
    if (transaction.order_id !== orderId || !transaction.transaction_status) {
      return NextResponse.json({ error: "Status transaksi tidak cocok dengan order_id." }, { status: 409 });
    }

    const connection = await pool.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;
      const [rows] = await connection.execute<BookingPayment[]>(
        `SELECT id, user_id AS userId, handled_by AS handledBy,
                status, total_price AS totalPrice,
                midtrans_order_id AS orderId,
                (payment_expired_at IS NULL
                  OR payment_expired_at <= CURRENT_TIMESTAMP) AS paymentExpired
         FROM bookings
         WHERE booking_code = ?
         LIMIT 1 FOR UPDATE`,
        [bookingCode],
      );
      const booking = rows[0];
      const isOwner = booking && String(booking.userId) === auth.session.userId;
      const isHandledWalkIn =
        booking &&
        booking.userId === null &&
        ["admin", "manager", "staff"].includes(auth.session.role) &&
        String(booking.handledBy) === auth.session.userId;
      if (!booking || (!isOwner && !isHandledWalkIn) || booking.orderId !== orderId) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json({ error: "Transaksi tidak cocok dengan booking ini." }, { status: 404 });
      }
      if (Math.round(Number(transaction.gross_amount)) !== Math.round(Number(booking.totalPrice))) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json({ error: "Nominal transaksi tidak cocok dengan booking." }, { status: 409 });
      }

      const paid = isSuccessfulMidtransStatus(
        transaction.transaction_status,
        transaction.fraud_status,
      );
      const bookingConfirmed =
        paid && booking.status === "pending" && !Number(booking.paymentExpired);
      if (bookingConfirmed) {
        await connection.execute(
          `UPDATE bookings
           SET status = 'confirmed', midtrans_transaction_status = ?
           WHERE id = ?`,
          [transaction.transaction_status, booking.id],
        );
      } else {
        await connection.execute(
          "UPDATE bookings SET midtrans_transaction_status = ? WHERE id = ?",
          [transaction.transaction_status, booking.id],
        );
      }
      await connection.commit();
      transactionStarted = false;
      return NextResponse.json({
        success: paid && booking.status === "pending" && !Number(booking.paymentExpired),
        transaction_status: transaction.transaction_status,
        booking_status: bookingConfirmed ? "confirmed" : booking.status,
      });
    } catch (error) {
      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          console.error("[payments.verify.rollback]", rollbackError);
        }
      }
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    return serverError(error, "payments.verify");
  }
}
