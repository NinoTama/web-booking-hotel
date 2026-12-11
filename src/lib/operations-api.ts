import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import {
  authorizeApiRequest,
  isValidIsoDate,
  parsePositiveInteger,
  readJsonObject,
  serverError,
} from "@/lib/api";
import type { UserRole } from "@/lib/auth";
import { pool } from "@/lib/db";
import { generateRoomNumbers, type RoomTypeInventory } from "@/lib/room-numbering";
import { ensureRoomUnits } from "@/lib/room-units";

interface OperationsBooking extends RowDataPacket {
  id: number;
  bookingCode: string;
  hotelId: number;
  roomTypeId: number;
  guestName: string;
  guestEmail: string;
  hotelName: string;
  city: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalPrice: number;
  status: string;
  paymentProof: string | null;
  paymentExpiredAt: string | null;
  paymentExpired: number;
  guestPhone: string | null;
  guestIdNumber: string | null;
  roomNumber: string | null;
  paymentMethod: string | null;
  midtransTransactionStatus: string | null;
  handledByName: string | null;
}

interface CurrentBooking extends RowDataPacket {
  id: number;
  hotelId: number;
  roomTypeId: number;
  roomNumber: string | null;
  status: string;
  paymentProof: string | null;
  paymentMethod: string | null;
  midtransTransactionStatus: string | null;
}

interface OccupiedRoom extends RowDataPacket {
  id: number;
}

interface RoomTypeInventoryRow extends RowDataPacket, RoomTypeInventory {}

const bookingStatuses = [
  "pending",
  "confirmed",
  "checked_in",
  "completed",
  "cancelled",
] as const;

export async function listOperationsBookings(
  request: NextRequest,
  roles: readonly UserRole[],
  mode: "all" | "front-desk" = "all",
) {
  const auth = await authorizeApiRequest(request, roles);
  if ("response" in auth) {
    return auth.response;
  }

  const page = parsePositiveInteger(request.nextUrl.searchParams.get("page")) ?? 1;
  const pageSize = Math.min(
    parsePositiveInteger(request.nextUrl.searchParams.get("pageSize")) ??
      (mode === "front-desk" ? 100 : 20),
    100,
  );
  const offset = (page - 1) * pageSize;
  const conditions: string[] = [];
  const parameters: (string | number)[] = [];

  if (mode === "front-desk") {
    const requestedDate = request.nextUrl.searchParams.get("date");
    const date = requestedDate ?? new Date().toISOString().slice(0, 10);
    const filter = request.nextUrl.searchParams.get("filter") ?? "all";
    if (!isValidIsoDate(date)) {
      return NextResponse.json({ error: "Date must use YYYY-MM-DD format." }, { status: 400 });
    }
    if (filter === "check-in") {
      conditions.push("(b.check_in = ? AND b.status = 'confirmed')");
      parameters.push(date);
    } else if (filter === "check-out") {
      conditions.push("(b.check_out = ? AND b.status = 'checked_in')");
      parameters.push(date);
    } else if (filter === "all") {
      conditions.push(
        "(b.status IN ('confirmed', 'checked_in') OR (b.status = 'pending' AND (b.payment_method IN ('CASH', 'EDC_CARD') OR b.snap_token IS NOT NULL OR b.payment_proof IS NOT NULL OR b.payment_expired_at > CURRENT_TIMESTAMP)))",
      );
    } else {
      return NextResponse.json({ error: "Invalid front-desk booking filter." }, { status: 400 });
    }
  } else {
    const status = request.nextUrl.searchParams.get("status");
    if (status) {
      if (!bookingStatuses.includes(status as (typeof bookingStatuses)[number])) {
        return NextResponse.json({ error: "Invalid booking status." }, { status: 400 });
      }
      conditions.push("b.status = ?");
      parameters.push(status);
    }
  }

  const whereSql = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const priorityOrder = mode === "front-desk" ? "CASE WHEN b.status = 'pending' THEN 1 ELSE 0 END, " : "";
  try {
    const [bookings] = await pool.execute<OperationsBooking[]>(
      `SELECT b.id, b.booking_code AS bookingCode,
              b.hotel_id AS hotelId, b.room_type_id AS roomTypeId,
              COALESCE(b.walk_in_guest_name, u.name, 'Tamu') AS guestName,
              COALESCE(b.walk_in_guest_phone, u.phone) AS guestPhone,
              u.email AS guestEmail,
              h.name AS hotelName, h.city, rt.name AS roomType,
              DATE_FORMAT(b.check_in, '%Y-%m-%d') AS checkIn,
              DATE_FORMAT(b.check_out, '%Y-%m-%d') AS checkOut,
              b.guest_count AS guestCount, b.total_price AS totalPrice,
              b.status, b.payment_proof AS paymentProof,
              b.guest_id_number AS guestIdNumber, b.room_number AS roomNumber,
              b.payment_method AS paymentMethod, handler.name AS handledByName,
              b.midtrans_transaction_status AS midtransTransactionStatus,
              DATE_FORMAT(b.payment_expired_at, '%Y-%m-%dT%H:%i:%s') AS paymentExpiredAt,
              ((b.payment_expired_at IS NULL
                OR b.payment_expired_at <= CURRENT_TIMESTAMP)
                AND b.payment_proof IS NULL) AS paymentExpired
       FROM bookings b
       LEFT JOIN users u ON u.id = b.user_id
       LEFT JOIN users handler ON handler.id = b.handled_by
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
       ${whereSql}
       ORDER BY ${priorityOrder}b.check_in ASC, b.created_at DESC
       LIMIT ? OFFSET ?`,
      [...parameters, pageSize, offset],
    );
    if (mode === "front-desk") {
      const date = request.nextUrl.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
      const [summaryRows] = await pool.execute<RowDataPacket[]>(
        `SELECT
           SUM(check_in = ? AND status = 'confirmed') AS scheduledCheckIns,
           SUM(check_out = ? AND status = 'checked_in') AS scheduledCheckOuts,
           SUM(status = 'checked_in') AS currentlyStaying
         FROM bookings`,
        [date, date],
      );
      return NextResponse.json({ bookings, summary: summaryRows[0], page, pageSize });
    }
    return NextResponse.json({ bookings, page, pageSize });
  } catch (error) {
    return serverError(error, "operations.bookings.list");
  }
}

