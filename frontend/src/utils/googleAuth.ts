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

// ----------------------------------------------------------------------------
// WEB: full-page OpenID Connect redirect (response_type=id_token).
// Google One Tap / FedCM was unreliable (blocked third-party cookies, cool-downs,
// users not signed in to Chrome) and silently did nothing. A redirect always works.
// Google sends the user back to /auth-google.html (public/), which stores the
// id_token in sessionStorage and returns to /auth/login, where
// completeGoogleWebSignIn() sends it to our backend.
// The redirect URI <origin>/auth-google.html must be listed under
// "Authorized redirect URIs" on the web OAuth client.
// ----------------------------------------------------------------------------
const G_STATE = 'aleeclub_g_state';
export const G_TOKEN = 'aleeclub_g_id_token';
export const G_ERROR = 'aleeclub_g_error';

function randomString() {
  const a = new Uint8Array(16);
  window.crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

function startGoogleWebRedirect(clientId: string) {
  const state = randomString();
  const nonce = randomString();
  window.sessionStorage.setItem(G_STATE, state);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${window.location.origin}/auth-google.html`,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    state,
    prompt: 'select_account',
  });
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

/** On web, finish a Google sign-in that came back from the redirect. Returns null if there is none. */
export async function completeGoogleWebSignIn(): Promise<any | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const error = window.sessionStorage.getItem(G_ERROR);
  const token = window.sessionStorage.getItem(G_TOKEN);
  window.sessionStorage.removeItem(G_ERROR);
  window.sessionStorage.removeItem(G_TOKEN);
  if (error) {
    if (error === 'access_denied') return null; // user cancelled
    throw new Error('Google sign-in failed. Please try again or use email.');
  }
  if (!token) return null;
  const { data } = await api.post('/auth/google', { credential: token });
  await setToken(data.token);
  return data;
}

export async function signInWithGoogle() {
  configureGoogleSignIn();

  // ============================
  // WEB
  // ============================
  if (Platform.OS === 'web') {
    const clientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    if (!clientId) throw new Error('Google sign-in is not configured for the web app.');
    startGoogleWebRedirect(clientId);
    // The page is navigating away to Google.
    return new Promise(() => {});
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