import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { authorizeApiRequest, parsePositiveInteger, serverError } from "@/lib/api";
import { pool } from "@/lib/db";
import { ensureRoomUnits } from "@/lib/room-units";
import type { PoolConnection } from "mysql2/promise";
import {
  generateRoomNumbers,
  type NumberedRoom,
  type RoomTypeInventory,
} from "@/lib/room-numbering";

export const runtime = "nodejs";

interface HotelRow extends RowDataPacket {
  id: number;
  name: string;
}

interface RoomTypeRow extends RowDataPacket, RoomTypeInventory {
  name: string;
}

interface RoomRackBooking extends RowDataPacket {
  bookingCode: string;
  guestName: string;
  roomTypeId: number;
  roomNumber: string | null;
  status: "confirmed" | "checked_in";
  checkIn: string;
  checkOut: string;
}

interface RoomRackRoom extends NumberedRoom {
  roomTypeName: string;
  state: "available" | "reserved" | "occupied" | "dirty" | "maintenance";
  booking?: RoomRackBooking;
  provisional?: boolean;
}

interface RoomUnitRow extends RowDataPacket {
  roomNumber: string;
  status: "AVAILABLE" | "OCCUPIED" | "DIRTY" | "MAINTENANCE";
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin", "staff"]);
  if ("response" in auth) return auth.response;

  const hotelId = parsePositiveInteger(request.nextUrl.searchParams.get("hotelId"));
  if (!hotelId) {
    return NextResponse.json({ error: "Pilih cabang hotel yang valid." }, { status: 400 });
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "room-rack.connect");
  }
  try {
    const [hotels] = await connection.execute<HotelRow[]>(
      "SELECT id, name FROM hotels WHERE id = ? LIMIT 1",
      [hotelId],
    );
    if (!hotels[0]) {
      return NextResponse.json({ error: "Cabang hotel tidak ditemukan." }, { status: 404 });
    }
    const [roomTypes] = await connection.execute<RoomTypeRow[]>(
      `SELECT id, name, available_rooms AS totalInventory
       FROM room_types
       WHERE hotel_id = ?
       ORDER BY id ASC`,
      [hotelId],
    );
    await ensureRoomUnits(connection, hotelId);
    const [unitRows] = await connection.execute<RoomUnitRow[]>(
      `SELECT room_number AS roomNumber, status
       FROM room_units
       WHERE hotel_id = ?`,
      [hotelId],
    );
    const typeById = new Map(roomTypes.map((roomType) => [roomType.id, roomType]));
    const unitByNumber = new Map(unitRows.map((unit) => [unit.roomNumber, unit]));
    const rooms: RoomRackRoom[] = generateRoomNumbers(roomTypes).map((room) => ({
      ...room,
      roomTypeName: typeById.get(room.roomTypeId)?.name ?? "",
      state: (() => {
        switch (unitByNumber.get(room.roomNumber)?.status) {
          case "DIRTY": return "dirty";
          case "MAINTENANCE": return "maintenance";
          case "OCCUPIED": return "occupied";
          default: return "available";
        }
      })(),
    }));
    const roomByNumber = new Map(rooms.map((room) => [room.roomNumber, room]));
    const [bookings] = await connection.execute<RoomRackBooking[]>(
      `SELECT b.booking_code AS bookingCode,
              COALESCE(b.walk_in_guest_name, u.name, 'Tamu') AS guestName,
              b.room_type_id AS roomTypeId, b.room_number AS roomNumber, b.status,
              DATE_FORMAT(b.check_in, '%Y-%m-%d') AS checkIn,
              DATE_FORMAT(b.check_out, '%Y-%m-%d') AS checkOut
       FROM bookings b
       LEFT JOIN users u ON u.id = b.user_id
       WHERE b.hotel_id = ?
         AND (
           (b.status = 'checked_in' AND b.check_in <= CURRENT_DATE() AND b.check_out > CURRENT_DATE())
           OR (b.status = 'confirmed' AND b.check_in = CURRENT_DATE())
         )
       ORDER BY b.status DESC, b.check_in ASC`,
      [hotelId],
    );
    for (const booking of bookings) {
      if (booking.status !== "checked_in" || !booking.roomNumber) continue;
      const room = roomByNumber.get(booking.roomNumber);
      if (room && room.state !== "dirty" && room.state !== "maintenance") {
        room.state = "occupied";
        room.booking = booking;
      }
    }

    let unassignedCount = 0;
    for (const booking of bookings) {
      if (booking.status !== "confirmed") continue;
      const assignedRoom = booking.roomNumber ? roomByNumber.get(booking.roomNumber) : undefined;
      const room =
        assignedRoom?.state === "available"
          ? assignedRoom
          : rooms.find(
              (candidate) =>
                candidate.roomTypeId === booking.roomTypeId &&
                candidate.state === "available",
            );
      if (!room) {
        unassignedCount += 1;
        continue;
      }
      room.state = "reserved";
      room.booking = booking;
      room.provisional = room !== assignedRoom;
    }

    return NextResponse.json({
      hotel: hotels[0],
      roomTypes: roomTypes.map((roomType, index) => ({
        id: roomType.id,
        name: roomType.name,
        floor: index + 1,
      })),
      rooms,
      unassignedCount,
    });
  } catch (error) {
    return serverError(error, "room-rack.list");
  } finally {
    connection.release();
  }
}
