import { Platform } from 'react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { api, setToken } from '../api';

let configured = false;

export function configureGoogleSignIn() {
  // The native SDK is not available on web (web uses Google Identity Services below)
  if (configured || Platform.OS === 'web') return;
  if (!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) return;

  GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID!,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    offlineAccess: false,
  });

  configured = true;
}

declare global {
  interface Window {
    google: any;
  }
}

function loadGoogleScript() {
  return new Promise<void>((resolve, reject) => {
    if (window.google?.accounts) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;

    script.onload = () => resolve();
    script.onerror = reject;

    document.body.appendChild(script);
  });
}

export async function signInWithGoogle() {
  configureGoogleSignIn();

  // ============================
  // WEB
  // ============================
  if (Platform.OS === 'web') {
    const clientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    if (!clientId) throw new Error('Google sign-in is not configured for the web app.');
    await loadGoogleScript();

    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (fn: () => void) => { if (!settled) { settled = true; clearTimeout(timer); fn(); } };
      // If Google never shows the prompt or the user closes it, stop waiting
      const timer = setTimeout(() => done(() => resolve(null)), 120000);

      window.google.accounts.id.initialize({
        client_id: clientId,

        callback: async (response: any) => {
          if (settled) return;
          try {
            const { data } = await api.post('/auth/google', {
              credential: response.credential,
            });

            await setToken(data.token);

            done(() => resolve(data));
          } catch (err) {
            done(() => reject(err));
          }
        },
      });

      window.google.accounts.id.prompt((n: any) => {
        const notShown = typeof n?.isNotDisplayed === 'function' && n.isNotDisplayed();
        const skipped = typeof n?.isSkippedMoment === 'function' && n.isSkippedMoment();
        const dismissed = typeof n?.isDismissedMoment === 'function' && n.isDismissedMoment()
          && n.getDismissedReason?.() !== 'credential_returned';
        if (notShown) {
          done(() => reject(new Error('Google sign-in could not open. Allow third-party sign-in in your browser or use email.')));
        } else if (skipped || dismissed) {
          done(() => resolve(null));
        }
      });
    });
  }

  // ============================
  // ANDROID / IOS
  // ============================
  try {
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });
    }

    await GoogleSignin.signOut().catch(() => {});

    const userInfo: any = await GoogleSignin.signIn();

    const idToken =
      userInfo?.data?.idToken ??
      userInfo?.idToken ??
      userInfo?.user?.idToken;

    if (!idToken) {
      throw new Error('Google did not return an ID Token');
    }

    const { data } = await api.post('/auth/google', {
      credential: idToken,
    });

    await setToken(data.token);

    return data;
  } catch (e: any) {
    if (
      e?.code === statusCodes.SIGN_IN_CANCELLED ||
      e?.code === statusCodes.IN_PROGRESS
    ) {
      return null;
    }

    if (e?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error(
        'Google Play Services not available. Test on a real Android device.'
      );
    }

    throw e;
  }
}

export async function signOutFromGoogle() {
  if (Platform.OS === 'web') return;

  try {
    configureGoogleSignIn();
    await GoogleSignin.signOut();
  } catch {}
}