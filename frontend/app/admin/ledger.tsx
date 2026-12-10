import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed, fg } from '../../src/theme';
import { exportToCsv } from '../../src/utils/csv';
import {
  AdminScreen, Card, Field, Chips, Btn, Pill, KpiRow, Kpi, Sheet, Empty, IconBtn,
  notify, confirmAsk, errMsg, money, today, adminStyles as a,
} from '../../src/admin/ui';

type Kind = 'income' | 'expense' | 'refund';
const TYPES = ['all', 'income', 'expense', 'refund'] as const;
const METHODS = ['cash', 'upi', 'bank', 'cheque', 'card', 'razorpay', 'other'] as const;
const PERIODS = ['this_month', 'last_month', 'this_year', 'all_time'] as const;
const TYPE_COLOR: Record<string, string> = { get income() { return theme.success; }, get expense() { return theme.danger; }, refund: '#F59E0B' };

function periodRange(p: string): { frm?: string; to?: string } {
  const d = new Date();
  const ymd = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (p === 'this_month') return { frm: ymd(new Date(d.getFullYear(), d.getMonth(), 1)) };
  if (p === 'last_month') return { frm: ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: ymd(new Date(d.getFullYear(), d.getMonth(), 0)) };
  if (p === 'this_year') return { frm: `${d.getFullYear()}-01-01` };
  return {};
}

const blank = () => ({ type: 'income' as Kind, amount: '', date: today(), category: '', method: 'cash', party: '', reference: '', notes: '', event_id: '' });

