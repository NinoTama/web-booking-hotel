import { NextResponse, type NextRequest } from "next/server";
import { authorizeApiRequest } from "@/lib/api";

export async function POST(request: NextRequest) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) return auth.response;

  return NextResponse.json(
    { error: "Upload bukti pembayaran manual sudah digantikan oleh Midtrans Snap." },
    { status: 410 },
  );
}
