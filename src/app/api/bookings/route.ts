import { randomInt } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import {
  authorizeApiRequest,
  isDuplicateEntryError,
  isValidIsoDate,
  parsePositiveInteger,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { pool } from "@/lib/db";
import { calculateStayPrice, type PromoDiscountType } from "@/lib/stay-pricing";

export const runtime = "nodejs";

interface BookingListRow extends RowDataPacket {
  id: number;
  bookingCode: string;
  hotelId: number;
  roomTypeId: number;
  hotelName: string;
  city: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  guestName: string;
  pricePerNight: number;
  discountAmount: number;
  promoCode: string | null;
  roomNumber: string | null;
  totalPrice: number;
  status: string;
  createdAt: Date;
  paymentProof: string | null;
  paymentExpiredAt: string | null;
  reviewId: number | null;
  reviewRating: number | null;
}

interface PaymentExpiryRow extends RowDataPacket {
  paymentExpiredAt: string;
}

interface RoomAvailability extends RowDataPacket {
  id: number;
  capacity: number;
  pricePerNight: number;
  availableRooms: number;
}

interface CountRow extends RowDataPacket {
  bookedRooms: number;
}

interface PromoRow extends RowDataPacket {
  id: number;
  discountType: PromoDiscountType;
  discountValue: number;
}

class BookingRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) {
    return auth.response;
  }

  const page = parsePositiveInteger(request.nextUrl.searchParams.get("page")) ?? 1;
  const pageSize = Math.min(
    parsePositiveInteger(request.nextUrl.searchParams.get("pageSize")) ?? 10,
    50,
  );
  const offset = (page - 1) * pageSize;

  try {
    const [bookings] = await pool.execute<BookingListRow[]>(
      `SELECT b.id, b.booking_code AS bookingCode,
              b.hotel_id AS hotelId, b.room_type_id AS roomTypeId, h.name AS hotelName,
              h.city, rt.name AS roomType,
              DATE_FORMAT(b.check_in, '%Y-%m-%d') AS checkIn,
              DATE_FORMAT(b.check_out, '%Y-%m-%d') AS checkOut,
              b.guest_count AS guestCount,
              COALESCE(b.walk_in_guest_name, u.name, 'Tamu') AS guestName,
              rt.price_per_night AS pricePerNight,
              b.discount_amount AS discountAmount,
              b.promo_code AS promoCode, b.room_number AS roomNumber,
              b.total_price AS totalPrice,
              b.status, b.created_at AS createdAt,
              b.payment_proof AS paymentProof,
              DATE_FORMAT(b.payment_expired_at, '%Y-%m-%dT%H:%i:%s') AS paymentExpiredAt,
              r.id AS reviewId, r.rating AS reviewRating
       FROM bookings b
       LEFT JOIN users u ON u.id = b.user_id
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
       LEFT JOIN reviews r ON r.booking_id = b.id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC
       LIMIT ? OFFSET ?`,
      [auth.session.userId, pageSize, offset],
    );
    return NextResponse.json({ bookings, page, pageSize });
  } catch (error) {
    return serverError(error, "bookings.list");
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) {
    return auth.response;
  }

  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "A valid JSON object is required." }, { status: 400 });
  }
  const hotelId = typeof body.hotelId === "number" ? body.hotelId : null;
  const roomTypeId = typeof body.roomTypeId === "number" ? body.roomTypeId : null;
  const guestCount = typeof body.guestCount === "number" ? body.guestCount : 1;
  const checkIn = body.checkIn;
  const checkOut = body.checkOut;
  const promoCode =
    typeof body.promoCode === "string" && body.promoCode.trim()
      ? body.promoCode.trim().toUpperCase()
      : null;

  if (
    !Number.isSafeInteger(hotelId) ||
    !Number.isSafeInteger(roomTypeId) ||
    !Number.isInteger(guestCount) ||
    guestCount < 1 ||
    guestCount > 10 ||
    (hotelId !== null && hotelId < 1) ||
    (roomTypeId !== null && roomTypeId < 1) ||
    (typeof body.promoCode === "string" && body.promoCode.length > 40) ||
    !isValidIsoDate(checkIn) ||
    !isValidIsoDate(checkOut) ||
    checkOut <= checkIn
  ) {
    return NextResponse.json(
      { error: "Provide valid hotel, room, guest count, and stay dates." },
      { status: 400 },
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  if (checkIn < today) {
    return NextResponse.json({ error: "Check-in date cannot be in the past." }, { status: 400 });
  }
  const nights =
    (Date.parse(`${checkOut}T00:00:00.000Z`) -
      Date.parse(`${checkIn}T00:00:00.000Z`)) /
    86_400_000;
  if (nights > 365) {
    return NextResponse.json({ error: "A booking cannot exceed 365 nights." }, { status: 400 });
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "bookings.create.connect");
  }
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [rooms] = await connection.execute<RoomAvailability[]>(
      `SELECT id, capacity, price_per_night AS pricePerNight,
              available_rooms AS availableRooms
       FROM room_types WHERE id = ? AND hotel_id = ? FOR UPDATE`,
      [roomTypeId, hotelId],
    );
    const room = rooms[0];
    if (!room) {
      throw new BookingRequestError("Room type not found for this hotel.", 404);
    }
    if (guestCount > room.capacity) {
      throw new BookingRequestError("Guest count exceeds this room's capacity.", 400);
    }

    const [counts] = await connection.execute<CountRow[]>(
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
      throw new BookingRequestError("No rooms are available for the selected dates.", 409);
    }

    let promo: PromoRow | null = null;
    if (promoCode) {
      const [promos] = await connection.execute<PromoRow[]>(
        `SELECT id, discount_type AS discountType,
                discount_value AS discountValue
         FROM promo_codes
         WHERE code = ? AND is_active = 1
           AND starts_at <= CURRENT_DATE AND ends_at >= CURRENT_DATE
           AND (max_uses IS NULL OR uses_count < max_uses)
         FOR UPDATE`,
        [promoCode],
      );
      if (!promos[0]) {
        throw new BookingRequestError("Promo code is invalid or no longer active.", 400);
      }
      promo = promos[0];
    }

    const price = calculateStayPrice(
      Number(room.pricePerNight),
      nights,
      promo?.discountType ?? null,
      Number(promo?.discountValue ?? 0),
    );

    let bookingCode = "";
    let inserted = false;
    for (let attempt = 0; attempt < 5 && !inserted; attempt += 1) {
      bookingCode = `LVL-${randomInt(10_000, 100_000)}`;
      try {
        await connection.execute(
          `INSERT INTO bookings
            (booking_code, user_id, hotel_id, room_type_id, check_in, check_out,
             guest_count, total_price, promo_code, promo_code_id, discount_amount,
             payment_expired_at, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                   DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE), 'pending')`,
          [
            bookingCode,
            auth.session.userId,
            hotelId,
            roomTypeId,
            checkIn,
            checkOut,
            guestCount,
            price.total,
            promoCode,
            promo?.id ?? null,
            price.discountAmount,
          ],
        );
        inserted = true;
      } catch (error) {
        if (!isDuplicateEntryError(error)) {
          throw error;
        }
      }
    }
    if (!inserted) {
      throw new BookingRequestError("Could not allocate a booking code. Please try again.", 503);
    }

    if (promo) {
      await connection.execute(
        "UPDATE promo_codes SET uses_count = uses_count + 1 WHERE id = ?",
        [promo.id],
      );
    }

    const [expiryRows] = await connection.execute<PaymentExpiryRow[]>(
      `SELECT DATE_FORMAT(payment_expired_at, '%Y-%m-%dT%H:%i:%s') AS paymentExpiredAt
       FROM bookings WHERE booking_code = ?`,
      [bookingCode],
    );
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
          subtotal: price.subtotal,
          discount: price.discountAmount,
          taxRate: 0.11,
          tax: price.tax,
          totalPrice: price.total,
          paymentExpiredAt: expiryRows[0].paymentExpiredAt,
          promoCode,
          status: "pending",
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[bookings.create.rollback]", rollbackError);
      }
    }
    if (error instanceof BookingRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return serverError(error, "bookings.create");
  } finally {
    connection.release();
  }
}
