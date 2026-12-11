import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { authorizeApiRequest, serverError } from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface PaymentBooking extends RowDataPacket {
  id: number;
  userId: number | string;
  bookingCode: string;
  hotelName: string;
  city: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalPrice: number;
  status: string;
  paymentExpiresAt: number | null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) {
    return auth.response;
  }
  const { id } = await context.params;

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "booking.payment.connect");
  }

  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    await connection.execute(
      `UPDATE bookings
       SET status = 'cancelled'
       WHERE (booking_code = ? OR CAST(id AS CHAR) = ?)
         AND status = 'pending'
         AND payment_proof IS NULL
         AND COALESCE(midtrans_transaction_status, '') NOT IN ('settlement', 'capture')
         AND (payment_expired_at IS NULL OR payment_expired_at <= CURRENT_TIMESTAMP)`,
      [id, id],
    );
    const [rows] = await connection.execute<PaymentBooking[]>(
      `SELECT b.id, b.user_id AS userId, b.booking_code AS bookingCode,
              h.name AS hotelName, h.city, rt.name AS roomType,
              DATE_FORMAT(b.check_in, '%Y-%m-%d') AS checkIn,
              DATE_FORMAT(b.check_out, '%Y-%m-%d') AS checkOut,
              b.guest_count AS guestCount, b.total_price AS totalPrice,
              b.status,
              CAST(UNIX_TIMESTAMP(b.payment_expired_at) * 1000 AS UNSIGNED) AS paymentExpiresAt
       FROM bookings b
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
       WHERE b.booking_code = ? OR CAST(b.id AS CHAR) = ?
       LIMIT 1 FOR UPDATE`,
      [id, id],
    );
    const booking = rows[0];
    if (!booking || String(booking.userId) !== auth.session.userId) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    await connection.commit();
    transactionStarted = false;
    return NextResponse.json({
      booking: {
        ...booking,
        paymentExpiresAt:
          booking.paymentExpiresAt === null ? null : Number(booking.paymentExpiresAt),
      },
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[booking.payment.rollback]", rollbackError);
      }
    }
    return serverError(error, "booking.payment");
  } finally {
    connection.release();
  }
}
