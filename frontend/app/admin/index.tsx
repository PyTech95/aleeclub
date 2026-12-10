import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { useAuth } from '../../src/context/AuthContext';
import { theme, themed, fg } from '../../src/theme';
import { ThemeIconButton } from '../../src/components/ThemeToggle';
import { ADMIN_NAV } from '../../src/admin/nav';
import { Kpi, KpiRow, money } from '../../src/admin/ui';

export default function AdminHome() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [stats, setStats] = useState<any>({});
  const fin = stats.finance || {};
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get('/admin/analytics');
      setStats(data);
    } catch {}
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ADMIN CONSOLE</Text>
            <Text style={styles.h1}>Overview</Text>
          </View>
          <ThemeIconButton style={{ marginRight: 10 }} />
          <TouchableOpacity onPress={async () => { await logout(); router.replace('/'); }} style={styles.iconBtn} testID="admin-logout">
            <Ionicons name="log-out-outline" size={20} color={theme.white} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.gold} />}
      >
        <View style={styles.heroCard}>
          <LinearGradient colors={['rgba(212,175,55,0.2)', 'rgba(212,175,55,0.02)']} style={StyleSheet.absoluteFill} />
          <Text style={styles.heroEyebrow}>NET BALANCE · ALL TIME</Text>
          <Text style={styles.heroAmt}>{money(fin.net_paise)}</Text>
          <Text style={styles.heroNote}>Income {money(fin.income_paise)} · Expenses {money(fin.expense_paise)} · Refunds {money(fin.refund_paise)}</Text>
        </View>

        <View style={{ height: 14 }} />
        <KpiRow>
          <Kpi label="Income this month" value={money(fin.month_income_paise)} tone="good" icon="trending-up" />
          <Kpi label="Expenses this month" value={money(fin.month_expense_paise)} tone="bad" icon="trending-down" />
          <Kpi label="Fees pending" value={money(fin.pending_paise)} tone="gold" icon="time" hint={`${fin.pending_count || 0} applications unpaid`} />
          <Kpi label="New today" value={`${stats.today?.applications || 0} apps · ${stats.today?.users || 0} users`} icon="flash" />
        </KpiRow>

        <View style={[styles.grid, { paddingTop: 0 }]}>
          <StatBox label="Users" value={stats.users} icon="people" />
          <StatBox label="Events" value={stats.events} icon="calendar" />
          <StatBox label="Applications" value={stats.applications} icon="document-text" />
          <StatBox label="Selected" value={stats.by_status?.selected || 0} icon="ribbon" />
        </View>

        <Text style={styles.secTitle}>Application Funnel</Text>
        <View style={styles.funnel}>
          {['applied', 'under_review', 'shortlisted', 'selected', 'rejected'].map((s) => (
            <View key={s} style={styles.funnelRow}>
              <Text style={styles.funnelLabel}>{s.replace('_', ' ').toUpperCase()}</Text>
              <View style={styles.funnelBarBg}>
                <View style={[styles.funnelBar, { width: `${Math.min(100, ((stats.by_status?.[s] || 0) / Math.max(1, stats.applications || 1)) * 100)}%` }]} />
              </View>
              <Text style={styles.funnelVal}>{stats.by_status?.[s] || 0}</Text>
            </View>
          ))}
        </View>

        {ADMIN_NAV.map((g) => (
          <View key={g.group}>
            <Text style={styles.secTitle}>{g.group}</Text>
            <View style={styles.actions}>
              {g.items.map((it) => (
                <ActionCard key={it.href} icon={it.icon} title={it.title}
                  sub={it.href === '/admin/users' ? `${stats.users || 0} registered` : it.href === '/admin/deletion-requests' && stats.pending_deletions ? `${stats.pending_deletions} waiting` : it.sub}
                  onPress={() => router.push(it.href as any)} testID={`admin-nav-${it.href.split('/').pop()}`} />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function StatBox({ label, value, icon }: any) {
  return (
    <View style={styles.statBox}>
      <Ionicons name={icon} size={18} color={theme.gold} />
      <Text style={styles.statVal}>{value ?? 0}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ActionCard({ icon, title, sub, onPress, testID }: any) {
  return (
    <TouchableOpacity style={styles.action} onPress={onPress} testID={testID}>
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={22} color={theme.gold} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.actionTxt}>{title}</Text>
        {sub ? <Text style={styles.actionSub}>{sub}</Text> : null}
      </View>
      <Ionicons name="arrow-forward" size={16} color={theme.gold} />
    </TouchableOpacity>
  );
}

const styles = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'center', padding: 24 },
  eyebrow: { color: theme.gold, fontSize: 11, letterSpacing: 4, fontWeight: '700' },
  h1: { color: theme.white, fontSize: 34, fontFamily: 'PlayfairDisplay_600SemiBold', marginTop: 4 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border, backgroundColor: fg(0.04) },
  heroCard: { marginHorizontal: 24, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: theme.borderGold, overflow: 'hidden' },
  heroEyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  heroAmt: { color: theme.white, fontSize: 44, fontWeight: '800', marginTop: 6 },
  heroNote: { color: theme.textSecondary, fontSize: 12, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 24, paddingBottom: 0 },
  statBox: { flex: 1, minWidth: '45%', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, gap: 6 },
  statVal: { color: theme.white, fontSize: 28, fontWeight: '800' },
  statLabel: { color: theme.textMuted, fontSize: 10, letterSpacing: 1.5, fontWeight: '600' },
  secTitle: { color: theme.white, fontSize: 20, fontFamily: 'PlayfairDisplay_600SemiBold', paddingHorizontal: 24, marginTop: 24 },
  funnel: { padding: 24, gap: 10 },
  funnelRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  funnelLabel: { color: theme.textSecondary, fontSize: 10, letterSpacing: 1.5, width: 100, fontWeight: '600' },
  funnelBarBg: { flex: 1, height: 8, backgroundColor: fg(0.06), borderRadius: 4, overflow: 'hidden' },
  funnelBar: { height: '100%', backgroundColor: theme.gold },
  funnelVal: { color: theme.white, fontSize: 13, fontFamily: 'PlayfairDisplay_600SemiBold', width: 30, textAlign: 'right' },
  actions: { padding: 24, paddingTop: 10, gap: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  actionIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(212,175,55,0.12)' },
  actionTxt: { color: theme.white, fontSize: 15, fontFamily: 'PlayfairDisplay_600SemiBold' },
  actionSub: { color: theme.textMuted, fontSize: 11, marginTop: 3 },
}));