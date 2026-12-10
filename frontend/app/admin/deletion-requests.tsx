import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme } from '../../src/theme';

export default function AdminDeletionRequests() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get('/admin/deletion-requests');
      setItems(data || []);
    } catch {}
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const complete = (it: any) => {
    const go = async () => {
      try {
        const { data } = await api.post(`/admin/deletion-requests/${it.id}/complete`);
        const msg = data.user_found ? 'Account and personal data deleted.' : 'No account with this email. Marked as completed.';
        if (Platform.OS === 'web') window.alert(msg); else Alert.alert('Done', msg);
        load();
      } catch (e: any) {
        const msg = e?.response?.data?.detail || 'Failed';
        if (Platform.OS === 'web') window.alert(msg); else Alert.alert('Error', msg);
      }
    };
    const q = `Delete the account for ${it.email}? This cannot be undone.`;
    if (Platform.OS === 'web') { if (window.confirm(q)) go(); }
    else Alert.alert('Confirm', q, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={styles.h1}>Deletion requests</Text>
        </View>
      </SafeAreaView>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={theme.gold} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <Text style={styles.note}>Requests sent from the website. Complete each one within 30 days (Google Play policy).</Text>
        {items.length === 0 && <Text style={styles.empty}>No requests.</Text>}
        {items.map((it) => (
          <View key={it.id} style={styles.card}>
            <Text style={styles.email}>{it.email}</Text>
            <Text style={styles.meta}>{it.user_name ? `Account: ${it.user_name}` : 'No matching account'} · {String(it.created_at).slice(0, 10)}</Text>
            {it.phone ? <Text style={styles.meta}>Phone: {it.phone}</Text> : null}
            {it.reason ? <Text style={styles.meta}>Reason: {it.reason}</Text> : null}
            {it.status === 'completed' ? (
              <Text style={styles.doneTxt}>Completed {String(it.completed_at || '').slice(0, 10)}</Text>
            ) : (
              <TouchableOpacity onPress={() => complete(it)} style={styles.btn}>
                <Ionicons name="trash" size={14} color={theme.danger} />
                <Text style={styles.btnTxt}>Delete account & complete</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  h1: { color: theme.white, fontSize: 26, fontFamily: 'PlayfairDisplay_600SemiBold' },
  note: { color: theme.textSecondary, fontSize: 12, marginBottom: 14, lineHeight: 17 },
  empty: { color: theme.textMuted, textAlign: 'center', marginTop: 40 },
  card: { padding: 16, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, marginBottom: 12 },
  email: { color: theme.white, fontSize: 15, fontWeight: '700' },
  meta: { color: theme.textSecondary, fontSize: 12, marginTop: 4 },
  doneTxt: { color: theme.success, fontSize: 12, marginTop: 10, fontWeight: '600' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'flex-start' },
  btnTxt: { color: theme.danger, fontSize: 13, fontWeight: '600' },
});
