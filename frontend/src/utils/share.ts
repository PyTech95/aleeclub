import { Platform, Share, Linking } from 'react-native';

const WEB_APP_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://app.aleeclub.online').replace(/\/+$/, '');

export function eventLink(id: string) {
  return `${WEB_APP_URL}/event/${id}`;
}

/** Share an event using the phone's share sheet (WhatsApp, Instagram, …). On the web, uses the browser share or WhatsApp. */
export async function shareEvent(ev: any) {
  const url = eventLink(ev.id);
  const message = `${ev.title}\n${ev.city ? ev.city + ' · ' : ''}Apply on the Alee Club app:\n${url}`;
  if (Platform.OS === 'web') {
    const nav: any = (globalThis as any).navigator;
    if (nav?.share) {
      try { await nav.share({ title: ev.title, text: message, url }); return; } catch { return; }
    }
    (globalThis as any).window?.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
    return;
  }
  try { await Share.share({ message, url, title: ev.title }); } catch {}
}

export function openUrl(url: string) {
  if (!url) return;
  if (Platform.OS === 'web') {
    try { (globalThis as any).window.open(url, '_blank'); } catch {}
  } else {
    Linking.openURL(url).catch(() => {});
  }
}

/** Share any app page (voting, results, a star story) with a web link that also works without the app. */
export async function sharePath(path: string, title: string, text: string) {
  const url = `${WEB_APP_URL}${path}`;
  const message = `${text}\n${url}`;
  if (Platform.OS === 'web') {
    const nav: any = (globalThis as any).navigator;
    if (nav?.share) {
      try { await nav.share({ title, text, url }); return; } catch { return; }
    }
    (globalThis as any).window?.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
    return;
  }
  try { await Share.share({ message, url, title }); } catch {}
}
