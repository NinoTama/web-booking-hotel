import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader } from "mysql2";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
} from "@/lib/auth";
import { pool } from "@/lib/db";
import {
  isDuplicateEntryError,
  readJsonObject,
  serverError,
} from "@/lib/api";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "A valid JSON object is required." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2 || name.length > 100) {
    return NextResponse.json({ error: "Name must be between 2 and 100 characters." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
    return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
  }
  if (
    password.length < 8 ||
    password.length > 128 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return NextResponse.json(
      { error: "Password must be 8 to 128 characters and at most 72 UTF-8 bytes." },
      { status: 400 },
    );
  }

  try {
    const passwordHash = await hashPassword(password);
    const [result] = await pool.execute<ResultSetHeader>(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'guest')",
      [name, email, passwordHash],
    );
    const user = { id: String(result.insertId), email, role: "guest" as const };
    const token = await createSessionToken(user);
    const response = NextResponse.json(
      { user: { ...user, name } },
      { status: 201 },
    );
    response.cookies.set(SESSION_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
    return response;
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }
    return serverError(error, "auth.register");
  }
}
