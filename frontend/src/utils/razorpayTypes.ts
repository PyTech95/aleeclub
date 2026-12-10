export type CheckoutOrder = {
  mode: 'live' | 'dev_mock';
  order_id: string;
  key_id: string;
  amount: number; // paise
  currency?: string;
  event_title?: string;
  prefill?: { name?: string; email?: string; contact?: string };
};

export type CheckoutResult = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};
