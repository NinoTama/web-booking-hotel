import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { authorizeApiRequest, isValidIsoDate, isDuplicateEntryError, readJsonObject, serverError } from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface PromoRow extends RowDataPacket {
  id: number;
  code: string;
  description: string;
  discountType: "PERCENT" | "FIXED";
  discountValue: number;
  startsAt: string;
  endsAt: string;
  maxUses: number | null;
  usesCount: number;
  isActive: number;
}

function parsePromo(body: Record<string, unknown>) {
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const discountType = body.discountType;
  const discountValue = Number(body.discountValue);
  const startsAt = body.startsAt;
  const endsAt = body.endsAt;
  const maxUses =
    body.maxUses === undefined || body.maxUses === null || body.maxUses === ""
      ? null
      : Number(body.maxUses);
  const isActive = body.isActive === undefined ? true : body.isActive;

  if (
    !/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code) ||
    description.length > 255 ||
    (discountType !== "PERCENT" && discountType !== "FIXED") ||
    !Number.isFinite(discountValue) ||
    discountValue <= 0 ||
    (discountType === "PERCENT" && discountValue > 100) ||
    !isValidIsoDate(startsAt) ||
    !isValidIsoDate(endsAt) ||
    startsAt > endsAt ||
    (maxUses !== null && (!Number.isSafeInteger(maxUses) || maxUses < 1)) ||
    typeof isActive !== "boolean"
  ) {
    return null;
  }
  return {
    code,
    description,
    discountType,
    discountValue,
    discountPercent: discountType === "PERCENT" ? Math.floor(discountValue) : 0,
    startsAt,
    endsAt,
    maxUses,
    isActive: isActive ? 1 : 0,
  };
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin", "manager"]);
  if ("response" in auth) return auth.response;

  try {
    const [promos] = await pool.execute<PromoRow[]>(
      `SELECT id, code, description, discount_type AS discountType,
              discount_value AS discountValue,
              DATE_FORMAT(starts_at, '%Y-%m-%d') AS startsAt,
              DATE_FORMAT(ends_at, '%Y-%m-%d') AS endsAt,
              max_uses AS maxUses, uses_count AS usesCount, is_active AS isActive
       FROM promo_codes
       ORDER BY created_at DESC, code ASC`,
    );
    return NextResponse.json({ promos });
  } catch (error) {
    return serverError(error, "promos.list");
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin", "manager"]);
  if ("response" in auth) return auth.response;
  const body = await readJsonObject(request);
  const promo = body ? parsePromo(body) : null;
  if (!promo) {
    return NextResponse.json({ error: "Data kode promo tidak valid." }, { status: 400 });
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO promo_codes
        (code, description, discount_type, discount_value, discount_percent,
         starts_at, ends_at, max_uses, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        promo.code,
        promo.description,
        promo.discountType,
        promo.discountValue,
        promo.discountPercent,
        promo.startsAt,
        promo.endsAt,
        promo.maxUses,
        promo.isActive,
      ],
    );
    return NextResponse.json({ promo: { id: result.insertId, ...promo } }, { status: 201 });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "Kode promo tersebut sudah digunakan." }, { status: 409 });
    }
    return serverError(error, "promos.create");
  }
}
