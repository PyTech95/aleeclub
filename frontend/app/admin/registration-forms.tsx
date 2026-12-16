import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, Platform, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed, fg } from '../../src/theme';
import {
  AdminScreen, Card, Field, Chips, Btn, Pill, KpiRow, Kpi, Sheet, Empty, Toggle, IconBtn,
  notify, errMsg, confirmAsk, adminStyles as a,
} from '../../src/admin/ui';
import { exportToCsv } from '../../src/utils/csv';
import { sharePath } from '../../src/utils/share';

const WEB_APP_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://app.aleeclub.io').replace(/\/+$/, '');
const MODES = ['all', 'paid', 'new'] as const;
const STATUSES = ['all', 'submitted', 'verified', 'needs_info', 'rejected'] as const;
const STATUS_COLOR: Record<string, string> = { submitted: '#D4AF37', verified: '#2ecc71', needs_info: '#f39c12', rejected: '#e74c3c' };
const MODE_LABEL: Record<string, string> = { paid: 'Already paid', new: 'New registration' };
const LINKS = [
  { path: '/register-form', title: 'Both options (choose)', text: 'Fill your Alee Club Miss & Mr Teen India application form here:' },
  { path: '/register-form/paid', title: 'Already paid: fill your form', text: 'Already paid the Alee Club registration amount? Fill your application form here:' },
  { path: '/register-form/new', title: 'Still not registered', text: 'Register for Alee Club Miss & Mr Teen India here:' },
];

// Fields of the paper form, in its order, for the detail view and the CSV export.
const FIELDS: [string, string][] = [
  ['ref', 'Reference'], ['mode', 'Type'], ['status', 'Status'], ['created_at', 'Submitted at'],
  ['full_name', 'Name'], ['mobile', 'Mobile'], ['dob', 'Date of birth'], ['age', 'Age'], ['sex', 'Sex'],
  ['address', 'Address'], ['city', 'City'], ['pin_code', 'Pin code'], ['phone_res', 'Phone (R)'], ['email', 'E-mail'],
  ['school', 'School / college'], ['branch', 'Class / branch'],
  ['father_name', 'Father'], ['father_phone', 'Father phone'], ['father_occupation', 'Father occupation'],
  ['mother_name', 'Mother'], ['mother_phone', 'Mother phone'], ['mother_occupation', 'Mother occupation'],
  ['height', 'Height'], ['weight', 'Weight (kg)'], ['complexion', 'Complexion'],
  ['media_preference', 'Media preference'], ['media_reason', 'Why'], ['heard_from', 'Came to know through'],
  ['cultural_activities', 'Cultural activities'], ['why_participate', 'Why participate'], ['audition_city', 'Audition city'],
  ['guardian_name', 'Guardian'], ['guardian_relation', 'Relationship'],
  ['payment_method', 'Paid by'], ['transaction_id', 'Transaction id'], ['amount_paid', 'Amount paid'], ['has_screenshot', 'Screenshot'],
  ['admin_note', 'Admin note'], ['reviewed_by', 'Reviewed by'],
];

const fmt = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};

