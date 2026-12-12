// Images uploaded through the admin console are served by the API at /api/media/<id>.
const BASE = (process.env.EXPO_PUBLIC_BACKEND_URL || '').replace(/\/+$/, '');

/** Turn a stored image reference into something <Image> can load. */
export function assetUrl(u?: string): string {
  if (!u) return '';
  if (u.startsWith('/api/')) return `${BASE}${u}`;
  return u;
}

/** "2027-04-15T12:30:00+00:00" → "15 Apr, 6:00 pm" in the phone's time zone. */
export function formatDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** "3d 4h left" style countdown. */
export function timeLeft(iso?: string): string {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (isNaN(ms)) return '';
  if (ms <= 0) return 'Ended';
  const h = Math.floor(ms / 3600000);
  if (h >= 48) return `${Math.floor(h / 24)} days left`;
  if (h >= 1) return `${h} h left`;
  return `${Math.max(1, Math.floor(ms / 60000))} min left`;
}
