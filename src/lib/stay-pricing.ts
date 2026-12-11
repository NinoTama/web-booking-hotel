export type PromoDiscountType = "PERCENT" | "FIXED";

export interface StayPrice {
  subtotal: number;
  discountAmount: number;
  tax: number;
  total: number;
}

export function calculateStayPrice(
  pricePerNight: number,
  nights: number,
  discountType: PromoDiscountType | null = null,
  discountValue = 0,
): StayPrice {
  const subtotalCents = Math.round(pricePerNight * nights * 100);
  const discountCents = Math.min(
    subtotalCents,
    discountType === "PERCENT"
      ? Math.round((subtotalCents * Math.min(discountValue, 100)) / 100)
      : Math.round(Math.max(0, discountValue) * 100),
  );
  const taxCents = Math.round(((subtotalCents - discountCents) * 11) / 100);
  return {
    subtotal: subtotalCents / 100,
    discountAmount: discountCents / 100,
    tax: taxCents / 100,
    total: (subtotalCents - discountCents + taxCents) / 100,
  };
}