export async function updateBookingStatus(
  request: NextRequest,
  bookingIdentifier: string,
  roles: readonly UserRole[],
  transitions: Readonly<Record<string, readonly string[]>>,
) {
  const auth = await authorizeApiRequest(request, roles);
  if ("response" in auth) {
    return auth.response;
  }

  const body = await readJsonObject(request);
  if (!body || typeof body.status !== "string") {
    return NextResponse.json({ error: "A booking status is required." }, { status: 400 });
  }
  if (!bookingStatuses.includes(body.status as (typeof bookingStatuses)[number])) {
    return NextResponse.json({ error: "Invalid booking status." }, { status: 400 });
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "operations.booking-status.connect");
  }
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [bookings] = await connection.execute<CurrentBooking[]>(
      `SELECT id, hotel_id AS hotelId, room_type_id AS roomTypeId,
              room_number AS roomNumber,
              status, payment_proof AS paymentProof,
              payment_method AS paymentMethod,
              midtrans_transaction_status AS midtransTransactionStatus
       FROM bookings
       WHERE booking_code = ? OR CAST(id AS CHAR) = ?
       LIMIT 1 FOR UPDATE`,
      [bookingIdentifier, bookingIdentifier],
    );
    const booking = bookings[0];
    if (!booking) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    const allowedNextStatuses = transitions[booking.status] ?? [];
    if (!allowedNextStatuses.includes(body.status)) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json(
        { error: `Cannot change booking from ${booking.status} to ${body.status}.` },
        { status: 409 },
      );
    }

    if (body.status === "confirmed" && !booking.paymentProof) {
      if (
        booking.paymentMethod !== "CASH" &&
        booking.paymentMethod !== "EDC_CARD" &&
        booking.midtransTransactionStatus !== "settlement" &&
        booking.midtransTransactionStatus !== "capture"
      ) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json(
          { error: "Konfirmasi memerlukan bukti pembayaran yang telah diunggah." },
          { status: 409 },
        );
      }
    }

    if (body.status === "checked_in") {
      const guestIdNumber =
        typeof body.guest_id_number === "string" ? body.guest_id_number.trim() : "";
      const roomNumber = typeof body.room_number === "string" ? body.room_number.trim() : "";
      if (
        !/^\d{5,16}$/.test(guestIdNumber) ||
        !/^\d{3,20}$/.test(roomNumber)
      ) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json(
          { error: "Nomor KTP/SIM harus terdiri dari 5-16 digit angka, dan nomor kamar tidak valid." },
          { status: 400 },
        );
      }

      await connection.execute("SELECT id FROM hotels WHERE id = ? FOR UPDATE", [booking.hotelId]);
      const [roomTypes] = await connection.execute<RoomTypeInventoryRow[]>(
        `SELECT id, available_rooms AS totalInventory
         FROM room_types
         WHERE hotel_id = ?
         ORDER BY id ASC
         FOR UPDATE`,
        [booking.hotelId],
      );
      const roomBelongsToBooking = generateRoomNumbers(roomTypes).some(
        (room) => room.roomTypeId === booking.roomTypeId && room.roomNumber === roomNumber,
      );
      if (!roomBelongsToBooking) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json(
          { error: "Nomor kamar tidak sesuai dengan tipe kamar pada reservasi." },
          { status: 400 },
        );
      }

      await ensureRoomUnits(connection, booking.hotelId);
      const [roomUnits] = await connection.execute<
        (RowDataPacket & { id: number; status: string })[]
      >(
        `SELECT id, status
         FROM room_units
         WHERE hotel_id = ? AND room_type_id = ? AND room_number = ?
         LIMIT 1 FOR UPDATE`,
        [booking.hotelId, booking.roomTypeId, roomNumber],
      );
      if (!roomUnits[0] || roomUnits[0].status !== "AVAILABLE") {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json(
          { error: "Kamar tidak tersedia atau perlu dibersihkan. Pilih kamar lain." },
          { status: 409 },
        );
      }

      const [occupiedRooms] = await connection.execute<OccupiedRoom[]>(
        `SELECT id
         FROM bookings
         WHERE hotel_id = ? AND status = 'checked_in'
           AND room_number = ? AND id <> ?
         LIMIT 1
         FOR UPDATE`,
        [booking.hotelId, roomNumber, booking.id],
      );
      if (occupiedRooms.length > 0) {
        await connection.rollback();
        transactionStarted = false;
        return NextResponse.json(
          { error: "Nomor kamar tersebut sudah terisi. Pilih kamar lain." },
          { status: 409 },
        );
      }

      await connection.execute(
        `UPDATE bookings
         SET status = ?, guest_id_number = ?, room_number = ?, handled_by = ?
         WHERE id = ?`,
        [body.status, guestIdNumber, roomNumber, auth.session.userId, booking.id],
      );
      await connection.execute(
        "UPDATE room_units SET status = 'OCCUPIED' WHERE id = ?",
        [roomUnits[0].id],
      );
    } else {
      await connection.execute(
        "UPDATE bookings SET status = ?, handled_by = ? WHERE id = ?",
        [body.status, auth.session.userId, booking.id],
      );
      if (body.status === "completed" && booking.roomNumber) {
        await ensureRoomUnits(connection, booking.hotelId);
        await connection.execute(
          `UPDATE room_units
           SET status = 'DIRTY'
           WHERE hotel_id = ? AND room_number = ? AND status <> 'MAINTENANCE'`,
          [booking.hotelId, booking.roomNumber],
        );
      }
    }
    await connection.commit();
    transactionStarted = false;
    return NextResponse.json({
      success: true,
      bookingId: booking.id,
      status: body.status,
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[operations.booking-status.rollback]", rollbackError);
      }
    }
    return serverError(error, "operations.booking-status");
  } finally {
    connection.release();
  }
}

