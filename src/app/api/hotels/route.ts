import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";
import { serverError } from "@/lib/api";

interface HotelSummary extends RowDataPacket {
  id: number;
  slug: string;
  name: string;
  city: string;
  district: string;
  address: string;
  description: string;
  starRating: number;
  coverImageUrl: string;
  startingPrice: number | null;
}

export async function GET(request: NextRequest) {
  const city = request.nextUrl.searchParams.get("city")?.trim();
  const search = request.nextUrl.searchParams.get("q")?.trim();
  const where: string[] = [];
  const parameters: string[] = [];

  if (city) {
    where.push("h.city = ?");
    parameters.push(city);
  }
  if (search) {
    where.push("(h.name LIKE ? OR h.city LIKE ? OR h.district LIKE ?)");
    const term = `%${search.slice(0, 100)}%`;
    parameters.push(term, term, term);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  try {
    const [hotels] = await pool.execute<HotelSummary[]>(
      `SELECT h.id, h.slug, h.name, h.city, h.district, h.address,
              h.description, h.star_rating AS starRating,
              h.cover_image_url AS coverImageUrl,
              (SELECT MIN(rt.price_per_night) FROM room_types rt WHERE rt.hotel_id = h.id) AS startingPrice,
              COALESCE((SELECT AVG(rv.rating) FROM reviews rv WHERE rv.hotel_id = h.id), 0) AS averageRating,
              (SELECT COUNT(*) FROM reviews rv WHERE rv.hotel_id = h.id) AS reviewCount
       FROM hotels h ${whereSql}
       ORDER BY h.city, h.name`,
      parameters,
    );
    return NextResponse.json({ hotels });
  } catch (error) {
    return serverError(error, "hotels.list");
  }
}
