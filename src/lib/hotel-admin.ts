import { slugify } from "@/lib/api";

export interface HotelInput {
  slug?: string;
  name?: string;
  city?: string;
  district?: string;
  address?: string;
  description?: string;
  starRating?: number;
  coverImageUrl?: string;
}

export interface CompleteHotelInput extends HotelInput {
  slug: string;
  name: string;
  city: string;
  district: string;
  address: string;
  description: string;
  starRating: number;
  coverImageUrl: string;
}

type HotelInputResult<T extends HotelInput> =
  | { input: T }
  | { error: string };

const textFields = [
  ["name", "Hotel name", 160],
  ["city", "City", 80],
  ["district", "District", 100],
  ["address", "Address", 255],
  ["description", "Description", 2000],
] as const;

function isUnsplashImage(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "images.unsplash.com";
  } catch {
    return false;
  }
}

export function parseHotelInput(
  body: Record<string, unknown>,
  partial: false,
): HotelInputResult<CompleteHotelInput>;
export function parseHotelInput(
  body: Record<string, unknown>,
  partial: true,
): HotelInputResult<HotelInput>;
export function parseHotelInput(
  body: Record<string, unknown>,
  partial: boolean,
): HotelInputResult<HotelInput | CompleteHotelInput> {
  const input: HotelInput = {};

  for (const [key, label, maxLength] of textFields) {
    const value = body[key];
    if (value === undefined && partial) {
      continue;
    }
    if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > maxLength) {
      return { error: `${label} is required and must be at most ${maxLength} characters.` };
    }
    input[key] = value.trim();
  }

  if (body.slug !== undefined) {
    if (
      typeof body.slug !== "string" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug) ||
      body.slug.length > 120
    ) {
      return { error: "Slug must contain lowercase letters, numbers, and hyphens only." };
    }
    input.slug = body.slug;
  } else if (!partial && input.name) {
    input.slug = slugify(input.name);
  }

  if (body.starRating !== undefined || !partial) {
    const rating = body.starRating === undefined ? 4.8 : body.starRating;
    if (typeof rating !== "number" || !Number.isFinite(rating) || rating < 1 || rating > 5) {
      return { error: "Star rating must be a number from 1 to 5." };
    }
    input.starRating = rating;
  }

  const image = body.coverImageUrl;
  if (image !== undefined || !partial) {
    if (typeof image !== "string" || !isUnsplashImage(image)) {
      return { error: "A valid HTTPS image URL from images.unsplash.com is required." };
    }
    input.coverImageUrl = image;
  }

  if (partial && Object.keys(input).length === 0) {
    return { error: "At least one hotel field must be provided." };
  }

  return { input };
}
