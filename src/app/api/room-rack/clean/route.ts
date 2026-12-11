import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader } from "mysql2";
import {
  authorizeApiRequest,
  parsePositiveInteger,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin", "staff"]);
  if ("response" in auth) return auth.response;
  const body = await readJsonObject(request);
  const hotelId =
    typeof body?.hotelId === "number"
      ? body.hotelId
      : parsePositiveInteger(String(body?.hotelId ?? ""));
  const roomNumber =
    typeof body?.roomNumber === "string" ? body.roomNumber.trim() : "";
  if (!hotelId || !/^\d{3,20}$/.test(roomNumber)) {
    return NextResponse.json({ error: "Cabang dan nomor kamar tidak valid." }, { status: 400 });
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE room_units
       SET status = 'AVAILABLE'
       WHERE hotel_id = ? AND room_number = ? AND status = 'DIRTY'`,
      [hotelId, roomNumber],
    );
    if (!result.affectedRows) {
      return NextResponse.json({ error: "Kamar tidak ditemukan atau statusnya bukan Perlu Dibersihkan." }, { status: 409 });
    }
    return NextResponse.json({ success: true, roomNumber, status: "AVAILABLE" });
  } catch (error) {
    return serverError(error, "room-rack.clean");
  }
}
