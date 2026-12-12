import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { theme, themed, fg } from '../../src/theme';
import {
  AdminScreen, Card, Field, Chips, Btn, Pill, Empty, Sheet, Toggle, Check, Kpi, KpiRow,
  notify, confirmAsk, errMsg, fmtIst, useEvents, adminStyles as a,
} from '../../src/admin/ui';

const KINDS = ['registration', 'screening', 'audition', 'workshop', 'semi_final', 'final', 'other'] as const;
const STATUSES = ['applied', 'under_review', 'shortlisted', 'selected', 'rejected'] as const;
const STATUS_COLOR: Record<string, string> = { applied: '#3B82F6', under_review: '#F59E0B', shortlisted: '#8B5CF6', selected: '#10B981', rejected: '#EF4444' };

/** Rounds, candidate pipeline, audition call letters and event announcements. */
export default function Auditions() {
  const events = useEvents();
  const [eventId, setEventId] = useState('');
  const [data, setData] = useState<any>(null);
  const [roundF, setRoundF] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [roundsOpen, setRoundsOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);
  const [updates, setUpdates] = useState<any[]>([]);
  const [upd, setUpd] = useState({ title: '', body: '', pinned: false, notify: true });
  const [posting, setPosting] = useState(false);

  useEffect(() => { if (!eventId && events[0]) setEventId(events[0].id); }, [events, eventId]);

  const load = async () => {
    if (!eventId) return;
    try {
      const [p, u] = await Promise.all([api.get(`/admin/events/${eventId}/pipeline`), api.get(`/events/${eventId}/updates`)]);
      setData(p.data); setUpdates(u.data || []);
    } catch (e) { notify('Could not load', errMsg(e)); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { load(); }, [eventId]));
  useEffect(() => { setSel({}); setRoundF(''); }, [eventId]);

  const list = useMemo(() => (data?.applications || []).filter((x: any) =>
    (!roundF || x.round_key === roundF) &&
    (!q || `${x.full_name} ${x.city} ${x.reg_no} ${x.roll_no || ''} ${x.phone}`.toLowerCase().includes(q.toLowerCase()))), [data, roundF, q]);
  const ids = Object.keys(sel).filter((k) => sel[k]);
  const allOn = list.length > 0 && list.every((x: any) => sel[x.id]);

  const postUpdate = async () => {
    if (!upd.title.trim() || !upd.body.trim()) { notify('Write a title and message'); return; }
    setPosting(true);
    try {
      const { data: r } = await api.post(`/admin/events/${eventId}/updates`, upd);
      notify('Posted', upd.notify ? `Sent to ${r.notified} applicant(s).` : 'Visible on the event and in the tracker.');
      setUpd({ title: '', body: '', pinned: false, notify: true }); load();
    } catch (e) { notify('Not posted', errMsg(e)); } finally { setPosting(false); }
  };

  const roundName = (k: string) => (data?.rounds || []).find((r: any) => r.key === k)?.name || k;

  return (
    <AdminScreen eyebrow="AUDITIONS" title="Rounds & Auditions" onRefresh={load}>
      <View style={[a.pad, { marginBottom: 12 }]}>
        <Chips options={events.map((e) => e.id)} value={eventId} onChange={setEventId} labels={Object.fromEntries(events.map((e) => [e.id, e.title]))} />
      </View>
      {!events.length ? <Empty icon="calendar-outline" text="Create an event first (Admin → Events)." /> : null}

      {data ? (
        <>
          <KpiRow>
            {data.rounds.map((r: any) => <Kpi key={r.key} label={r.name} value={data.counts[r.key] || 0} icon="people" />)}
          </KpiRow>

          <Card title="Rounds" sub="The stages candidates move through. Shown to every applicant in their audition tracker."
            right={<Btn small kind="ghost" icon="create-outline" title="Edit rounds" onPress={() => setRoundsOpen(true)} />}>
            {data.rounds.map((r: any, i: number) => (
              <View key={r.key} style={[a.row, { paddingVertical: 6 }]}>
                <View style={st.num}><Text style={st.numTxt}>{i + 1}</Text></View>
                <Text style={[a.strong, { flex: 1 }]}>{r.name}</Text>
                <Text style={a.muted}>{[r.date, r.city].filter(Boolean).join(' · ')}</Text>
              </View>
            ))}
          </Card>

          <Card title="Candidates" sub="Select candidates, then move them to the next round or send their audition call letter. They get a notification instantly.">
            <View style={{ marginBottom: 10 }}>
              <Chips options={['', ...data.rounds.map((r: any) => r.key)] as any} value={roundF as any} onChange={(v: any) => setRoundF(v)}
                labels={{ '': `ALL (${data.applications.length})`, ...Object.fromEntries(data.rounds.map((r: any) => [r.key, `${r.name.toUpperCase()} (${data.counts[r.key] || 0})`])) } as any} />
            </View>
            <TextInput value={q} onChangeText={setQ} placeholder="Search name, city, reg. no., phone" placeholderTextColor={theme.textMuted} style={st.search} />
            <View style={[a.row, { marginVertical: 10, flexWrap: 'wrap' }]}>
              <TouchableOpacity onPress={() => setSel(allOn ? {} : Object.fromEntries(list.map((x: any) => [x.id, true])))} style={a.row}>
                <Ionicons name={allOn ? 'checkbox' : 'square-outline'} size={20} color={theme.gold} />
                <Text style={a.body}>{ids.length ? `${ids.length} selected` : 'Select all'}</Text>
              </TouchableOpacity>
              <View style={{ flex: 1 }} />
              <Btn small icon="arrow-forward-circle" title="Move / status" disabled={!ids.length} onPress={() => setMoveOpen(true)} />
              <Btn small kind="ghost" icon="mail-open-outline" title="Call letter" disabled={!ids.length} onPress={() => setSlotOpen(true)} />
            </View>
            {list.length === 0 ? <Empty icon="people-outline" text="No candidates here yet." /> : list.map((x: any) => (
              <TouchableOpacity key={x.id} onPress={() => setSel((s) => ({ ...s, [x.id]: !s[x.id] }))} style={[st.cand, sel[x.id] && { borderColor: theme.gold }]}>
                <Ionicons name={sel[x.id] ? 'checkbox' : 'square-outline'} size={20} color={theme.gold} />
                <View style={{ flex: 1 }}>
                  <Text style={a.strong}>{x.full_name} <Text style={a.muted}>· {x.age} · {x.city}</Text></Text>
                  <Text style={a.muted}>{x.reg_no}{x.roll_no ? ` · Roll ${x.roll_no}` : ''} · {roundName(x.round_key)}{x.payment_status === 'pending' ? ' · fee pending' : ''}</Text>
                  {x.slot ? <Text style={[a.muted, { color: theme.gold }]}>Call: {x.slot.date} {x.slot.time} · {x.slot.venue}</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Pill text={(x.status || '').replace('_', ' ')} color={STATUS_COLOR[x.status] || theme.gold} />
                  {x.public_consent ? <Pill text="public ok" color={theme.success} /> : null}
                </View>
              </TouchableOpacity>
            ))}
          </Card>

          <Card title="Post an audition update" sub="Venue changes, dress code, timings, documents to bring… Appears on the event page and in every applicant's tracker.">
            <Field label="TITLE" value={upd.title} onChangeText={(t) => setUpd({ ...upd, title: t })} autoCapitalize="sentences" placeholder="Reporting time changed to 9:30 AM" maxLength={140} />
            <Field label="MESSAGE" value={upd.body} onChangeText={(t) => setUpd({ ...upd, body: t })} autoCapitalize="sentences" multiline maxLength={3000} />
            <Toggle label="Pin to top" value={upd.pinned} onChange={(v) => setUpd({ ...upd, pinned: v })} />
            <Toggle label="Notify all applicants (in-app + push)" value={upd.notify} onChange={(v) => setUpd({ ...upd, notify: v })} />
            <Btn title="Post update" icon="send" onPress={postUpdate} loading={posting} />
          </Card>
          {updates.map((u) => (
            <Card key={u.id}>
              <View style={[a.row, { justifyContent: 'space-between' }]}>
                <Text style={[a.strong, { flex: 1 }]}>{u.pinned ? '📌 ' : ''}{u.title}</Text>
                <TouchableOpacity onPress={async () => { if (await confirmAsk('Delete update?', u.title)) { await api.delete(`/admin/event-updates/${u.id}`); load(); } }}>
                  <Ionicons name="trash-outline" size={18} color={theme.danger} />
                </TouchableOpacity>
              </View>
              <Text style={[a.body, { marginTop: 4 }]}>{u.body}</Text>
              <Text style={[a.muted, { marginTop: 6 }]}>{fmtIst(u.created_at)}</Text>
            </Card>
          ))}

          <RoundsSheet visible={roundsOpen} onClose={() => setRoundsOpen(false)} eventId={eventId} rounds={data.rounds} onSaved={load} />
          <MoveSheet visible={moveOpen} onClose={() => setMoveOpen(false)} eventId={eventId} rounds={data.rounds} ids={ids} onDone={() => { setSel({}); load(); }} />
          <SlotSheet visible={slotOpen} onClose={() => setSlotOpen(false)} event={data.event} rounds={data.rounds} ids={ids} onDone={() => { setSel({}); load(); }} />
        </>
      ) : null}
    </AdminScreen>
  );
}

function RoundsSheet({ visible, onClose, eventId, rounds, onSaved }: any) {
  const [items, setItems] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (visible) setItems(rounds.map((r: any) => ({ ...r }))); }, [visible, rounds]);
  const set = (i: number, k: string, v: any) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const move = (i: number, d: number) => setItems((xs) => {
    const ys = [...xs]; const j = i + d; if (j < 0 || j >= ys.length) return xs; [ys[i], ys[j]] = [ys[j], ys[i]]; return ys;
  });
  const save = async () => {
    setSaving(true);
    try { await api.put(`/admin/events/${eventId}/rounds`, { rounds: items }); onSaved(); onClose(); } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Edit rounds">
      {items.map((r, i) => (
        <View key={i} style={st.roundEdit}>
          <View style={[a.row, { marginBottom: 8 }]}>
            <Text style={[a.strong, { flex: 1 }]}>Round {i + 1}</Text>
            <TouchableOpacity onPress={() => move(i, -1)}><Ionicons name="arrow-up" size={18} color={theme.textSecondary} /></TouchableOpacity>
            <TouchableOpacity onPress={() => move(i, 1)}><Ionicons name="arrow-down" size={18} color={theme.textSecondary} /></TouchableOpacity>
            <TouchableOpacity onPress={() => setItems((xs) => xs.filter((_, j) => j !== i))}><Ionicons name="trash-outline" size={18} color={theme.danger} /></TouchableOpacity>
          </View>
          <Field label="NAME" value={r.name} onChangeText={(t) => set(i, 'name', t)} autoCapitalize="words" />
          <View style={{ marginBottom: 12 }}><Chips options={KINDS} value={r.kind} onChange={(v) => set(i, 'kind', v)} /></View>
          <Field label="DATE (YYYY-MM-DD)" value={r.date || ''} onChangeText={(t) => set(i, 'date', t)} placeholder="2027-04-15" />
          <Field label="CITY" value={r.city || ''} onChangeText={(t) => set(i, 'city', t)} autoCapitalize="words" />
          <Field label="VENUE" value={r.venue || ''} onChangeText={(t) => set(i, 'venue', t)} autoCapitalize="words" />
        </View>
      ))}
      <Btn kind="ghost" icon="add" title="Add round" onPress={() => setItems((xs) => [...xs, { name: '', kind: 'other' }])} />
      <View style={{ height: 10 }} />
      <Btn title="Save rounds" icon="checkmark" onPress={save} loading={saving} />
    </Sheet>
  );
}

