import type { NextRequest } from "next/server";
import { updateBookingStatus } from "@/lib/operations-api";

const adminTransitions = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["checked_in", "cancelled"],
  checked_in: ["completed"],
} as const;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return updateBookingStatus(request, id, ["admin", "manager", "staff"], adminTransitions);
}