export default function Ledger() {
  const [items, setItems] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [meta, setMeta] = useState<any>({ categories: {}, events: [] });
  const [type, setType] = useState<(typeof TYPES)[number]>('all');
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('this_month');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<any>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [voidReason, setVoidReason] = useState('');

  const load = async () => {
    try {
      const params: any = { ...periodRange(period) };
      if (type !== 'all') params.type = type;
      if (q.trim()) params.q = q.trim();
      const [{ data }, m] = await Promise.all([api.get('/admin/ledger', { params }), meta.events.length ? Promise.resolve(null) : api.get('/admin/ledger/meta')]);
      setItems(data.items || []); setSummary(data.summary);
      if (m) setMeta(m.data);
    } catch (e) { notify('Could not load ledger', errMsg(e)); }
  };
  useFocusEffect(useCallback(() => { load(); }, [type, period]));

  const openNew = (kind: Kind = 'income') => { setEditId(null); setForm({ ...blank(), type: kind }); };
  const openEdit = (r: any) => {
    setDetail(null); setEditId(r.id);
    setForm({ type: r.type, amount: String((r.amount || 0) / 100), date: r.date, category: r.category, method: r.method,
      party: r.party || '', reference: r.reference || '', notes: r.notes || '', event_id: r.event_id || '' });
  };

  const save = async () => {
    const amount = parseFloat(form.amount);
    if (!amount || amount <= 0) { notify('Enter the amount'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) { notify('Date should be YYYY-MM-DD'); return; }
    setSaving(true);
    try {
      const body = { ...form, amount, event_id: form.event_id || null };
      const res = editId ? await api.put(`/admin/ledger/${editId}`, body) : await api.post('/admin/ledger', body);
      setForm(null);
      notify(editId ? 'Entry updated' : 'Entry added', `Voucher ${res.data.voucher_no}`);
      await load();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  const voidEntry = async (r: any) => {
    const reason = voidReason.trim();
    if (reason.length < 3) { notify('Reason needed', 'Write why this entry is being voided.'); return; }
    if (!(await confirmAsk('Void entry?', `${r.voucher_no} · ${money(r.amount)}\nIt stays in the records but no longer counts in totals.`))) return;
    try { await api.post(`/admin/ledger/${r.id}/void`, { reason }); setDetail(null); setVoidReason(''); await load(); }
    catch (e) { notify('Could not void', errMsg(e)); }
  };

  const onExport = () => {
    exportToCsv(`alee_ledger_${today()}.csv`, items.map((r) => ({
      Voucher: r.voucher_no, Date: r.date, Type: r.type, Category: r.category, Method: r.method,
      AmountINR: (r.amount || 0) / 100, Party: r.party, Reference: r.reference, Event: r.event_title || '',
      Notes: r.notes, Source: r.source, EnteredBy: r.created_by,
    })));
  };

  const cats: string[] = useMemo(() => (form ? meta.categories?.[form.type] || [] : []), [form?.type, meta]);
  const sm = summary || {};
  const topCats = (sm.by_category || []).slice(0, 6);
  const maxCat = Math.max(1, ...topCats.map((c: any) => c.amount_paise));

  return (
    <AdminScreen eyebrow="FINANCE" title="Ledger" onRefresh={load}
      right={<View style={a.row}><IconBtn icon="download-outline" label="CSV" onPress={onExport} /><IconBtn icon="add" label="New entry" onPress={() => openNew()} testID="ledger-add" /></View>}>
      <KpiRow>
        <Kpi label="Income" value={money(sm.income_paise)} tone="good" icon="arrow-down-circle" />
        <Kpi label="Expenses" value={money(sm.expense_paise)} tone="bad" icon="arrow-up-circle" />
        <Kpi label="Refunds" value={money(sm.refund_paise)} icon="return-down-back" />
        <Kpi label="Net balance" value={money(sm.net_paise)} tone={(sm.net_paise || 0) >= 0 ? 'gold' : 'bad'} icon="wallet" />
      </KpiRow>

      <View style={[a.pad, { gap: 10, marginBottom: 10 }]}>
        <Chips options={PERIODS} value={period} onChange={setPeriod} />
        <Chips options={TYPES} value={type} onChange={setType} />
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={theme.textMuted} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={load} returnKeyType="search" placeholder="Search party, voucher, UTR, notes"
            placeholderTextColor={theme.textMuted} style={{ flex: 1, color: theme.white, paddingVertical: 10 }} />
        </View>
      </View>

      <View style={[a.row, a.pad, { marginBottom: 12, flexWrap: 'wrap' }]}>
        <Btn small title="+ Income" onPress={() => openNew('income')} />
        <Btn small kind="ghost" title="+ Expense" onPress={() => openNew('expense')} />
        <Btn small kind="ghost" title="+ Refund" onPress={() => openNew('refund')} />
      </View>

      {topCats.length ? (
        <Card title="Where the money went" sub="Top categories in this period">
          {topCats.map((c: any) => (
            <View key={c.type + c.category} style={styles.catRow}>
              <Text style={styles.catName} numberOfLines={1}>{c.category}</Text>
              <View style={styles.barBg}><View style={[styles.bar, { width: `${(c.amount_paise / maxCat) * 100}%`, backgroundColor: TYPE_COLOR[c.type] }]} /></View>
              <Text style={styles.catAmt}>{money(c.amount_paise)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Text style={a.sec}>Entries ({items.length})</Text>
      {items.length === 0 ? <Empty icon="book-outline" text="No entries for this period. Add income, expenses or refunds with the buttons above." /> : null}
      {items.map((r) => (
        <TouchableOpacity key={r.id} style={[styles.row, r.voided && { opacity: 0.45 }]} onPress={() => setDetail(r)}>
          <View style={[styles.typeDot, { backgroundColor: TYPE_COLOR[r.type] }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.party} numberOfLines={1}>{r.party || r.category}</Text>
            <Text style={a.muted} numberOfLines={1}>{r.category} · {r.method.toUpperCase()} · {r.date}{r.event_title ? ` · ${r.event_title}` : ''}</Text>
            <View style={[a.row, { marginTop: 6 }]}>
              <Text style={styles.voucher}>{r.voucher_no}</Text>
              {r.source === 'online' ? <Pill text="online" color={theme.success} /> : null}
              {r.source === 'offline_fee' ? <Pill text="fee" /> : null}
              {r.voided ? <Pill text="void" color={theme.danger} /> : null}
            </View>
          </View>
          <Text style={[styles.amt, { color: r.type === 'income' ? theme.success : TYPE_COLOR[r.type] }]}>
            {r.type === 'income' ? '+' : '−'}{money(r.amount)}
          </Text>
        </TouchableOpacity>
      ))}

      <Sheet visible={!!detail} onClose={() => setDetail(null)} title={detail?.voucher_no || ''}>
        {detail ? (
          <View style={{ gap: 8 }}>
            {[
              ['Type', detail.type], ['Amount', money(detail.amount)], ['Date', detail.date], ['Category', detail.category],
              ['Method', detail.method], ['Party', detail.party], ['Reference / UTR', detail.reference], ['Event', detail.event_title],
              ['Notes', detail.notes], ['Entered by', detail.created_by], ['Entered at', detail.created_at ? new Date(detail.created_at).toLocaleString() : ''],
              ...(detail.voided ? [['Voided', `${detail.void_reason} (by ${detail.voided_by})`]] : []),
              ...((detail.history || []).length ? [['Edits', `${detail.history.length} change(s), last by ${detail.history[detail.history.length - 1].by}`]] : []),
            ].filter(([, v]) => v).map(([k, v]) => (
              <View key={k} style={styles.kv}><Text style={styles.k}>{k}</Text><Text style={styles.v}>{String(v)}</Text></View>
            ))}
            {detail.source === 'online' ? (
              <Text style={[a.muted, { marginTop: 10 }]}>Online payments come from Razorpay automatically and cannot be edited here.</Text>
            ) : !detail.voided ? (
              <View style={{ marginTop: 14 }}>
                <Field label="REASON (needed only to void)" value={voidReason} onChangeText={setVoidReason} autoCapitalize="sentences" placeholder="e.g. duplicate entry" />
              </View>
            ) : null}
            {detail.source !== 'online' && !detail.voided ? (
              <View style={a.row}>
                <Btn title="Edit" icon="create-outline" onPress={() => openEdit(detail)} />
                <Btn title="Void" kind="danger" icon="close-circle-outline" onPress={() => voidEntry(detail)} />
              </View>
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={!!form} onClose={() => setForm(null)} title={editId ? 'Edit entry' : 'New ledger entry'}>
        {form ? (
          <>
            {!editId ? (
              <View style={{ marginBottom: 14 }}>
                <Text style={styles.lbl}>TYPE</Text>
                <Chips options={['income', 'expense', 'refund'] as const} value={form.type} onChange={(v) => setForm({ ...form, type: v, category: '' })} />
              </View>
            ) : null}
            <Field label="AMOUNT (₹)" value={form.amount} onChangeText={(v) => setForm({ ...form, amount: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" placeholder="0" />
            <Field label="DATE (YYYY-MM-DD)" value={form.date} onChangeText={(v) => setForm({ ...form, date: v })} />
            <Text style={styles.lbl}>CATEGORY</Text>
            <View style={{ marginBottom: 8 }}><Chips options={cats} value={form.category} onChange={(v) => setForm({ ...form, category: v })} labels={Object.fromEntries(cats.map((c) => [c, c]))} /></View>
            <Field label="OR TYPE A CATEGORY" value={form.category} onChangeText={(v) => setForm({ ...form, category: v })} autoCapitalize="sentences" />
            <Text style={styles.lbl}>PAYMENT METHOD</Text>
            <View style={{ marginBottom: 14 }}><Chips options={METHODS} value={form.method} onChange={(v) => setForm({ ...form, method: v })} /></View>
            <Field label={form.type === 'expense' ? 'PAID TO' : 'RECEIVED FROM / PAID TO'} value={form.party} onChangeText={(v) => setForm({ ...form, party: v })} autoCapitalize="words" />
            <Field label="REFERENCE (receipt no, UTR, cheque no)" value={form.reference} onChangeText={(v) => setForm({ ...form, reference: v })} />
            <Text style={styles.lbl}>EVENT (OPTIONAL)</Text>
            <View style={{ marginBottom: 14 }}>
              <Chips options={['', ...meta.events.map((e: any) => e.id)] as any} value={form.event_id}
                onChange={(v: string) => setForm({ ...form, event_id: v })}
                labels={{ '': 'NONE', ...Object.fromEntries(meta.events.map((e: any) => [e.id, e.title])) } as any} />
            </View>
            <Field label="NOTES" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline autoCapitalize="sentences" />
            <Btn title={editId ? 'Save changes' : 'Add entry'} icon="checkmark" onPress={save} loading={saving} />
          </>
        ) : null}
      </Sheet>
    </AdminScreen>
  );
}

const styles = themed(() => ({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: fg(0.03) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  typeDot: { width: 8, height: 36, borderRadius: 4 },
  party: { color: theme.white, fontSize: 15, fontWeight: '600', marginBottom: 2 },
  voucher: { color: theme.textMuted, fontSize: 10, letterSpacing: 1, fontWeight: '700' },
  amt: { fontSize: 16, fontWeight: '800' },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  catName: { color: theme.textSecondary, fontSize: 12, width: 120 },
  barBg: { flex: 1, height: 8, borderRadius: 4, backgroundColor: fg(0.06), overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 4 },
  catAmt: { color: theme.white, fontSize: 12, fontWeight: '700', width: 80, textAlign: 'right' },
  lbl: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
  kv: { flexDirection: 'row', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border },
  k: { color: theme.textMuted, fontSize: 12, width: 120 },
  v: { color: theme.white, fontSize: 13, flex: 1 },
}));
