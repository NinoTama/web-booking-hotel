import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  authorizeApiRequest,
  isDuplicateEntryError,
  readJsonObject,
  serverError,
} from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface StaffUser extends RowDataPacket {
  id: number | string;
  name: string;
  email: string;
  role: "manager" | "staff";
  createdAt: string;
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) return auth.response;

  try {
    const [users] = await pool.execute<StaffUser[]>(
      `SELECT id, name, email, role,
              DATE_FORMAT(created_at, '%Y-%m-%d') AS createdAt
       FROM users
       WHERE role IN ('staff', 'manager')
       ORDER BY created_at DESC, id DESC`,
    );
    return NextResponse.json({
      users: users.map((user) => ({
        ...user,
        id: String(user.id),
        role: user.role === "staff" ? "PETUGAS" : "MANAGER",
      })),
    });
  } catch (error) {
    return serverError(error, "admin.users.list");
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) return auth.response;
  const body = await readJsonObject(request);
  if (!body) {
    return NextResponse.json({ error: "Permintaan akun tidak valid." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const requestedRole = body.role === undefined ? "PETUGAS" : body.role;
  if (name.length < 2 || name.length > 100) {
    return NextResponse.json({ error: "Nama harus berisi 2-100 karakter." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
    return NextResponse.json({ error: "Alamat email tidak valid." }, { status: 400 });
  }
  if (
    password.length < 8 ||
    password.length > 128 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return NextResponse.json(
      { error: "Password harus 8-128 karakter dan maksimal 72 byte UTF-8." },
      { status: 400 },
    );
  }
  if (requestedRole !== "PETUGAS" && requestedRole !== "MANAGER") {
    return NextResponse.json({ error: "Role harus PETUGAS atau MANAGER." }, { status: 400 });
  }

  try {
    const [existingUsers] = await pool.execute<RowDataPacket[]>(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (existingUsers.length) {
      return NextResponse.json({ error: "Email sudah terdaftar." }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    const role = requestedRole === "MANAGER" ? "manager" : "staff";
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [name, email, passwordHash, role],
    );
    return NextResponse.json(
      {
        user: {
          id: String(result.insertId),
          name,
          email,
          role: requestedRole,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return NextResponse.json({ error: "Email sudah terdaftar." }, { status: 409 });
    }
    return serverError(error, "admin.users.create");
  }
}
