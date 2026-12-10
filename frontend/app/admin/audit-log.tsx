import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme } from '../../src/theme';
import { AdminScreen, Chips, Btn, Empty, notify, errMsg, adminStyles as a } from '../../src/admin/ui';

const GROUPS = ['', 'ledger', 'application', 'payment_gateway', 'event', 'user', 'settings', 'broadcast'] as const;
const ICONS: Record<string, any> = {
  ledger: 'book', application: 'document-text', payment_gateway: 'key', event: 'calendar', user: 'person',
  settings: 'settings', broadcast: 'megaphone', deletion_request: 'trash',
};
const PAGE = 50;

const describe = (it: any) => {
  const d = it.details || {};
  switch (it.action) {
    case 'ledger.create': return `Added ${d.type} ${d.voucher} · ₹${Math.round((d.amount || 0) / 100).toLocaleString('en-IN')} · ${d.category}`;
    case 'ledger.update': return `Edited ${d.voucher} (₹${Math.round((d.amount_before || 0) / 100)} → ₹${Math.round((d.amount_after || 0) / 100)})`;
    case 'ledger.void': return `Voided ${d.voucher}: ${d.reason}`;
    case 'application.mark_paid': return `Recorded ${d.method} fee ₹${Math.round((d.amount || 0) / 100)} (${d.voucher})`;
    case 'application.refund': return `Refunded ₹${Math.round((d.amount || 0) / 100)} via ${d.method} (${d.voucher})`;
    case 'application.status': return `${d.name || 'Application'} → ${String(d.status).replace('_', ' ')}`;
    case 'payment_gateway.update': return `Payment settings changed: ${(d.changed || []).join(', ')}`;
    case 'payment_gateway.test': return 'Tested Razorpay connection';
    case 'broadcast.send': return `Sent “${d.title}” to ${d.sent} (${d.audience})`;
    case 'settings.update': return `Changed ${(d.fields || []).join(', ')}`;
    case 'user.update': return `Updated user ${d.email || ''}${d.role ? ` (role: ${d.role})` : ''}`;
    case 'user.delete': return `Deleted user ${d.email || ''}`;
    default: return d.title ? `${it.action.replace('.', ' ')}: ${d.title}` : it.action.replace(/[._]/g, ' ');
  }
};

export default function AuditLog() {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('');
  const [q, setQ] = useState('');

  const load = async (skip = 0) => {
    try {
      const params: any = { skip, limit: PAGE };
      if (group) params.action = group;
      if (q.trim()) params.q = q.trim();
      const { data } = await api.get('/admin/audit-log', { params });
      setItems(skip ? (prev) => [...prev, ...data.items] : data.items); setTotal(data.total);
    } catch (e) { notify('Could not load', errMsg(e)); }
  };
  useFocusEffect(useCallback(() => { load(0); }, [group]));

  return (
    <AdminScreen eyebrow="SECURITY" title="Audit Log" onRefresh={() => load(0)}>
      <Text style={[a.body, a.pad, { marginBottom: 12 }]}>Every change made by an admin is recorded here and cannot be edited. {total} records.</Text>
      <View style={[a.pad, { gap: 10, marginBottom: 12 }]}>
        <Chips options={GROUPS} value={group} onChange={setGroup} labels={{ '': 'ALL', payment_gateway: 'PAYMENTS SETUP' }} />
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={theme.textMuted} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => load(0)} placeholder="Search admin or record" placeholderTextColor={theme.textMuted}
            style={{ flex: 1, color: theme.white, paddingVertical: 10 }} returnKeyType="search" />
        </View>
      </View>
      {items.length === 0 ? <Empty icon="shield-checkmark-outline" text="No admin activity yet." /> : items.map((it) => (
        <View key={it.id} style={styles.row}>
          <View style={styles.icon}><Ionicons name={ICONS[it.action.split('.')[0]] || 'ellipse'} size={16} color={theme.gold} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.what}>{describe(it)}</Text>
            <Text style={a.muted}>{it.admin_name} · {new Date(it.at).toLocaleString()}</Text>
          </View>
        </View>
      ))}
      {items.length < total ? <View style={[a.pad, { marginTop: 10 }]}><Btn kind="ghost" title="Load more" onPress={() => load(items.length)} /></View> : null}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.03)' },
  row: { flexDirection: 'row', gap: 12, marginHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.border },
  icon: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(212,175,55,0.12)', alignItems: 'center', justifyContent: 'center' },
  what: { color: theme.white, fontSize: 14, marginBottom: 3 },
});