export default function RegistrationForms() {
  const [mode, setMode] = useState<(typeof MODES)[number]>('all');
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('all');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ items: any[]; counts: Record<string, number> }>({ items: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<any>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [cfg, setCfg] = useState<any>(null);
  const [zoom, setZoom] = useState('');

  const load = async (m = mode, st = status) => {
    try {
      const params: any = {};
      if (m !== 'all') params.mode = m;
      if (st !== 'all') params.status = st;
      if (q.trim()) params.q = q.trim();
      const { data } = await api.get('/admin/registration-forms', { params });
      setData(data);
    } catch (e) { notify('Could not load', errMsg(e)); } finally { setLoading(false); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const count = (m: string, st?: string) => Object.entries(data.counts)
    .filter(([k]) => (m === 'all' || k.startsWith(m + ':')) && (!st || k.endsWith(':' + st)))
    .reduce((s, [, n]) => s + n, 0);

  const openForm = async (id: string) => {
    try {
      const { data } = await api.get(`/admin/registration-forms/${id}`);
      setOpen(data); setNote(data.admin_note || '');
    } catch (e) { notify('Could not open', errMsg(e)); }
  };

  const setFormStatus = async (st: string) => {
    setSaving(true);
    try {
      await api.put(`/admin/registration-forms/${open.id}`, { status: st, admin_note: note });
      setOpen({ ...open, status: st, admin_note: note });
      await load();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!(await confirmAsk('Delete this form?', `${open.full_name} (${open.ref}) will be deleted for good, with the photos.`))) return;
    try { await api.delete(`/admin/registration-forms/${open.id}`); setOpen(null); await load(); } catch (e) { notify('Not deleted', errMsg(e)); }
  };

  const exportCsv = () => {
    exportToCsv(`registration-forms-${new Date().toISOString().slice(0, 10)}.csv`,
      data.items.map((r) => Object.fromEntries(FIELDS.map(([k, label]) => [label, k === 'mode' ? MODE_LABEL[r[k]] : k === 'has_screenshot' ? (r[k] ? 'yes' : 'no') : r[k] ?? '']))));
  };

  const openSettings = async () => {
    try { const { data } = await api.get('/admin/registration-forms/settings'); setCfg({ ...data, fee: String(data.fee), cities: (data.cities || []).join(', ') }); }
    catch (e) { notify('Could not load', errMsg(e)); }
  };
  const saveSettings = async () => {
    setSaving(true);
    try {
      await api.put('/admin/registration-forms/settings', {
        open: cfg.open, title: cfg.title, subtitle: cfg.subtitle, fee: parseInt(cfg.fee, 10) || 0,
        pay_number: cfg.pay_number, upi_id: cfg.upi_id, pay_name: cfg.pay_name, note: cfg.note,
        cities: String(cfg.cities).split(',').map((c: string) => c.trim()).filter(Boolean),
      });
      setCfg(null); notify('Saved', 'The form now shows these details.');
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  const copy = async (url: string) => {
    const nav: any = (globalThis as any).navigator;
    if (Platform.OS === 'web' && nav?.clipboard) { await nav.clipboard.writeText(url); notify('Link copied', url); }
    else notify('Link', url);
  };

  return (
    <AdminScreen eyebrow="OPERATIONS" title="Registration Forms" onRefresh={() => load()} loading={loading}
      right={<View style={{ flexDirection: 'row', gap: 8 }}><IconBtn icon="download-outline" label="CSV" onPress={exportCsv} /><IconBtn icon="settings-outline" label="Form settings" onPress={openSettings} /></View>}>
      <KpiRow>
        <Kpi label="Already paid" value={count('paid')} icon="checkmark-done" hint={`${count('paid', 'submitted')} to verify`} tone="gold" />
        <Kpi label="New registrations" value={count('new')} icon="person-add" hint={`${count('new', 'submitted')} to verify`} tone="gold" />
        <Kpi label="Verified" value={count('all', 'verified')} icon="shield-checkmark" tone="good" />
      </KpiRow>

      <Card title="Share the form" sub="Send these links on WhatsApp. They open without login on the website and Android app.">
        {LINKS.map((l) => (
          <View key={l.path} style={st.linkRow}>
            <View style={{ flex: 1 }}>
              <Text style={a.strong}>{l.title}</Text>
              <Text style={[a.muted, { marginTop: 2 }]} selectable>{WEB_APP_URL}{l.path}</Text>
            </View>
            <Btn small kind="ghost" icon="copy-outline" title="Copy" onPress={() => copy(WEB_APP_URL + l.path)} />
            <Btn small kind="ghost" icon="logo-whatsapp" title="Send" onPress={() => {
              const msg = encodeURIComponent(`${l.text}\n${WEB_APP_URL}${l.path}`);
              if (Platform.OS === 'web') (globalThis as any).window?.open(`https://wa.me/?text=${msg}`, '_blank');
              else sharePath(l.path, 'Alee Club application form', l.text);
            }} />
          </View>
        ))}
      </Card>

      <View style={[a.pad, { gap: 10, marginBottom: 12 }]}>
        <Chips options={MODES} value={mode} onChange={(m) => { setMode(m); load(m, status); }}
          labels={{ all: `ALL (${count('all')})`, paid: `ALREADY PAID (${count('paid')})`, new: `NEW (${count('new')})` }} />
        <Chips options={STATUSES} value={status} onChange={(s) => { setStatus(s); load(mode, s); }} />
        <View style={st.search}>
          <Ionicons name="search" size={16} color={theme.textMuted} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => load()} placeholder="Search name, mobile, reference, city, transaction id"
            placeholderTextColor={theme.textMuted} style={{ flex: 1, color: theme.white, paddingVertical: 10 }} returnKeyType="search" />
        </View>
      </View>

      {data.items.length === 0 ? <Empty text="No forms yet. Share the link above with your participants." /> : null}
      {data.items.map((r) => (
        <TouchableOpacity key={r.id} onPress={() => openForm(r.id)} activeOpacity={0.8}>
          <Card>
            <View style={a.row}>
              <View style={{ flex: 1 }}>
                <Text style={a.strong}>{r.full_name}</Text>
                <Text style={[a.muted, { marginTop: 3 }]}>{r.ref} · +{r.mobile} · {r.city} · Age {r.age} · Audition: {r.audition_city}</Text>
                <View style={[a.row, { marginTop: 8, flexWrap: 'wrap' }]}>
                  <Pill text={MODE_LABEL[r.mode] || r.mode} />
                  <Pill text={(r.status || '').replace('_', ' ')} color={STATUS_COLOR[r.status]} />
                  {r.has_screenshot ? <Pill text="screenshot" color={theme.success} /> : <Pill text={r.transaction_id ? `txn ${r.transaction_id}` : 'no proof'} color={r.transaction_id ? theme.textSecondary : theme.danger} />}
                  <Text style={a.muted}>{fmt(r.created_at)}</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.gold} />
            </View>
          </Card>
        </TouchableOpacity>
      ))}

      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open ? `${open.full_name} · ${open.ref}` : ''}>
        {open ? (
          <View>
            <View style={st.imgRow}>
              {[['photo', 'Photo'], ['full_photo', 'Full length'], ['payment_screenshot', 'Payment']].map(([k, label]) => (
                <View key={k} style={{ alignItems: 'center', gap: 4 }}>
                  {open[k] ? (
                    <TouchableOpacity onPress={() => setZoom(open[k])}><Image source={{ uri: open[k] }} style={st.img} /></TouchableOpacity>
                  ) : <View style={[st.img, st.noImg]}><Text style={a.muted}>none</Text></View>}
                  <Text style={a.muted}>{label}</Text>
                </View>
              ))}
            </View>
            {FIELDS.filter(([k]) => !['ref', 'admin_note', 'reviewed_by'].includes(k)).map(([k, label]) => {
              let v = open[k];
              if (k === 'mode') v = MODE_LABEL[v];
              if (k === 'created_at') v = fmt(v);
              if (k === 'has_screenshot') v = v ? 'yes' : 'no';
              if (v === undefined || v === null || v === '') return null;
              return (
                <View key={k} style={st.kv}>
                  <Text style={st.k}>{label}</Text>
                  <Text style={st.v} selectable>{String(v).replace(/_/g, ' ')}</Text>
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <Btn small kind="ghost" icon="call-outline" title="Call" onPress={() => Linking.openURL(`tel:+${open.mobile}`)} />
              <Btn small kind="ghost" icon="logo-whatsapp" title="WhatsApp" onPress={() => Linking.openURL(`https://wa.me/${open.mobile}`)} />
            </View>
            <View style={{ marginTop: 16 }}>
              <Field label="ADMIN NOTE" value={note} onChangeText={setNote} multiline placeholder="e.g. Payment checked in Paytm on 16 Dec" />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Btn title="Verified" icon="checkmark-circle" onPress={() => setFormStatus('verified')} loading={saving} />
              <Btn kind="ghost" title="Needs info" onPress={() => setFormStatus('needs_info')} />
              <Btn kind="danger" title="Reject" onPress={() => setFormStatus('rejected')} />
              <Btn kind="danger" icon="trash-outline" title="Delete" onPress={remove} />
            </View>
            {open.reviewed_by ? <Text style={[a.muted, { marginTop: 10 }]}>Last updated by {open.reviewed_by}, {fmt(open.reviewed_at)}</Text> : null}
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={!!zoom} onClose={() => setZoom('')} title="Image">
        {zoom ? <Image source={{ uri: zoom }} style={{ width: '100%', height: 520 }} resizeMode="contain" /> : null}
      </Sheet>

      <Sheet visible={!!cfg} onClose={() => setCfg(null)} title="Form settings">
        {cfg ? (
          <View>
            <Toggle label="Form is open" value={!!cfg.open} onChange={(v) => setCfg({ ...cfg, open: v })} hint="Turn off to stop new submissions." />
            <Field label="CONTEST TITLE" value={cfg.title} onChangeText={(v) => setCfg({ ...cfg, title: v })} autoCapitalize="sentences" />
            <Field label="SUBTITLE" value={cfg.subtitle} onChangeText={(v) => setCfg({ ...cfg, subtitle: v })} autoCapitalize="sentences" />
            <Field label="REGISTRATION FEE (₹)" value={cfg.fee} onChangeText={(v) => setCfg({ ...cfg, fee: v.replace(/\D/g, '') })} keyboardType="number-pad" />
            <Field label="PAYTM / GOOGLE PAY NUMBER" value={cfg.pay_number} onChangeText={(v) => setCfg({ ...cfg, pay_number: v })} keyboardType="phone-pad" />
            <Field label="UPI ID (OPTIONAL)" value={cfg.upi_id} onChangeText={(v) => setCfg({ ...cfg, upi_id: v })} />
            <Field label="PAY TO (NAME)" value={cfg.pay_name} onChangeText={(v) => setCfg({ ...cfg, pay_name: v })} autoCapitalize="words" />
            <Field label="AUDITION CITIES" value={cfg.cities} onChangeText={(v) => setCfg({ ...cfg, cities: v })} multiline hint="Separate with commas." autoCapitalize="words" />
            <Field label="NOTE ON THE PAYMENT STEP (OPTIONAL)" value={cfg.note} onChangeText={(v) => setCfg({ ...cfg, note: v })} multiline autoCapitalize="sentences" />
            <Btn title="Save" onPress={saveSettings} loading={saving} />
          </View>
        ) : null}
      </Sheet>
    </AdminScreen>
  );
}

const st = themed(() => ({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12, backgroundColor: fg(0.03) },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.border, flexWrap: 'wrap' },
  imgRow: { flexDirection: 'row', gap: 12, marginBottom: 14, flexWrap: 'wrap' },
  img: { width: 110, height: 140, borderRadius: 10, backgroundColor: fg(0.05) },
  noImg: { alignItems: 'center', justifyContent: 'center' },
  kv: { flexDirection: 'row', gap: 12, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: theme.border },
  k: { color: theme.textMuted, fontSize: 12, width: 130 },
  v: { color: theme.white, fontSize: 13, flex: 1 },
}));
