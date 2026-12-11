import { CheckoutClient } from "@/components/checkout-client";

interface CheckoutPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const params = await searchParams;
  return (
    <CheckoutClient
      selection={{
        hotelId: single(params.hotelId),
        roomTypeId: single(params.roomTypeId),
        checkIn: single(params.checkIn),
        checkOut: single(params.checkOut),
        guestCount: single(params.guestCount),
      }}
    />
  );
}
