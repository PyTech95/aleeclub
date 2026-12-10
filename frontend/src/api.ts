import axios from 'axios';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// Set EXPO_PUBLIC_BACKEND_URL in eas.json (per build profile) or in frontend/.env for local dev.
// Example: https://api.aleeclub.net  (no trailing slash, no /api)
const BASE = (process.env.EXPO_PUBLIC_BACKEND_URL || '').replace(/\/+$/, '');
if (!BASE) {
  // eslint-disable-next-line no-console
  console.error('EXPO_PUBLIC_BACKEND_URL is not set. The app cannot reach the Alee Club server.');
}

export const api = axios.create({
  baseURL: `${BASE}/api`,
  timeout: 30000,
});

const TOKEN_KEY = 'token';

// Login token: Keychain / Keystore on phones, localStorage on the web.
async function readToken(): Promise<string | null> {
  if (Platform.OS === 'web') return AsyncStorage.getItem(TOKEN_KEY);
  const t = await SecureStore.getItemAsync(TOKEN_KEY);
  if (t) return t;
  // one-time migration from older app versions that kept it in AsyncStorage
  const legacy = await AsyncStorage.getItem(TOKEN_KEY);
  if (legacy) {
    await SecureStore.setItemAsync(TOKEN_KEY, legacy);
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
  return legacy;
}

api.interceptors.request.use(async (config) => {
  const token = await readToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// On 401, silently clear the stale token so subsequent calls won't error-loop
api.interceptors.response.use(
  (r) => r,
  async (error) => {
    if (error?.response?.status === 401) {
      try { await setToken(null); } catch {}
    }
    return Promise.reject(error);
  }
);

export const setToken = async (token: string | null) => {
  if (Platform.OS === 'web') {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
    return;
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
};

export const getToken = async () => readToken();
