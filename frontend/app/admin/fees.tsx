import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme } from '../../src/theme';
import {
  AdminScreen, Card, Field, Chips, Btn, Pill, KpiRow, Kpi, Sheet, Empty,
  notify, errMsg, money, today, adminStyles as a,
} from '../../src/admin/ui';

const TABS = ['pending', 'paid'] as const;
const OFFLINE_METHODS = ['cash', 'upi', 'bank', 'cheque', 'card', 'other'] as const;
const REFUND_METHODS = ['bank', 'upi', 'cash', 'razorpay', 'cheque', 'other'] as const;

export default function FeeCollection() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('pending');
  const [pending, setPending] = useState<any>({ items: [], total_paise: 0 });
  const [paid, setPaid] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [collect, setCollect] = useState<any>(null);
  const [refund, setRefund] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [p, pay] = await Promise.all([
        api.get('/admin/fees/pending', { params: q.trim() ? { q: q.trim() } : {} }),
        api.get('/admin/payments', { params: { status_q: 'paid' } }),
      ]);
      setPending(p.data); setPaid(pay.data.items || []);
    } catch (e) { notify('Could not load', errMsg(e)); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const doCollect = async () => {
    setSaving(true);
    try {
      const { data } = await api.post(`/admin/applications/${collect.app.id}/mark-paid`, {
        method: collect.method, amount: parseFloat(collect.amount) || undefined, reference: collect.reference,
        notes: collect.notes, date: collect.date,
      });
      setCollect(null);
      notify('Payment recorded', `Receipt ${data.voucher_no}. The registration is now confirmed and the user was notified.`);
      await load();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  const doRefund = async () => {
    setSaving(true);
    try {
      const { data } = await api.post(`/admin/applications/${refund.p.application_id}/refund`, {
        amount: parseFloat(refund.amount) || undefined, method: refund.method, reference: refund.reference, reason: refund.reason, date: refund.date,
      });
      setRefund(null);
      notify('Refund recorded', `Voucher ${data.voucher_no}.${refund.method === 'razorpay' ? '\nSend the money back from the Razorpay dashboard (Payments → Refund).' : ''}`);
      await load();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  const filteredPaid = paid.filter((p) => !q.trim() || `${p.applicant_name} ${p.event_title} ${p.user_phone}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <AdminScreen eyebrow="FINANCE" title="Fee Collection" onRefresh={load}>
      <KpiRow>
        <Kpi label="Fees pending" value={money(pending.total_paise)} tone="bad" icon="time" hint={`${pending.items.length} applications`} />
        <Kpi label="Fees collected" value={money(paid.reduce((s, p) => s + (p.amount || 0), 0))} tone="good" icon="checkmark-circle" hint={`${paid.length} payments`} />
      </KpiRow>
      <Card>
        <View style={[a.row]}>
          <Ionicons name="information-circle" size={18} color={theme.gold} />
          <Text style={[a.body, { flex: 1 }]}>Someone paid by cash, UPI or bank transfer? Find them under Pending and tap “Record payment”. Their registration gets confirmed and a receipt goes into the Ledger.</Text>
        </View>
      </Card>
      <View style={[a.pad, { gap: 10, marginBottom: 12 }]}>
        <Chips options={TABS} value={tab} onChange={setTab} labels={{ pending: `PENDING (${pending.items.length})`, paid: `PAID (${paid.length})` }} />
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={theme.textMuted} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={load} placeholder="Search name, phone, event, city" placeholderTextColor={theme.textMuted}
            style={{ flex: 1, color: theme.white, paddingVertical: 10 }} returnKeyType="search" />
        </View>
      </View>

      {tab === 'pending' ? (
        pending.items.length === 0 ? <Empty icon="checkmark-done" text="No pending fees." /> : pending.items.map((ap: any) => (
          <View key={ap.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={a.strong} numberOfLines={1}>{ap.full_name}</Text>
              <Text style={a.muted} numberOfLines={1}>{ap.event_title} · {ap.city} · {ap.phone}</Text>
              <Text style={[a.muted, { marginTop: 4 }]}>Applied {new Date(ap.created_at).toLocaleDateString()}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 8 }}>
              <Text style={styles.amt}>{money(ap.fee)}</Text>
              <Btn small title="Record payment" onPress={() => setCollect({ app: ap, method: 'cash', amount: String((ap.fee || 0) / 100), reference: '', notes: '', date: today() })} />
            </View>
          </View>
        ))
      ) : (
        filteredPaid.length === 0 ? <Empty icon="card-outline" text="No paid fees yet." /> : filteredPaid.map((p: any) => (
          <View key={p.id || p.order_id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={a.strong} numberOfLines={1}>{p.applicant_name}</Text>
              <Text style={a.muted} numberOfLines={1}>{p.event_title}</Text>
              <View style={[a.row, { marginTop: 6 }]}>
                <Pill text={p.verified_by === 'offline' ? (p.method || 'offline') : 'online'} color={p.verified_by === 'offline' ? theme.gold : theme.success} />
                <Text style={a.muted}>{p.paid_at ? new Date(p.paid_at).toLocaleDateString() : ''}</Text>
              </View>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 8 }}>
              <Text style={styles.amt}>{money(p.amount)}</Text>
              <Btn small kind="danger" title="Refund" onPress={() => setRefund({ p, amount: String((p.amount || 0) / 100), method: p.verified_by === 'offline' ? 'bank' : 'razorpay', reference: '', reason: '', date: today() })} />
            </View>
          </View>
        ))
      )}

      <Sheet visible={!!collect} onClose={() => setCollect(null)} title="Record offline payment">
        {collect ? (
          <>
            <Text style={[a.strong, { marginBottom: 4 }]}>{collect.app.full_name}</Text>
            <Text style={[a.muted, { marginBottom: 16 }]}>{collect.app.event_title} · fee {money(collect.app.fee)}</Text>
            <Text style={styles.lbl}>RECEIVED BY</Text>
            <View style={{ marginBottom: 14 }}><Chips options={OFFLINE_METHODS} value={collect.method} onChange={(v) => setCollect({ ...collect, method: v })} /></View>
            <Field label="AMOUNT RECEIVED (₹)" value={collect.amount} onChangeText={(v) => setCollect({ ...collect, amount: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" />
            <Field label="DATE (YYYY-MM-DD)" value={collect.date} onChangeText={(v) => setCollect({ ...collect, date: v })} />
            <Field label="REFERENCE (UTR, receipt no, cheque no)" value={collect.reference} onChangeText={(v) => setCollect({ ...collect, reference: v })} />
            <Field label="NOTES" value={collect.notes} onChangeText={(v) => setCollect({ ...collect, notes: v })} multiline autoCapitalize="sentences" />
            <Btn title="Confirm payment received" icon="checkmark-circle" onPress={doCollect} loading={saving} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={!!refund} onClose={() => setRefund(null)} title="Record refund">
        {refund ? (
          <>
            <Text style={[a.strong, { marginBottom: 4 }]}>{refund.p.applicant_name}</Text>
            <Text style={[a.muted, { marginBottom: 16 }]}>{refund.p.event_title} · paid {money(refund.p.amount)}</Text>
            <Field label="REFUND AMOUNT (₹)" value={refund.amount} onChangeText={(v) => setRefund({ ...refund, amount: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad"
              hint="Less than the full amount = partial refund (registration stays paid)." />
            <Text style={styles.lbl}>REFUNDED VIA</Text>
            <View style={{ marginBottom: 14 }}><Chips options={REFUND_METHODS} value={refund.method} onChange={(v) => setRefund({ ...refund, method: v })} /></View>
            {refund.method === 'razorpay' ? <Text style={[a.muted, { marginBottom: 12 }]}>This only records the refund. Send the money from the Razorpay dashboard.</Text> : null}
            <Field label="DATE (YYYY-MM-DD)" value={refund.date} onChangeText={(v) => setRefund({ ...refund, date: v })} />
            <Field label="REFERENCE" value={refund.reference} onChangeText={(v) => setRefund({ ...refund, reference: v })} />
            <Field label="REASON" value={refund.reason} onChangeText={(v) => setRefund({ ...refund, reason: v })} multiline autoCapitalize="sentences" />
            <Btn title="Record refund" kind="danger" icon="return-down-back" onPress={doRefund} loading={saving} />
          </>
        ) : null}
      </Sheet>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.03)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  amt: { color: theme.white, fontSize: 16, fontWeight: '800' },
  lbl: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
});