export async function getOperationsDashboard(
  request: NextRequest,
  roles: readonly UserRole[],
  includeUserCount = false,
) {
  const auth = await authorizeApiRequest(request, roles);
  if ("response" in auth) {
    return auth.response;
  }

  const requestedDate = request.nextUrl.searchParams.get("date");
  const reportDate = requestedDate ?? new Date().toISOString().slice(0, 10);
  if (!isValidIsoDate(reportDate)) {
    return NextResponse.json({ error: "Date must use YYYY-MM-DD format." }, { status: 400 });
  }

  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT
         (SELECT COUNT(*) FROM hotels) AS hotelCount,
         (SELECT COUNT(*) FROM bookings
          WHERE status IN ('pending', 'confirmed', 'checked_in')
            AND (status <> 'pending' OR payment_proof IS NOT NULL
                 OR payment_expired_at > CURRENT_TIMESTAMP)) AS activeBookings,
         (SELECT COUNT(*) FROM bookings WHERE check_in = ? AND status = 'confirmed') AS arrivalsToday,
         (SELECT COUNT(*) FROM bookings WHERE check_in = ? AND status = 'confirmed') AS scheduledCheckIns,
         (SELECT COUNT(*) FROM bookings WHERE check_out = ? AND status = 'checked_in') AS scheduledCheckOuts,
         (SELECT COUNT(*) FROM bookings WHERE status = 'checked_in') AS currentlyStaying,
         (SELECT COALESCE(SUM(total_price), 0) FROM bookings WHERE status IN ('confirmed', 'checked_in', 'completed')) AS grossRevenue,
         (SELECT COUNT(*) FROM users) AS userCount`,
      [reportDate, reportDate, reportDate],
    );
    const dashboard = rows[0];
    if (!includeUserCount) {
      delete dashboard.userCount;
    }
    return NextResponse.json({ dashboard });
  } catch (error) {
    return serverError(error, "operations.dashboard");
  }
}
