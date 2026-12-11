import type { NextRequest } from "next/server";
import { updateBookingStatus } from "@/lib/operations-api";

const frontDeskTransitions = {
  pending: ["confirmed"],
  confirmed: ["checked_in"],
  checked_in: ["completed"],
} as const;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return updateBookingStatus(request, id, ["admin", "manager", "staff"], frontDeskTransitions);
}
