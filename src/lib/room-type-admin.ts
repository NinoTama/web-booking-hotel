export interface RoomTypeInput {
  name?: string;
  description?: string;
  capacity?: number;
  sizeSqm?: number;
  pricePerNight?: number;
  availableRooms?: number;
  imageUrl?: string;
  amenities?: string;
}

export interface CompleteRoomTypeInput extends RoomTypeInput {
  name: string;
  description: string;
  capacity: number;
  sizeSqm: number;
  pricePerNight: number;
  availableRooms: number;
  imageUrl: string;
  amenities: string;
}

type RoomTypeInputResult<T extends RoomTypeInput> =
  | { input: T }
  | { error: string };

function isUnsplashImage(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "images.unsplash.com";
  } catch {
    return false;
  }
}

export function parseRoomTypeInput(
  body: Record<string, unknown>,
  partial: false,
): RoomTypeInputResult<CompleteRoomTypeInput>;
export function parseRoomTypeInput(
  body: Record<string, unknown>,
  partial: true,
): RoomTypeInputResult<RoomTypeInput>;
export function parseRoomTypeInput(
  body: Record<string, unknown>,
  partial: boolean,
): RoomTypeInputResult<RoomTypeInput | CompleteRoomTypeInput> {
  const input: RoomTypeInput = {};

  if (body.name !== undefined || !partial) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 100) {
      return { error: "Room name is required and must be at most 100 characters." };
    }
    input.name = body.name.trim();
  }

  if (body.description !== undefined || !partial) {
    if (
      typeof body.description !== "string" ||
      !body.description.trim() ||
      body.description.trim().length > 2000
    ) {
      return { error: "Room description is required and must be at most 2000 characters." };
    }
    input.description = body.description.trim();
  }

  if (body.capacity !== undefined || !partial) {
    const capacity = body.capacity === undefined ? 2 : body.capacity;
    if (typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 1 || capacity > 10) {
      return { error: "Room capacity must be an integer from 1 to 10." };
    }
    input.capacity = capacity;
  }

  if (body.sizeSqm !== undefined || !partial) {
    if (typeof body.sizeSqm !== "number" || !Number.isFinite(body.sizeSqm) || body.sizeSqm < 1 || body.sizeSqm > 1000) {
      return { error: "Room size must be a number from 1 to 1000 square meters." };
    }
    input.sizeSqm = body.sizeSqm;
  }

  if (body.pricePerNight !== undefined || !partial) {
    if (
      typeof body.pricePerNight !== "number" ||
      !Number.isFinite(body.pricePerNight) ||
      body.pricePerNight <= 0 ||
      body.pricePerNight > 1_000_000_000
    ) {
      return { error: "Nightly price must be greater than zero and at most 1,000,000,000." };
    }
    input.pricePerNight = body.pricePerNight;
  }

  if (body.availableRooms !== undefined || !partial) {
    const availableRooms = body.availableRooms === undefined ? 5 : body.availableRooms;
    if (
      typeof availableRooms !== "number" ||
      !Number.isInteger(availableRooms) ||
      availableRooms < 0 ||
      availableRooms > 1000
    ) {
      return { error: "Available rooms must be an integer from 0 to 1000." };
    }
    input.availableRooms = availableRooms;
  }

  if (body.imageUrl !== undefined || !partial) {
    if (typeof body.imageUrl !== "string" || !isUnsplashImage(body.imageUrl)) {
      return { error: "A valid HTTPS image URL from images.unsplash.com is required." };
    }
    input.imageUrl = body.imageUrl;
  }

  if (body.amenities !== undefined || !partial) {
    const amenities = body.amenities === undefined ? "" : body.amenities;
    if (typeof amenities !== "string" || amenities.length > 1000) {
      return { error: "Amenities must be a string of at most 1000 characters." };
    }
    input.amenities = amenities.trim();
  }

  if (partial && Object.keys(input).length === 0) {
    return { error: "At least one room type field must be provided." };
  }
  return { input };
}
