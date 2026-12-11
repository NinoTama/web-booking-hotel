import { randomInt } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import {
  authorizeApiRequest,
  isDuplicateEntryError,
  isValidIsoDate,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface WalkInRoom extends RowDataPacket {
  id: number;
  capacity: number;
  pricePerNight: number;
  availableRooms: number;
}

interface BookedRoomCount extends RowDataPacket {
  bookedRooms: number;
}

class WalkInRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin", "manager", "staff"]);
  if ("response" in auth) return auth.response;

  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const hotelId = typeof body.hotelId === "number" ? body.hotelId : 0;
  const roomTypeId = typeof body.roomTypeId === "number" ? body.roomTypeId : 0;
  const guestCount = typeof body.guestCount === "number" ? body.guestCount : 0;
  const guestName = typeof body.guestName === "string" ? body.guestName.trim() : "";
  const guestPhone = typeof body.guestPhone === "string" ? body.guestPhone.trim() : "";
  const checkIn = body.checkIn;
  const checkOut = body.checkOut;
  const paymentMethod = body.paymentMethod;
  const isMidtrans = paymentMethod === "MIDTRANS";

  if (
    !Number.isSafeInteger(hotelId) ||
    hotelId < 1 ||
    !Number.isSafeInteger(roomTypeId) ||
    roomTypeId < 1 ||
    !Number.isInteger(guestCount) ||
    guestCount < 1 ||
    guestCount > 10 ||
    guestName.length < 2 ||
    guestName.length > 100 ||
    guestPhone.length > 30 ||
    (paymentMethod !== "CASH" && paymentMethod !== "EDC_CARD" && !isMidtrans) ||
    !isValidIsoDate(checkIn) ||
    !isValidIsoDate(checkOut) ||
    checkOut <= checkIn
  ) {
    return NextResponse.json(
      { error: "Lengkapi identitas tamu, kamar, jumlah tamu, tanggal, dan metode pembayaran." },
      { status: 400 },
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  if (checkIn < today) {
    return NextResponse.json({ error: "Tanggal check-in tidak boleh lewat." }, { status: 400 });
  }
  const nights =
    (Date.parse(`${checkOut}T00:00:00.000Z`) -
      Date.parse(`${checkIn}T00:00:00.000Z`)) /
    86_400_000;
  if (nights > 365) {
    return NextResponse.json({ error: "Durasi menginap maksimal 365 malam." }, { status: 400 });
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "bookings.walk-in.connect");
  }

  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [rooms] = await connection.execute<WalkInRoom[]>(
      `SELECT id, capacity, price_per_night AS pricePerNight,
              available_rooms AS availableRooms
       FROM room_types
       WHERE id = ? AND hotel_id = ?
       FOR UPDATE`,
      [roomTypeId, hotelId],
    );
    const room = rooms[0];
    if (!room) {
      throw new WalkInRequestError("Tipe kamar tidak ditemukan di hotel tersebut.", 404);
    }
    if (guestCount > room.capacity) {
      throw new WalkInRequestError("Jumlah tamu melebihi kapasitas kamar.", 400);
    }

    const [counts] = await connection.execute<BookedRoomCount[]>(
      `SELECT COUNT(*) AS bookedRooms
       FROM bookings
       WHERE room_type_id = ?
         AND status IN ('pending', 'confirmed', 'checked_in')
         AND (status <> 'pending' OR payment_proof IS NOT NULL
              OR (payment_expired_at IS NOT NULL AND payment_expired_at > CURRENT_TIMESTAMP))
         AND check_in < ? AND check_out > ?`,
      [roomTypeId, checkOut, checkIn],
    );
    if (counts[0].bookedRooms >= room.availableRooms) {
      throw new WalkInRequestError("Tidak ada kamar tersedia untuk tanggal tersebut.", 409);
    }

    const subtotalCents = Math.round(Number(room.pricePerNight) * nights * 100);
    const taxCents = Math.round(subtotalCents * 0.11);
    const totalPrice = (subtotalCents + taxCents) / 100;
    let bookingCode = "";
    let inserted = false;
    for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
      bookingCode = `LVL-${randomInt(10_000, 100_000)}`;
      try {
        await connection.execute(
          `INSERT INTO bookings
            (booking_code, user_id, hotel_id, room_type_id, check_in, check_out,
             guest_count, total_price, walk_in_guest_name, walk_in_guest_phone,
             payment_method, status, handled_by, payment_expired_at)
           VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                   IF(? = 1, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE), NULL))`,
          [
            bookingCode,
            hotelId,
            roomTypeId,
            checkIn,
            checkOut,
            guestCount,
            totalPrice,
            guestName,
            guestPhone || null,
            isMidtrans ? null : paymentMethod,
            isMidtrans ? "pending" : "confirmed",
            auth.session.userId,
            isMidtrans ? 1 : 0,
          ],
        );
        inserted = true;
      } catch (error) {
        if (!isDuplicateEntryError(error)) throw error;
      }
    }
    if (!inserted) {
      throw new WalkInRequestError("Kode booking tidak dapat dibuat. Silakan coba kembali.", 503);
    }

    await connection.commit();
    transactionStarted = false;
    return NextResponse.json(
      {
        booking: {
          bookingCode,
          hotelId,
          roomTypeId,
          checkIn,
          checkOut,
          nights,
          guestCount,
          guestName,
          guestPhone: guestPhone || null,
          subtotal: subtotalCents / 100,
          taxRate: 0.11,
          tax: taxCents / 100,
          totalPrice,
          paymentMethod,
          status: isMidtrans ? "pending" : "confirmed",
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[bookings.walk-in.rollback]", rollbackError);
      }
    }
    if (error instanceof WalkInRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return serverError(error, "bookings.walk-in");
  } finally {
    connection.release();
  }
}
