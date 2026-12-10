import { useEffect, useState } from 'react';
import { api } from '../api';

// Fallback until the server answers. Admins change the real value in Admin → Content & Videos.
export const DEFAULT_SUPPORT_EMAIL = 'alee_club97@yahoo.co.in';

let cached: string | null = null;

/** Support / privacy contact email, set by the admin in site settings. */
export function useSupportEmail(): string {
  const [email, setEmail] = useState<string>(cached || DEFAULT_SUPPORT_EMAIL);
  useEffect(() => {
    let alive = true;
    api
      .get('/settings')
      .then(({ data }) => {
        if (data?.support_email) {
          cached = data.support_email;
          if (alive) setEmail(data.support_email);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return email;
}

/** Call after the admin saves a new value so screens pick it up without a restart. */
export function setCachedSupportEmail(email: string) {
  cached = email;
}
