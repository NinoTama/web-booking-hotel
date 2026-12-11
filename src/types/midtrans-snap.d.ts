export {};

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        options: {
          onSuccess: (result: { order_id?: string }) => void;
          onPending: (result: { order_id?: string }) => void;
          onError: (result: { order_id?: string }) => void;
          onClose: () => void;
        },
      ) => void;
    };
  }
}
