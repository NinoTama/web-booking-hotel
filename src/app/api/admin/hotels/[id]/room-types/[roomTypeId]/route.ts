import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  authorizeApiRequest,
  getDatabaseErrorCode,
  isDuplicateEntryError,
  parsePositiveInteger,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { parseRoomTypeInput, type RoomTypeInput } from "@/lib/room-type-admin";
import { pool } from "@/lib/db";

const fieldToColumn: Record<keyof RoomTypeInput, string> = {
  name: "name",
  description: "description",
  capacity: "capacity",
  sizeSqm: "size_sqm",
  pricePerNight: "price_per_night",
  availableRooms: "available_rooms",
  imageUrl: "image_url",
  amenities: "amenities",
};

interface RoomTypeRow extends RowDataPacket {
  id: number;
  hotelId: number;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; roomTypeId: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) {
    return auth.response;
  }
  const { id, roomTypeId } = await context.params;
  const hotelId = parsePositiveInteger(id);
  const roomId = parsePositiveInteger(roomTypeId);
  if (!hotelId || !roomId) {
    return NextResponse.json({ error: "Invalid hotel or room type id." }, { status: 400 });
  }

  try {
    const [rooms] = await pool.execute<RowDataPacket[]>(
      `SELECT id, hotel_id AS hotelId, name, description, capacity,
              size_sqm AS sizeSqm, price_per_night AS pricePerNight,
              available_rooms AS availableRooms, image_url AS imageUrl, amenities
       FROM room_types WHERE id = ? AND hotel_id = ? LIMIT 1`,
      [roomId, hotelId],
    );
    if (!rooms[0]) {
      return NextResponse.json({ error: "Room type not found." }, { status: 404 });
    }
    return NextResponse.json({ roomType: rooms[0] });
  } catch (error) {
    return serverError(error, "admin.room-types.detail");
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; roomTypeId: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) {
    return auth.response;
  }
  const { id, roomTypeId } = await context.params;
  const hotelId = parsePositiveInteger(id);
  const roomId = parsePositiveInteger(roomTypeId);
  if (!hotelId || !roomId) {
    return NextResponse.json({ error: "Invalid hotel or room type id." }, { status: 400 });
  }
  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "A valid JSON object is required." }, { status: 400 });
  }
  const parsed = parseRoomTypeInput(body, true);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const entries = Object.entries(parsed.input) as [keyof RoomTypeInput, string | number][];
  const assignments = entries.map(([key]) => `${fieldToColumn[key]} = ?`);

  try {
    const [rooms] = await pool.execute<RoomTypeRow[]>(
      "SELECT id, hotel_id AS hotelId FROM room_types WHERE id = ? AND hotel_id = ? LIMIT 1",
      [roomId, hotelId],
    );
    if (!rooms[0]) {
      return NextResponse.json({ error: "Room type not found." }, { status: 404 });
    }
    await pool.execute<ResultSetHeader>(
      `UPDATE room_types SET ${assignments.join(", ")} WHERE id = ? AND hotel_id = ?`,
      [...entries.map(([, value]) => value), roomId, hotelId],
    );
    return NextResponse.json({
      success: true,
      hotelId,
      roomTypeId: roomId,
      updatedFields: entries.map(([key]) => key),
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "This hotel already has a room type with that name." }, { status: 409 });
    }
    return serverError(error, "admin.room-types.update");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; roomTypeId: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) {
    return auth.response;
  }
  const { id, roomTypeId } = await context.params;
  const hotelId = parsePositiveInteger(id);
  const roomId = parsePositiveInteger(roomTypeId);
  if (!hotelId || !roomId) {
    return NextResponse.json({ error: "Invalid hotel or room type id." }, { status: 400 });
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      "DELETE FROM room_types WHERE id = ? AND hotel_id = ?",
      [roomId, hotelId],
    );
    if (result.affectedRows === 0) {
      return NextResponse.json({ error: "Room type not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, hotelId, roomTypeId: roomId });
  } catch (error) {
    if (getDatabaseErrorCode(error) === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json(
        { error: "This room type cannot be deleted while bookings reference it." },
        { status: 409 },
      );
    }
    return serverError(error, "admin.room-types.delete");
  }
}
