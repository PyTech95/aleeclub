// Native (Android / iOS) Razorpay Checkout. The web version lives in razorpay.web.ts.
import RazorpayCheckout from 'react-native-razorpay';
import type { CheckoutOrder, CheckoutResult } from './razorpayTypes';

export type { CheckoutOrder, CheckoutResult } from './razorpayTypes';

export async function openRazorpayCheckout(order: CheckoutOrder): Promise<CheckoutResult | null> {
  try {
    const res: any = await RazorpayCheckout.open({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'Alee Club',
      description: order.event_title || 'Event registration',
      prefill: order.prefill || {},
      theme: { color: '#D4AF37' },
    });
    return {
      razorpay_order_id: res.razorpay_order_id || order.order_id,
      razorpay_payment_id: res.razorpay_payment_id,
      razorpay_signature: res.razorpay_signature,
    };
  } catch (e: any) {
    // code 0 / 2 = user closed the checkout
    const desc = e?.description || e?.error?.description;
    if (e?.code === 0 || e?.code === 2 || /cancel/i.test(desc || '')) return null;
    throw new Error(desc || 'Payment failed');
  }
}
