import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";
import { serverError } from "@/lib/api";

interface HotelDetail extends RowDataPacket {
  id: number;
  slug: string;
  name: string;
  city: string;
  district: string;
  address: string;
  description: string;
  starRating: number;
  coverImageUrl: string;
}

interface RoomType extends RowDataPacket {
  id: number;
  name: string;
  description: string;
  capacity: number;
  sizeSqm: number;
  pricePerNight: number;
  availableRooms: number;
  imageUrl: string;
  amenities: string;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const hotelId = /^\d+$/.test(id) ? Number(id) : null;

  try {
    const [hotels] = await pool.execute<HotelDetail[]>(
      `SELECT id, slug, name, city, district, address, description,
              star_rating AS starRating, cover_image_url AS coverImageUrl
       FROM hotels WHERE ${hotelId ? "id = ?" : "slug = ?"} LIMIT 1`,
      [hotelId ?? id],
    );
    const hotel = hotels[0];
    if (!hotel) {
      return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
    }

    const [roomTypes] = await pool.execute<RoomType[]>(
      `SELECT id, name, description, capacity, size_sqm AS sizeSqm,
              price_per_night AS pricePerNight, available_rooms AS availableRooms,
              image_url AS imageUrl, amenities
       FROM room_types WHERE hotel_id = ? ORDER BY price_per_night`,
      [hotel.id],
    );
    return NextResponse.json({
      hotel: {
        ...hotel,
        roomTypes,
      },
    });
  } catch (error) {
    return serverError(error, "hotels.detail");
  }
}
