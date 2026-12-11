import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { generateRoomNumbers } from "@/lib/room-numbering";

interface RoomTypeInventoryRow extends RowDataPacket {
  id: number;
  totalInventory: number;
}

export async function ensureRoomUnits(
  connection: PoolConnection,
  hotelId: number,
): Promise<void> {
  const [roomTypes] = await connection.execute<RoomTypeInventoryRow[]>(
    `SELECT id, available_rooms AS totalInventory
     FROM room_types
     WHERE hotel_id = ?
     ORDER BY id ASC`,
    [hotelId],
  );
  const rooms = generateRoomNumbers(roomTypes);
  if (!rooms.length) return;

  const values = rooms.flatMap((room) => [hotelId, room.roomTypeId, room.roomNumber]);
  const placeholders = rooms.map(() => "(?, ?, ?, 'AVAILABLE')").join(", ");
  await connection.execute<ResultSetHeader>(
    `INSERT IGNORE INTO room_units (hotel_id, room_type_id, room_number, status)
     VALUES ${placeholders}`,
    values,
  );
}
