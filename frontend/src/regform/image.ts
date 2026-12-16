import { Platform, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

const MAX_CHARS = 2_900_000; // the server accepts ~3,000,000 base64 characters per image

const say = (t: string, m: string) => (Platform.OS === 'web' ? window.alert(`${t}\n\n${m}`) : Alert.alert(t, m));

/** On the web, shrink a big photo to at most 1400px JPEG so it uploads fast on mobile data. */
function shrinkOnWeb(dataUri: string, maxSide = 1400): Promise<string> {
  return new Promise((resolve) => {
    try {
      const img = new (globalThis as any).Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = (globalThis as any).document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(dataUri);
      img.src = dataUri;
    } catch { resolve(dataUri); }
  });
}

/** Pick a photo or screenshot from the gallery and return it as a data URI (or null if cancelled). */
export async function pickFormImage(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { say('Permission needed', 'Allow photo access to upload your photo and payment screenshot.'); return null; }
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: Platform.OS === 'web' ? 1 : 0.5, base64: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  let uri = a.base64 ? `data:${a.mimeType || 'image/jpeg'};base64,${a.base64}` : (a.uri?.startsWith('data:') ? a.uri : '');
  if (!uri) { say('Could not read image', 'Please choose a JPG or PNG image.'); return null; }
  if (Platform.OS === 'web') uri = await shrinkOnWeb(uri);
  if (uri.length > MAX_CHARS) { say('Image too large', 'Please choose a smaller image (under 2 MB) or take a screenshot of it.'); return null; }
  return uri;
}
