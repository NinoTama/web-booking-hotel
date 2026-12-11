import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { authorizeApiRequest, readJsonObject, serverError } from "@/lib/api";
import { getMidtransClients } from "@/lib/midtrans";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface PaymentBooking extends RowDataPacket {
  id: number;
  userId: number | string | null;
  handledBy: number | string | null;
  bookingCode: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string | null;
  hotelName: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  pricePerNight: number;
  totalPrice: number;
  status: string;
  paymentExpired: number;
  paymentExpiresAt: number | null;
  snapToken: string | null;
  midtransOrderId: string | null;
  midtransTransactionStatus: string | null;
}

interface BookingUpdateResult extends RowDataPacket {
  snapToken: string;
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["guest", "admin", "manager", "staff"]);
  if ("response" in auth) return auth.response;

  const body = await readJsonObject(request);
  const bookingCode =
    typeof body?.booking_code === "string" ? body.booking_code.trim().toUpperCase() : "";
  if (!/^LVL-\d{5}$/.test(bookingCode)) {
    return NextResponse.json({ error: "Kode booking tidak valid." }, { status: 400 });
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "payments.create-snap.connect");
  }

  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.execute<PaymentBooking[]>(
      `SELECT b.id, b.user_id AS userId, b.handled_by AS handledBy,
              b.booking_code AS bookingCode,
              COALESCE(b.walk_in_guest_name, u.name, 'Tamu') AS guestName,
              u.email AS guestEmail, u.phone AS guestPhone,
              h.name AS hotelName, rt.name AS roomType,
              rt.price_per_night AS pricePerNight,
              DATE_FORMAT(b.check_in, '%Y-%m-%d') AS checkIn,
              DATE_FORMAT(b.check_out, '%Y-%m-%d') AS checkOut,
              b.total_price AS totalPrice, b.status,
              (b.payment_expired_at IS NULL
                OR b.payment_expired_at <= CURRENT_TIMESTAMP) AS paymentExpired,
              CAST(UNIX_TIMESTAMP(b.payment_expired_at) * 1000 AS UNSIGNED) AS paymentExpiresAt,
              b.snap_token AS snapToken, b.midtrans_order_id AS midtransOrderId,
              b.midtrans_transaction_status AS midtransTransactionStatus
       FROM bookings b
       LEFT JOIN users u ON u.id = b.user_id
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
       WHERE b.booking_code = ?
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
    if (!booking || (!isOwner && !isHandledWalkIn)) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking tidak ditemukan." }, { status: 404 });
    }
    if (booking.status !== "pending") {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking ini tidak lagi menunggu pembayaran." }, { status: 409 });
    }
    if (Number(booking.paymentExpired)) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Waktu pembayaran telah berakhir." }, { status: 410 });
    }

    const terminalStatuses = new Set(["cancel", "deny", "expire", "failure"]);
    if (
      booking.snapToken &&
      booking.midtransOrderId &&
      !terminalStatuses.has(booking.midtransTransactionStatus ?? "")
    ) {
      await connection.commit();
      transactionStarted = false;
      return NextResponse.json({
        token: booking.snapToken,
        order_id: booking.midtransOrderId,
      });
    }

    const { snap } = getMidtransClients();
    if (!snap.createTransactionToken) {
      throw new Error("Midtrans Snap token creation is unavailable.");
    }
    const timestamp = Date.now();
    const randomSuffix = randomBytes(3).toString("hex");
    const orderId = `${booking.bookingCode}-${timestamp}-${randomSuffix}`;
    const stayNights =
      (Date.parse(`${booking.checkOut}T00:00:00.000Z`) -
        Date.parse(`${booking.checkIn}T00:00:00.000Z`)) /
      86_400_000;
    const grossAmount = Math.round(Number(booking.pricePerNight) * stayNights);
    if (!Number.isSafeInteger(grossAmount) || grossAmount < 1) {
      throw new Error(`Invalid gross amount for booking ${booking.bookingCode}.`);
    }
    const remainingMinutes = Math.max(
      1,
      Math.ceil(((booking.paymentExpiresAt ?? Date.now() + 15 * 60 * 1000) - Date.now()) / 60_000),
    );
    const token = await snap.createTransactionToken({
      transaction_details: {
        order_id: orderId,
        gross_amount: grossAmount,
      },
      item_details: [
        {
          id: booking.bookingCode,
          price: grossAmount,
          quantity: 1,
          name: `${booking.hotelName} - ${booking.roomType}`.slice(0, 50),
        },
      ],
      customer_details: {
        first_name: booking.guestName.slice(0, 50),
        ...(booking.guestEmail ? { email: booking.guestEmail } : {}),
        ...(booking.guestPhone ? { phone: booking.guestPhone } : {}),
      },
      expiry: {
        start_time: `${new Date().toISOString().replace("T", " ").slice(0, 19)} +0000`,
        unit: "minute",
        duration: remainingMinutes,
      },
      custom_field1: booking.bookingCode,
    });

    await connection.execute(
      `UPDATE bookings
       SET total_price = ?, snap_token = ?, midtrans_order_id = ?,
           midtrans_transaction_status = 'pending'
       WHERE id = ?`,
      [grossAmount, token, orderId, booking.id],
    );
    const [updatedRows] = await connection.execute<BookingUpdateResult[]>(
      "SELECT snap_token AS snapToken FROM bookings WHERE id = ?",
      [booking.id],
    );
    await connection.commit();
    transactionStarted = false;
    return NextResponse.json({ token: updatedRows[0].snapToken, order_id: orderId });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[payments.create-snap.rollback]", rollbackError);
      }
    }
    return serverError(error, "payments.create-snap");
  } finally {
    connection.release();
  }
}
