import React from 'react';
import { View, ActivityIndicator, Platform, useWindowDimensions, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Redirect, Stack, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { ADMIN_NAV } from '../../src/admin/nav';
import { theme, font, themed } from '../../src/theme';

export default function AdminLayout() {
  const { user, loading } = useAuth();
  const { width } = useWindowDimensions();
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.gold} />
      </View>
    );
  }
  // The server checks the admin role on every request; this just keeps others out of the screens.
  if (!user || user.role !== 'admin') return <Redirect href="/" />;
  const stack = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }} />;
  // Desktop browsers get a permanent sidebar; phones keep the dashboard-first flow.
  if (Platform.OS !== 'web' || width < 1024) return stack;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: theme.bg }}>
      <Sidebar name={user.name || user.email} />
      <View style={{ flex: 1 }}>{stack}</View>
    </View>
  );
}

function Sidebar({ name }: { name: string }) {
  const path = usePathname();
  const router = useRouter();
  const Item = ({ href, icon, title }: { href: string; icon: any; title: string }) => {
    const active = href === '/admin' ? path === '/admin' : path.startsWith(href);
    return (
      <TouchableOpacity onPress={() => router.push(href as any)} style={[s.item, active && s.itemActive]}>
        <Ionicons name={icon} size={16} color={active ? theme.gold : theme.textSecondary} />
        <Text style={[s.itemTxt, active && { color: theme.gold, fontWeight: '700' }]} numberOfLines={1}>{title}</Text>
      </TouchableOpacity>
    );
  };
  return (
    <View style={s.side}>
      <Text style={s.brand}>Alee Club</Text>
      <Text style={s.brandSub}>ADMIN CONSOLE</Text>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
        <Item href="/admin" icon="grid" title="Dashboard" />
        {ADMIN_NAV.map((g) => (
          <View key={g.group}>
            <Text style={s.group}>{g.group.toUpperCase()}</Text>
            {g.items.map((it) => <Item key={it.href} href={it.href} icon={it.icon} title={it.title} />)}
          </View>
        ))}
      </ScrollView>
      <View style={s.footer}>
        <Ionicons name="person-circle" size={22} color={theme.textSecondary} />
        <Text style={s.footerTxt} numberOfLines={1}>{name}</Text>
        <TouchableOpacity onPress={() => router.replace('/')} accessibilityLabel="Back to app"><Ionicons name="exit-outline" size={18} color={theme.textSecondary} /></TouchableOpacity>
      </View>
    </View>
  );
}

const s = themed(() => ({
  side: { width: 248, borderRightWidth: 1, borderRightColor: theme.border, backgroundColor: theme.bgPaper, paddingTop: 24, paddingHorizontal: 14 },
  brand: { color: theme.white, fontSize: 22, fontFamily: font.heading, paddingHorizontal: 10 },
  brandSub: { color: theme.gold, fontSize: 9, letterSpacing: 3, fontWeight: '700', paddingHorizontal: 10, marginTop: 2, marginBottom: 18 },
  group: { color: theme.textMuted, fontSize: 9, letterSpacing: 2, fontWeight: '700', marginTop: 18, marginBottom: 6, paddingHorizontal: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 10 },
  itemActive: { backgroundColor: 'rgba(212,175,55,0.1)' },
  itemTxt: { color: theme.textSecondary, fontSize: 13 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, borderTopWidth: 1, borderTopColor: theme.border },
  footerTxt: { color: theme.textSecondary, fontSize: 12, flex: 1 },
}));
