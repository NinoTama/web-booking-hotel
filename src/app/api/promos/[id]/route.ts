import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  authorizeApiRequest,
  isDuplicateEntryError,
  isValidIsoDate,
  parsePositiveInteger,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface CurrentPromo extends RowDataPacket {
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin", "manager"]);
  if ("response" in auth) return auth.response;
  const { id: rawId } = await context.params;
  const id = parsePositiveInteger(rawId);
  const body = await readJsonObject(request);
  if (!id || !body) {
    return NextResponse.json({ error: "ID dan data promo tidak valid." }, { status: 400 });
  }

  try {
    const [rows] = await pool.execute<CurrentPromo[]>(
      `SELECT code, description, discount_type AS discountType,
              discount_value AS discountValue,
              DATE_FORMAT(starts_at, '%Y-%m-%d') AS startsAt,
              DATE_FORMAT(ends_at, '%Y-%m-%d') AS endsAt,
              max_uses AS maxUses, uses_count AS usesCount, is_active AS isActive
       FROM promo_codes WHERE id = ? LIMIT 1`,
      [id],
    );
    const current = rows[0];
    if (!current) return NextResponse.json({ error: "Kode promo tidak ditemukan." }, { status: 404 });

    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : current.code;
    const description = typeof body.description === "string" ? body.description.trim() : current.description;
    const discountType = body.discountType ?? current.discountType;
    const discountValue =
      body.discountValue === undefined ? Number(current.discountValue) : Number(body.discountValue);
    const startsAt = body.startsAt ?? current.startsAt;
    const endsAt = body.endsAt ?? current.endsAt;
    const maxUses =
      body.maxUses === undefined
        ? current.maxUses
        : body.maxUses === null || body.maxUses === ""
          ? null
          : Number(body.maxUses);
    const isActive = body.isActive === undefined ? Boolean(current.isActive) : body.isActive;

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
      (maxUses !== null && (!Number.isSafeInteger(maxUses) || maxUses < Number(current.usesCount))) ||
      typeof isActive !== "boolean"
    ) {
      return NextResponse.json({ error: "Data kode promo tidak valid." }, { status: 400 });
    }

    await pool.execute<ResultSetHeader>(
      `UPDATE promo_codes
       SET code = ?, description = ?, discount_type = ?, discount_value = ?,
           discount_percent = ?, starts_at = ?, ends_at = ?, max_uses = ?, is_active = ?
       WHERE id = ?`,
      [
        code,
        description,
        discountType,
        discountValue,
        discountType === "PERCENT" ? Math.floor(discountValue) : 0,
        startsAt,
        endsAt,
        maxUses,
        isActive ? 1 : 0,
        id,
      ],
    );
    return NextResponse.json({ success: true, id });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "Kode promo tersebut sudah digunakan." }, { status: 409 });
    }
    return serverError(error, "promos.update");
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin", "manager"]);
  if ("response" in auth) return auth.response;
  const { id: rawId } = await context.params;
  const id = parsePositiveInteger(rawId);
  if (!id) return NextResponse.json({ error: "ID promo tidak valid." }, { status: 400 });

  try {
    const [existing] = await pool.execute<RowDataPacket[]>(
      "SELECT id FROM promo_codes WHERE id = ? LIMIT 1",
      [id],
    );
    if (!existing.length) {
      return NextResponse.json({ error: "Kode promo tidak ditemukan." }, { status: 404 });
    }
    await pool.execute<ResultSetHeader>(
      "UPDATE promo_codes SET is_active = 0 WHERE id = ?",
      [id],
    );
    return NextResponse.json({ success: true, disabled: true });
  } catch (error) {
    return serverError(error, "promos.delete");
  }
}
