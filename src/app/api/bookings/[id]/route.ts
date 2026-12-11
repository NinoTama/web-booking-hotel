import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { authorizeApiRequest, readJsonObject, serverError } from "@/lib/api";
import type { UserRole } from "@/lib/auth";
import { pool } from "@/lib/db";

interface BookingOwnerRow extends RowDataPacket {
  id: number;
  userId: number | string;
  status: string;
}

interface BookingDetailRow extends RowDataPacket {
  userId: number | string;
}

const staffRoles: readonly UserRole[] = ["admin", "manager", "staff"];
const bookingManagers: readonly UserRole[] = ["admin", "manager"];

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) {
    return auth.response;
  }
  const { id } = await context.params;

  try {
    const [bookings] = await pool.execute<BookingDetailRow[]>(
      `SELECT b.id, b.user_id AS userId, b.booking_code AS bookingCode, b.status,
              DATE_FORMAT(b.check_in, '%Y-%m-%d') AS checkIn,
              DATE_FORMAT(b.check_out, '%Y-%m-%d') AS checkOut,
              b.guest_count AS guestCount, b.total_price AS totalPrice,
              b.promo_code AS promoCode, b.created_at AS createdAt,
              h.id AS hotelId, h.name AS hotelName, h.city,
              rt.id AS roomTypeId, rt.name AS roomType,
              u.name AS guestName, u.email AS guestEmail
       FROM bookings b
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
       JOIN users u ON u.id = b.user_id
       WHERE b.booking_code = ? OR CAST(b.id AS CHAR) = ?
       LIMIT 1`,
      [id, id],
    );
    const booking = bookings[0];
    if (!booking) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }
    if (
      String(booking.userId) !== auth.session.userId &&
      !staffRoles.includes(auth.session.role)
    ) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }
    return NextResponse.json({ booking });
  } catch (error) {
    return serverError(error, "bookings.detail");
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) {
    return auth.response;
  }
  const body = await readJsonObject(request);
  if (body?.action !== "cancel") {
    return NextResponse.json({ error: "Only the cancel action is supported." }, { status: 400 });
  }
  const { id } = await context.params;
  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "bookings.cancel.connect");
  }
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [bookings] = await connection.execute<BookingOwnerRow[]>(
      `SELECT id, user_id AS userId, status
       FROM bookings
       WHERE booking_code = ? OR CAST(id AS CHAR) = ?
       LIMIT 1 FOR UPDATE`,
      [id, id],
    );
    const booking = bookings[0];
    if (!booking) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }
    const canManage = bookingManagers.includes(auth.session.role);
    if (String(booking.userId) !== auth.session.userId && !canManage) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }
    if (booking.status !== "pending" && booking.status !== "confirmed") {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "This booking can no longer be cancelled." }, { status: 409 });
    }

    await connection.execute(
      "UPDATE bookings SET status = 'cancelled' WHERE id = ?",
      [booking.id],
    );
    await connection.commit();
    transactionStarted = false;
    return NextResponse.json({ success: true, bookingCode: id, status: "cancelled" });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[bookings.cancel.rollback]", rollbackError);
      }
    }
    return serverError(error, "bookings.cancel");
  } finally {
    connection.release();
  }
}
