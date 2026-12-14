import { Platform } from 'react-native';

/**
 * In-app fee payment (Razorpay) is switched off in the iOS app: participants register in the app and
 * the Alee Club team emails them how to pay the event fee. Android and web keep online payment.
 */
export const IN_APP_PAYMENTS = Platform.OS !== 'ios';

export const OFFLINE_FEE_NOTE = 'Our team will email you the next steps, including how to pay the registration fee.';
