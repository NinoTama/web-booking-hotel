import type { NextRequest } from "next/server";
import { listOperationsBookings } from "@/lib/operations-api";

export async function GET(request: NextRequest) {
  return listOperationsBookings(request, ["admin", "manager", "staff"], "front-desk");
}
