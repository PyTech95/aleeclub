import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { theme } from '../theme';
import { useUnreadCount } from '../hooks/useUnreadCount';
import { tap } from '../utils/haptics';

export default function NotificationBell() {
  const router = useRouter();
  const unread = useUnreadCount();
  return (
    <TouchableOpacity
      onPress={() => { tap(); router.push('/notifications'); }}
      style={styles.btn}
      testID="notif-bell"
      accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
    >
      <Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={19} color={theme.white} />
      {unread > 0 && (
        <View style={styles.badge}><Text style={styles.badgeTxt}>{unread > 9 ? '9+' : unread}</Text></View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border, backgroundColor: 'rgba(255,255,255,0.05)' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: theme.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: theme.bg },
  badgeTxt: { color: '#fff', fontSize: 9, fontWeight: '800' },
});
