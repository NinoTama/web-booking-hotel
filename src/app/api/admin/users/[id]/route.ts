import { NextResponse, type NextRequest } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { authorizeApiRequest, serverError } from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeApiRequest(request, ["admin"]);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  if (!/^[1-9]\d{0,19}$/.test(id)) {
    return NextResponse.json({ error: "ID akun tidak valid." }, { status: 400 });
  }
  if (id === auth.session.userId) {
    return NextResponse.json({ error: "Akun yang sedang digunakan tidak dapat dihapus." }, { status: 409 });
  }

  let connection: PoolConnection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    return serverError(error, "admin.users.delete.connect");
  }

  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [users] = await connection.execute<
      (RowDataPacket & { name: string; phone: string | null })[]
    >(
      "SELECT name, phone FROM users WHERE id = ? AND role IN ('staff', 'manager') LIMIT 1 FOR UPDATE",
      [id],
    );
    const user = users[0];
    if (!user) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Akun Petugas/Manager tidak ditemukan." }, { status: 404 });
    }

    await connection.execute(
      `UPDATE bookings
       SET walk_in_guest_name = COALESCE(walk_in_guest_name, ?),
           walk_in_guest_phone = COALESCE(walk_in_guest_phone, ?),
           user_id = NULL
       WHERE user_id = ?`,
      [user.name, user.phone, id],
    );
    const [result] = await connection.execute<ResultSetHeader>(
      "DELETE FROM users WHERE id = ? AND role IN ('staff', 'manager')",
      [id],
    );
    if (!result.affectedRows) {
      await connection.rollback();
      transactionStarted = false;
      return NextResponse.json({ error: "Akun Petugas/Manager tidak ditemukan." }, { status: 404 });
    }
    await connection.commit();
    transactionStarted = false;
    return NextResponse.json({ success: true });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("[admin.users.delete.rollback]", rollbackError);
      }
    }
    return serverError(error, "admin.users.delete");
  } finally {
    connection.release();
  }
}
