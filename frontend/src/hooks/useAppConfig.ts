import { useEffect, useState } from 'react';
import { api } from '../api';

export type AppConfig = {
  phone_otp_enabled: boolean;
  password_reset_enabled: boolean;
  apple_sign_in_enabled: boolean;
  google_sign_in_enabled: boolean;
  ai_scoring_enabled: boolean;
  payments_mode: 'live' | 'dev_mock' | 'disabled';
  razorpay_key_id: string | null;
};

const DEFAULTS: AppConfig = {
  phone_otp_enabled: false,
  password_reset_enabled: true,
  apple_sign_in_enabled: true,
  google_sign_in_enabled: true,
  ai_scoring_enabled: false,
  payments_mode: 'live',
  razorpay_key_id: null,
};

let cached: AppConfig | null = null;
let inflight: Promise<AppConfig> | null = null;

export function loadAppConfig(): Promise<AppConfig> {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = api
      .get('/config')
      .then(({ data }) => {
        cached = { ...DEFAULTS, ...data };
        return cached!;
      })
      .catch(() => DEFAULTS)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Server feature flags (which login methods, payments and AI scoring are switched on). */
export function useAppConfig(): AppConfig {
  const [cfg, setCfg] = useState<AppConfig>(cached || DEFAULTS);
  useEffect(() => {
    let alive = true;
    loadAppConfig().then((c) => alive && setCfg(c));
    return () => {
      alive = false;
    };
  }, []);
  return cfg;
}
