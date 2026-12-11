import midtransClient from "midtrans-client";

export function getMidtransClients() {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY;
  if (!serverKey || !clientKey) {
    throw new Error("MIDTRANS_SERVER_KEY and NEXT_PUBLIC_MIDTRANS_CLIENT_KEY must be configured.");
  }

  const options = {
    isProduction: false as const,
    serverKey,
    clientKey,
  };

  return {
    snap: new midtransClient.Snap(options),
    coreApi: new midtransClient.CoreApi(options),
  };
}

export function isSuccessfulMidtransStatus(
  status: string | undefined,
  fraudStatus?: string,
): boolean {
  return status === "settlement" || (status === "capture" && fraudStatus === "accept");
}
