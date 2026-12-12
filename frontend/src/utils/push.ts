// Phone push notifications. The server sends them through Firebase (Android) and APNs (iOS),
// so we register the device's native push token. Everything here is best-effort: if push is not
// set up in this build, the app keeps working with in-app notifications only.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api';

const KEY = 'push_token';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function registerForPush(): Promise<void> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Audition updates',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#D4AF37',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== 'granted') return;
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (!token || typeof token !== 'string') return;
    await api.post('/users/me/push-token', { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
    await AsyncStorage.setItem(KEY, token);
  } catch {
    // push not configured in this build (e.g. no Firebase file) — in-app notifications still work
  }
}

export async function unregisterPush(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(KEY);
    if (token) {
      await api.post('/users/me/push-token/remove', { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' });
      await AsyncStorage.removeItem(KEY);
    }
  } catch {}
}

/** Calls onLink with the in-app path when the user taps a push notification. Returns an unsubscribe function. */
export function onPushTap(onLink: (link: string) => void): () => void {
  try {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const link = (resp?.notification?.request?.content?.data as any)?.link;
      if (typeof link === 'string' && link.startsWith('/')) onLink(link);
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}
