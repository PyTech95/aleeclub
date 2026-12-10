import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

export type SiteSettings = {
  sambita_video_url?: string;
  sambita_photo?: string;
  reality_show_url?: string;
  whatsapp_number?: string;
  whatsapp_message?: string;
  support_email?: string;
  star_achievements?: { img: string; name: string; year: string; video_url?: string }[];
};

let cached: SiteSettings | null = null;

/** Public site settings (videos, WhatsApp, Hall of Fame) that the admin edits in Content & Videos. */
export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings>(cached || {});
  const reload = useCallback(async () => {
    try {
      const { data } = await api.get('/settings');
      cached = data || {};
      setSettings(cached!);
    } catch {}
  }, []);
  useEffect(() => { reload(); }, [reload]);
  return { settings, reload };
}
