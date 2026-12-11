import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import {
  authorizeApiRequest,
  isDuplicateEntryError,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface ReviewBooking extends RowDataPacket {
  id: number;
  hotelId: number;
  status: string;
}

interface ExistingReview extends RowDataPacket {
  id: number;
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) return auth.response;

  const body = await readJsonObject(request);
  const bookingCode =
    typeof body?.bookingCode === "string" ? body.bookingCode.trim().toUpperCase() : "";
  const rating = body?.rating;
  const comment = typeof body?.comment === "string" ? body.comment.trim() : "";
  if (
    !/^LVL-\d{5}$/.test(bookingCode) ||
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    comment.length < 1 ||
    comment.length > 2000
  ) {
    return NextResponse.json(
      { error: "Kode booking, rating 1-5, dan komentar (maksimal 2000 karakter) wajib valid." },
      { status: 400 },
    );
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "reviews.create.connect");
  }

  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [bookings] = await connection.execute<ReviewBooking[]>(
      `SELECT id, hotel_id AS hotelId, status
       FROM bookings
       WHERE booking_code = ? AND user_id = ?
       LIMIT 1 FOR UPDATE`,
      [bookingCode, auth.session.userId],
    );
    const booking = bookings[0];
    if (!booking) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking tidak ditemukan." }, { status: 404 });
    }
    if (booking.status !== "completed") {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json(
        { error: "Ulasan hanya dapat diberikan setelah check-out selesai." },
        { status: 409 },
      );
    }

    const [existingReviews] = await connection.execute<ExistingReview[]>(
      "SELECT id FROM reviews WHERE booking_id = ? LIMIT 1",
      [booking.id],
    );
    if (existingReviews.length > 0) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking ini sudah memiliki ulasan." }, { status: 409 });
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO reviews (booking_id, hotel_id, user_id, rating, comment)
       VALUES (?, ?, ?, ?, ?)`,
      [booking.id, booking.hotelId, auth.session.userId, rating, comment],
    );
    await connection.commit();
    transactionStarted = false;
    return NextResponse.json(
      { review: { id: result.insertId, bookingCode, rating, comment } },
      { status: 201 },
    );
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[reviews.create.rollback]", rollbackError);
      }
    }
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "Booking ini sudah memiliki ulasan." }, { status: 409 });
    }
    return serverError(error, "reviews.create");
  } finally {
    connection.release();
  }
}
