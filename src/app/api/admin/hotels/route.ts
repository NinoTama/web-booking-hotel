import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  authorizeApiRequest,
  isDuplicateEntryError,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { parseHotelInput } from "@/lib/hotel-admin";
import { pool } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) {
    return auth.response;
  }

  try {
    const [hotels] = await pool.execute<RowDataPacket[]>(
      `SELECT h.id, h.slug, h.name, h.city, h.district, h.address,
              h.description, h.star_rating AS starRating,
              h.cover_image_url AS coverImageUrl,
              (SELECT COUNT(*) FROM room_types rt WHERE rt.hotel_id = h.id) AS roomTypeCount
       FROM hotels h ORDER BY h.city, h.name`,
    );
    return NextResponse.json({ hotels });
  } catch (error) {
    return serverError(error, "admin.hotels.list");
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) {
    return auth.response;
  }

  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "A valid JSON object is required." }, { status: 400 });
  }
  const parsed = parseHotelInput(body, false);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { input } = parsed;
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO hotels
        (slug, name, city, district, address, description, star_rating, cover_image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.slug,
        input.name,
        input.city,
        input.district,
        input.address,
        input.description,
        input.starRating,
        input.coverImageUrl,
      ],
    );
    return NextResponse.json(
      { hotel: { id: result.insertId, ...input } },
      { status: 201 },
    );
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "A hotel with this slug already exists." }, { status: 409 });
    }
    return serverError(error, "admin.hotels.create");
  }
}
