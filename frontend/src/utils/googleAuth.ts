import { Platform } from 'react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { api, setToken } from '../api';

let configured = false;

export function configureGoogleSignIn() {
  if (configured) return;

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
    await loadGoogleScript();

    return new Promise(async (resolve, reject) => {
      window.google.accounts.id.initialize({
        client_id: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,

        callback: async (response: any) => {
          try {
            const { data } = await api.post('/auth/google', {
              credential: response.credential,
            });

            await setToken(data.token);

            resolve(data);
          } catch (err) {
            reject(err);
          }
        },
      });

      window.google.accounts.id.prompt();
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