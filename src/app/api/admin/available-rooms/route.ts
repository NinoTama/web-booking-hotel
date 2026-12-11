import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { authorizeApiRequest, parsePositiveInteger, serverError } from "@/lib/api";
import { pool } from "@/lib/db";
import { ensureRoomUnits } from "@/lib/room-units";
import type { PoolConnection } from "mysql2/promise";
import { generateRoomNumbers, type RoomTypeInventory } from "@/lib/room-numbering";

export const runtime = "nodejs";

interface RoomTypeRow extends RowDataPacket, RoomTypeInventory {}

interface OccupiedRoomRow extends RowDataPacket {
  roomNumber: string;
}

interface RoomUnitRow extends RowDataPacket {
  roomNumber: string;
  status: "AVAILABLE" | "OCCUPIED" | "DIRTY" | "MAINTENANCE";
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin", "manager", "staff"]);
  if ("response" in auth) return auth.response;

  const hotelId = parsePositiveInteger(request.nextUrl.searchParams.get("hotelId"));
  const roomTypeId = parsePositiveInteger(request.nextUrl.searchParams.get("roomTypeId"));
  if (!hotelId || !roomTypeId) {
    return NextResponse.json(
      { error: "hotelId dan roomTypeId wajib berupa bilangan bulat positif." },
      { status: 400 },
    );
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "admin.available-rooms.connect");
  }
  try {
    const [roomTypes] = await connection.execute<RoomTypeRow[]>(
      `SELECT id, available_rooms AS totalInventory
       FROM room_types
       WHERE hotel_id = ?
       ORDER BY id ASC`,
      [hotelId],
    );
    if (!roomTypes.some((roomType) => roomType.id === roomTypeId)) {
      return NextResponse.json({ error: "Tipe kamar tidak ditemukan pada hotel tersebut." }, { status: 404 });
    }

    await ensureRoomUnits(connection, hotelId);
    const [[unitRows], [occupiedRows]] = await Promise.all([
      connection.execute<RoomUnitRow[]>(
        `SELECT room_number AS roomNumber, status
         FROM room_units
         WHERE hotel_id = ? AND room_type_id = ?`,
        [hotelId, roomTypeId],
      ),
      connection.execute<OccupiedRoomRow[]>(
      `SELECT room_number AS roomNumber
       FROM bookings
       WHERE hotel_id = ? AND status = 'checked_in' AND room_number IS NOT NULL`,
      [hotelId],
      ),
    ]);
    const occupiedRooms = new Set(occupiedRows.map((row) => row.roomNumber));
    const unitByNumber = new Map(unitRows.map((unit) => [unit.roomNumber, unit]));
    const rooms = generateRoomNumbers(roomTypes)
      .filter((room) => room.roomTypeId === roomTypeId)
      .map(({ roomNumber }) => {
        const unit = unitByNumber.get(roomNumber);
        const isAvailable =
          unit?.status === "AVAILABLE" && !occupiedRooms.has(roomNumber);
        return {
          roomNumber,
          isAvailable,
          status: unit?.status ?? "AVAILABLE",
        };
      });

    return NextResponse.json({ rooms });
  } catch (error) {
    return serverError(error, "admin.available-rooms");
  } finally {
    connection.release();
  }
}
