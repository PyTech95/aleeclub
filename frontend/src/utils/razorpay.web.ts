// Web Razorpay Checkout (checkout.js). Native version lives in razorpay.ts.
import type { CheckoutOrder, CheckoutResult } from './razorpayTypes';

export type { CheckoutOrder, CheckoutResult } from './razorpayTypes';

declare global {
  interface Window {
    Razorpay: any;
  }
}

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load Razorpay. Check your internet connection.'));
    document.body.appendChild(s);
  });
}

export async function openRazorpayCheckout(order: CheckoutOrder): Promise<CheckoutResult | null> {
  await loadScript();
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'Alee Club',
      description: order.event_title || 'Event registration',
      prefill: order.prefill || {},
      theme: { color: '#D4AF37' },
      handler: (res: any) =>
        resolve({
          razorpay_order_id: res.razorpay_order_id || order.order_id,
          razorpay_payment_id: res.razorpay_payment_id,
          razorpay_signature: res.razorpay_signature,
        }),
      modal: { ondismiss: () => resolve(null) },
    });
    rzp.on('payment.failed', (r: any) => reject(new Error(r?.error?.description || 'Payment failed')));
    rzp.open();
  });
}
