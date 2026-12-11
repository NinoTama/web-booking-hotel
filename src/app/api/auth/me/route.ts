import { NextResponse, type NextRequest } from "next/server";
import { authorizeApiRequest } from "@/lib/api";

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request);
  if ("response" in auth) {
    return auth.response;
  }

  return NextResponse.json({
    user: {
      id: auth.session.userId,
      email: auth.session.email,
      role: auth.session.role,
    },
  });
}
