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
import { parseHotelInput, type HotelInput } from "@/lib/hotel-admin";
import { pool } from "@/lib/db";

const fieldToColumn: Record<keyof HotelInput, string> = {
  slug: "slug",
  name: "name",
  city: "city",
  district: "district",
  address: "address",
  description: "description",
  starRating: "star_rating",
  coverImageUrl: "cover_image_url",
};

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
    const [hotels] = await pool.execute<RowDataPacket[]>(
      `SELECT id, slug, name, city, district, address, description,
              star_rating AS starRating, cover_image_url AS coverImageUrl
       FROM hotels WHERE id = ? LIMIT 1`,
      [hotelId],
    );
    if (!hotels[0]) {
      return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
    }
    return NextResponse.json({ hotel: hotels[0] });
  } catch (error) {
    return serverError(error, "admin.hotels.detail");
  }
}

export async function PATCH(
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
  const parsed = parseHotelInput(body, true);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const entries = Object.entries(parsed.input) as [keyof HotelInput, string | number][];
  const assignments = entries.map(([key]) => `${fieldToColumn[key]} = ?`);

  try {
    const [existing] = await pool.execute<RowDataPacket[]>(
      "SELECT id FROM hotels WHERE id = ? LIMIT 1",
      [hotelId],
    );
    if (!existing[0]) {
      return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
    }
    await pool.execute<ResultSetHeader>(
      `UPDATE hotels SET ${assignments.join(", ")} WHERE id = ?`,
      [...entries.map(([, value]) => value), hotelId],
    );
    return NextResponse.json({ success: true, hotelId, updatedFields: entries.map(([key]) => key) });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "A hotel with this slug already exists." }, { status: 409 });
    }
    return serverError(error, "admin.hotels.update");
  }
}

export async function DELETE(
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
    const [result] = await pool.execute<ResultSetHeader>(
      "DELETE FROM hotels WHERE id = ?",
      [hotelId],
    );
    if (result.affectedRows === 0) {
      return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true, hotelId });
  } catch (error) {
    if (getDatabaseErrorCode(error) === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json(
        { error: "This hotel cannot be deleted while bookings reference it." },
        { status: 409 },
      );
    }
    return serverError(error, "admin.hotels.delete");
  }
}
