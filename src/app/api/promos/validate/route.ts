import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import {
  authorizeApiRequest,
  isValidIsoDate,
  parsePositiveInteger,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { pool } from "@/lib/db";
import { calculateStayPrice, type PromoDiscountType } from "@/lib/stay-pricing";

export const runtime = "nodejs";

interface PromoRow extends RowDataPacket {
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
}

interface RoomRateRow extends RowDataPacket {
  pricePerNight: number;
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["guest", "admin", "manager", "staff"]);
  if ("response" in auth) return auth.response;
  const body = await readJsonObject(request);
  const code =
    typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
  const hotelId = parsePositiveInteger(String(body?.hotelId ?? ""));
  const roomTypeId = parsePositiveInteger(String(body?.roomTypeId ?? ""));
  const checkIn = body?.checkIn;
  const checkOut = body?.checkOut;
  if (
    !/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code) ||
    !hotelId ||
    !roomTypeId ||
    !isValidIsoDate(checkIn) ||
    !isValidIsoDate(checkOut) ||
    checkOut <= checkIn
  ) {
    return NextResponse.json({ error: "Masukkan kode promo, kamar, dan tanggal yang valid." }, { status: 400 });
  }
  const nights =
    (Date.parse(`${checkOut}T00:00:00.000Z`) -
      Date.parse(`${checkIn}T00:00:00.000Z`)) /
    86_400_000;
  if (checkIn < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: "Tanggal check-in tidak boleh lewat." }, { status: 400 });
  }
  if (nights < 1 || nights > 365) {
    return NextResponse.json({ error: "Durasi menginap harus 1-365 malam." }, { status: 400 });
  }

  try {
    const [[promos], [rooms]] = await Promise.all([
      pool.execute<PromoRow[]>(
        `SELECT code, discount_type AS discountType, discount_value AS discountValue
         FROM promo_codes
         WHERE code = ? AND is_active = 1
           AND starts_at <= CURRENT_DATE AND ends_at >= CURRENT_DATE
           AND (max_uses IS NULL OR uses_count < max_uses)
         LIMIT 1`,
        [code],
      ),
      pool.execute<RoomRateRow[]>(
        `SELECT price_per_night AS pricePerNight
         FROM room_types
         WHERE id = ? AND hotel_id = ?
         LIMIT 1`,
        [roomTypeId, hotelId],
      ),
    ]);
    if (!rooms[0]) {
      return NextResponse.json({ error: "Tipe kamar tidak ditemukan." }, { status: 404 });
    }
    if (!promos[0]) {
      return NextResponse.json({ error: "Kode promo tidak valid, belum berlaku, atau kuotanya habis." }, { status: 400 });
    }
    const price = calculateStayPrice(
      Number(rooms[0].pricePerNight),
      nights,
      promos[0].discountType,
      Number(promos[0].discountValue),
    );
    return NextResponse.json({
      promo: {
        code: promos[0].code,
        discountType: promos[0].discountType,
        discountValue: Number(promos[0].discountValue),
      },
      pricing: { ...price, nights },
    });
  } catch (error) {
    return serverError(error, "promos.validate");
  }
}
