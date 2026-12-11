import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { readJsonObject, serverError } from "@/lib/api";
import { getMidtransClients, isSuccessfulMidtransStatus } from "@/lib/midtrans";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface NotificationPayload {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
}

interface NotificationBooking extends RowDataPacket {
  id: number;
  bookingCode: string;
  status: string;
  totalPrice: number;
  orderId: string | null;
  paymentExpired: number;
}

function validSignature(payload: NotificationPayload, serverKey: string): boolean {
  if (
    typeof payload.order_id !== "string" ||
    typeof payload.status_code !== "string" ||
    typeof payload.gross_amount !== "string" ||
    typeof payload.signature_key !== "string" ||
    !/^[a-f0-9]{128}$/i.test(payload.signature_key)
  ) {
    return false;
  }
  const expected = createHash("sha512")
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`)
    .digest();
  const provided = Buffer.from(payload.signature_key, "hex");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request) as NotificationPayload | null;
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!body || !serverKey || !validSignature(body, serverKey)) {
    return NextResponse.json({ error: "Signature not valid." }, { status: 401 });
  }

  const orderId = body.order_id as string;
  if (!/^LVL-\d{5}-\d{13}-[a-f0-9]{6}$/.test(orderId)) {
    return NextResponse.json({ error: "Order ID not valid." }, { status: 400 });
  }

  try {
    const { coreApi } = getMidtransClients();
    const transaction = await coreApi.transaction.status(orderId);
    if (
      transaction.order_id !== orderId ||
      !transaction.transaction_status ||
      transaction.status_code !== body.status_code
    ) {
      return NextResponse.json({ error: "Transaction status mismatch." }, { status: 409 });
    }

    const connection: PoolConnection = await pool.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;
      const [rows] = await connection.execute<NotificationBooking[]>(
        `SELECT id, booking_code AS bookingCode, status,
                total_price AS totalPrice, midtrans_order_id AS orderId,
                (payment_expired_at IS NULL
                  OR payment_expired_at <= CURRENT_TIMESTAMP) AS paymentExpired
         FROM bookings
         WHERE midtrans_order_id = ?
         LIMIT 1 FOR UPDATE`,
        [orderId],
      );
      const booking = rows[0];
      if (!booking || booking.orderId !== orderId) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json({ error: "Booking untuk transaksi tidak ditemukan." }, { status: 404 });
      }
      if (
        Math.round(Number(transaction.gross_amount)) !== Math.round(Number(booking.totalPrice)) ||
        Math.round(Number(body.gross_amount)) !== Math.round(Number(booking.totalPrice))
      ) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json({ error: "Nominal transaksi tidak cocok." }, { status: 409 });
      }

      if (
        isSuccessfulMidtransStatus(transaction.transaction_status, transaction.fraud_status) &&
        booking.status === "pending" &&
        !Number(booking.paymentExpired)
      ) {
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
      return NextResponse.json({ status: "ok" });
    } catch (error) {
      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          console.error("[payments.notification.rollback]", rollbackError);
        }
      }
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    return serverError(error, "payments.notification");
  }
}
