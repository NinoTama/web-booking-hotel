import type { NextRequest } from "next/server";
import { getOperationsDashboard } from "@/lib/operations-api";

export async function GET(request: NextRequest) {
  return getOperationsDashboard(request, ["admin", "manager"]);
}
