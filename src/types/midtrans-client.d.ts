declare module "midtrans-client" {
  interface MidtransOptions {
    isProduction: false;
    serverKey: string;
    clientKey: string;
  }

  interface MidtransTransactionStatus {
    order_id?: string;
    transaction_status?: string;
    fraud_status?: string;
    status_code?: string;
    gross_amount?: string;
    [key: string]: unknown;
  }

  interface MidtransClientInstance {
    createTransactionToken?(parameter: Record<string, unknown>): Promise<string>;
    transaction: {
      status(orderId: string): Promise<MidtransTransactionStatus>;
    };
  }

  const midtransClient: {
    Snap: new (options: MidtransOptions) => MidtransClientInstance;
    CoreApi: new (options: MidtransOptions) => MidtransClientInstance;
  };

  export default midtransClient;
}
