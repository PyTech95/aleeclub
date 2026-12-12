import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Switch } from 'react-native';
import { useAuth } from '../src/context/AuthContext';
import { openUrl } from '../src/utils/share';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '../src/api';
import { theme, fonts, themed } from '../src/theme';
import Skeleton from '../src/components/Skeleton';
import { tap } from '../src/utils/haptics';

const ICONS: Record<string, any> = { status: 'trophy', payment: 'card', broadcast: 'megaphone', announcement: 'megaphone', certificate: 'ribbon', update: 'newspaper', result: 'medal', vote: 'heart' };

function timeAgo(iso: string) {
  const t = new Date(iso).getTime();
  if (!t) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString();
}

export default function Notifications() {
  const router = useRouter();
  const [items, setItems] = useState<any[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { user, setUser } = useAuth();
  const promos = user?.notify_promotions !== false;
  const setPromos = async (v: boolean) => {
    setUser((u: any) => (u ? { ...u, notify_promotions: v } : u));
    try { await api.put('/users/me/notification-prefs', { notify_promotions: v }); } catch {}
  };

  const load = async () => {
    try {
      const { data } = await api.get('/notifications');
      setItems(data || []);
    } catch {
      setItems((x) => x || []);
    }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const unread = (items || []).filter((n) => !n.read).length;

  const markAll = async () => {
    tap();
    setItems((x) => (x || []).map((n) => ({ ...n, read: true })));
    try { await api.post('/notifications/read-all'); } catch {}
  };

  const open = async (n: any) => {
    tap();
    if (!n.read) {
      setItems((x) => (x || []).map((i) => (i.id === n.id ? { ...i, read: true } : i)));
      api.post(`/notifications/${n.id}/read`).catch(() => {});
    }
    if (typeof n.link === 'string' && n.link.startsWith('/')) router.push(n.link as any);
    else if (typeof n.link === 'string' && n.link.startsWith('https://')) openUrl(n.link);
    else if (n.application_id) router.push(`/track/${n.application_id}`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))} style={styles.back} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={styles.h1}>Notifications</Text>
          {unread > 0 ? (
            <TouchableOpacity onPress={markAll} hitSlop={10} testID="mark-all-read">
              <Text style={styles.markAll}>Mark all read</Text>
            </TouchableOpacity>
          ) : <View style={{ width: 40 }} />}
        </View>
      </SafeAreaView>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.gold} />}
      >
        {user ? (
          <View style={styles.pref}>
            <Ionicons name="pricetags-outline" size={18} color={theme.gold} />
            <View style={{ flex: 1 }}>
              <Text style={styles.prefTitle}>Offers & promotions</Text>
              <Text style={styles.prefSub}>New auditions, early-bird offers and campaigns. Audition and result updates always come through.</Text>
            </View>
            <Switch value={promos} onValueChange={setPromos} trackColor={{ true: theme.gold, false: theme.border }} thumbColor="#fff" testID="promo-toggle" />
          </View>
        ) : null}
        {items === null && [0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 78, marginBottom: 10 }} />)}
        {items !== null && items.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}><Ionicons name="notifications-outline" size={30} color={theme.gold} /></View>
            <Text style={styles.emptyTitle}>You’re all caught up</Text>
            <Text style={styles.emptyTxt}>Updates about your applications, payments and new auditions will show up here.</Text>
          </View>
        )}
        {(items || []).map((n) => (
          <TouchableOpacity key={n.id} style={[styles.card, !n.read && styles.cardUnread]} onPress={() => open(n)} activeOpacity={0.85}>
            <View style={[styles.icon, !n.read && { backgroundColor: theme.gold }]}>
              <Ionicons name={ICONS[n.type] || 'notifications'} size={16} color={n.read ? theme.gold : '#000'} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.title} numberOfLines={1}>{n.title}</Text>
                {!n.read && <View style={styles.dot} />}
              </View>
              <Text style={styles.body}>{n.body}</Text>
              <Text style={styles.time}>{timeAgo(n.created_at)}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border },
  h1: { color: theme.white, fontSize: 22, fontFamily: fonts.display },
  markAll: { color: theme.gold, fontSize: 12, fontWeight: '700' },
  card: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 18, marginBottom: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  cardUnread: { borderColor: theme.borderGold, backgroundColor: theme.raisedGold },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(212,175,55,0.12)' },
  title: { color: theme.white, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.gold },
  body: { color: theme.textSecondary, fontSize: 13, marginTop: 3, lineHeight: 18 },
  time: { color: theme.textMuted, fontSize: 11, marginTop: 6 },
  pref: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 16, backgroundColor: theme.cardBg },
  prefTitle: { color: theme.white, fontSize: 14, fontWeight: '700' },
  prefSub: { color: theme.textMuted, fontSize: 11, marginTop: 2, lineHeight: 15 },
  empty: { alignItems: 'center', marginTop: 70, gap: 10, paddingHorizontal: 20 },
  emptyIcon: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(212,175,55,0.1)', borderWidth: 1, borderColor: theme.borderGold },
  emptyTitle: { color: theme.white, fontSize: 20, fontFamily: fonts.display, marginTop: 6 },
  emptyTxt: { color: theme.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
}));
