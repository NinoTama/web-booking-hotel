import { PaymentClient } from "@/components/payment-client";

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ bookingCode: string }>;
}) {
  const { bookingCode } = await params;
  return <PaymentClient bookingCode={bookingCode} />;
}
