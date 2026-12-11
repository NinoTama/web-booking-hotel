import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  authorizeApiRequest,
  isDuplicateEntryError,
  parsePositiveInteger,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { parseRoomTypeInput } from "@/lib/room-type-admin";
import { pool } from "@/lib/db";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) {
    return auth.response;
  }
  const { id } = await context.params;
  const hotelId = parsePositiveInteger(id);
  if (!hotelId) {
    return NextResponse.json({ error: "Invalid hotel id." }, { status: 400 });
  }

  try {
    const [rooms] = await pool.execute<RowDataPacket[]>(
      `SELECT id, hotel_id AS hotelId, name, description, capacity,
              size_sqm AS sizeSqm, price_per_night AS pricePerNight,
              available_rooms AS availableRooms, image_url AS imageUrl, amenities
       FROM room_types WHERE hotel_id = ? ORDER BY price_per_night`,
      [hotelId],
    );
    return NextResponse.json({ roomTypes: rooms });
  } catch (error) {
    return serverError(error, "admin.room-types.list");
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) {
    return auth.response;
  }
  const { id } = await context.params;
  const hotelId = parsePositiveInteger(id);
  if (!hotelId) {
    return NextResponse.json({ error: "Invalid hotel id." }, { status: 400 });
  }
  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "A valid JSON object is required." }, { status: 400 });
  }
  const parsed = parseRoomTypeInput(body, false);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const input = parsed.input;

  try {
    const [hotels] = await pool.execute<RowDataPacket[]>(
      "SELECT id FROM hotels WHERE id = ? LIMIT 1",
      [hotelId],
    );
    if (!hotels[0]) {
      return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
    }
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO room_types
        (hotel_id, name, description, capacity, size_sqm, price_per_night,
         available_rooms, image_url, amenities)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        hotelId,
        input.name,
        input.description,
        input.capacity,
        input.sizeSqm,
        input.pricePerNight,
        input.availableRooms,
        input.imageUrl,
        input.amenities,
      ],
    );
    return NextResponse.json(
      { roomType: { id: result.insertId, hotelId, ...input } },
      { status: 201 },
    );
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "This hotel already has a room type with that name." }, { status: 409 });
    }
    return serverError(error, "admin.room-types.create");
  }
}