function MoveSheet({ visible, onClose, eventId, rounds, ids, onDone }: any) {
  const [roundKey, setRoundKey] = useState('');
  const [status, setStatus] = useState<string>('');
  const [note, setNote] = useState('');
  const [notifyOn, setNotifyOn] = useState(true);
  const [saving, setSaving] = useState(false);
  const go = async () => {
    if (!roundKey && !status) { notify('Choose a round or a status'); return; }
    setSaving(true);
    try {
      const { data } = await api.post(`/admin/events/${eventId}/move`, { application_ids: ids, round_key: roundKey || null, status: status || null, note, notify: notifyOn });
      notify('Updated', `${data.updated} candidate(s) updated${notifyOn ? ' and notified' : ''}.`);
      setNote(''); onDone(); onClose();
    } catch (e) { notify('Not updated', errMsg(e)); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={`Move ${ids.length} candidate(s)`}>
      <Text style={st.lbl}>MOVE TO ROUND</Text>
      <View style={{ marginBottom: 12 }}>
        <Chips options={['', ...rounds.map((r: any) => r.key)] as any} value={roundKey as any} onChange={(v: any) => setRoundKey(v)}
          labels={{ '': 'KEEP ROUND', ...Object.fromEntries(rounds.map((r: any) => [r.key, r.name.toUpperCase()])) } as any} />
      </View>
      <Text style={st.lbl}>STATUS</Text>
      <View style={{ marginBottom: 12 }}>
        <Chips options={['', ...STATUSES] as any} value={status as any} onChange={(v: any) => setStatus(v)} labels={{ '': 'KEEP STATUS' } as any} />
      </View>
      <Field label="MESSAGE TO CANDIDATES (OPTIONAL)" value={note} onChangeText={setNote} multiline autoCapitalize="sentences" placeholder="Leave empty for a standard congratulations / update message" />
      <Toggle label="Send notification (in-app + push)" value={notifyOn} onChange={setNotifyOn} />
      <Btn title="Update candidates" icon="checkmark" onPress={go} loading={saving} />
    </Sheet>
  );
}

function SlotSheet({ visible, onClose, event, rounds, ids, onDone }: any) {
  const [f, setF] = useState({ round_key: '', date: '', start_time: '10:00', interval_minutes: '0', venue: '', city: '', notes: '' });
  const [notifyOn, setNotifyOn] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (visible) setF((x) => ({ ...x, city: x.city || event?.city || '', venue: x.venue || event?.venue || '' })); }, [visible, event]);
  const go = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || !f.venue.trim()) { notify('Add the date (YYYY-MM-DD) and venue'); return; }
    setSaving(true);
    try {
      const { data } = await api.post(`/admin/events/${event.id}/slots`, {
        ...f, round_key: f.round_key || null, interval_minutes: parseInt(f.interval_minutes || '0', 10) || 0, application_ids: ids, notify: notifyOn,
      });
      notify('Call letters sent', `${data.updated} candidate(s) can now see their date, time, venue and roll number.`);
      onDone(); onClose();
    } catch (e) { notify('Not sent', errMsg(e)); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={`Call letter for ${ids.length}`}>
      <Text style={st.lbl}>ROUND</Text>
      <View style={{ marginBottom: 12 }}>
        <Chips options={['', ...rounds.map((r: any) => r.key)] as any} value={f.round_key as any} onChange={(v: any) => setF({ ...f, round_key: v })}
          labels={{ '': 'AUDITION', ...Object.fromEntries(rounds.map((r: any) => [r.key, r.name.toUpperCase()])) } as any} />
      </View>
      <Field label="DATE (YYYY-MM-DD)" value={f.date} onChangeText={(t) => setF({ ...f, date: t })} placeholder="2027-04-15" />
      <Field label="FIRST REPORTING TIME (24h)" value={f.start_time} onChangeText={(t) => setF({ ...f, start_time: t })} placeholder="10:00" />
      <Field label="MINUTES BETWEEN CANDIDATES" value={f.interval_minutes} onChangeText={(t) => setF({ ...f, interval_minutes: t.replace(/\D/g, '') })} keyboardType="number-pad"
        hint="0 = everyone reports at the same time. 10 = 10:00, 10:10, 10:20… in registration order." />
      <Field label="VENUE" value={f.venue} onChangeText={(t) => setF({ ...f, venue: t })} autoCapitalize="words" />
      <Field label="CITY" value={f.city} onChangeText={(t) => setF({ ...f, city: t })} autoCapitalize="words" hint="Roll numbers start with the first 3 letters, e.g. DEL-0001." />
      <Field label="INSTRUCTIONS (OPTIONAL)" value={f.notes} onChangeText={(t) => setF({ ...f, notes: t })} multiline autoCapitalize="sentences" placeholder="Dress code, documents to bring…" />
      <Toggle label="Send notification (in-app + push)" value={notifyOn} onChange={setNotifyOn} />
      <Btn title="Send call letters" icon="send" onPress={go} loading={saving} />
    </Sheet>
  );
}

const st = themed(() => ({
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(212,175,55,0.15)', alignItems: 'center', justifyContent: 'center' },
  numTxt: { color: theme.gold, fontSize: 12, fontWeight: '800' },
  search: { borderWidth: 1, borderColor: theme.border, backgroundColor: fg(0.03), borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, color: theme.white, fontSize: 14 },
  cand: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 8 },
  roundEdit: { padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.border, marginBottom: 12 },
  lbl: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
}));
