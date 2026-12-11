import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  type UserRole,
  verifyPassword,
} from "@/lib/auth";
import { pool } from "@/lib/db";
import { readJsonObject, serverError } from "@/lib/api";

export const runtime = "nodejs";

interface LoginUser extends RowDataPacket {
  id: number | string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
}

export async function POST(request: NextRequest) {
  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "A valid JSON object is required." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  try {
    const [users] = await pool.execute<LoginUser[]>(
      "SELECT id, name, email, password_hash, role FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    const user = users[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const sessionUser = {
      id: String(user.id),
      email: user.email,
      role: user.role,
    };
    const token = await createSessionToken(sessionUser);
    const response = NextResponse.json({
      user: { ...sessionUser, name: user.name },
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
    return response;
  } catch (error) {
    return serverError(error, "auth.login");
  }
}
