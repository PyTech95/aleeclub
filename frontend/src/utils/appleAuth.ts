import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { api, setToken } from '../api';

/** Sign in with Apple is offered on iOS only (App Store Review Guideline 4.8). */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function signInWithApple() {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error('Apple did not return an identity token');
    const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
      .filter(Boolean)
      .join(' ');
    const { data } = await api.post('/auth/apple', {
      identity_token: credential.identityToken,
      full_name: fullName,
    });
    await setToken(data.token);
    return data;
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
}
