import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { theme, themed } from '../../src/theme';
import {
  AdminScreen, Card, Field, Chips, Btn, Pill, Empty, Sheet, Toggle, Check, ImageField,
  notify, confirmAsk, errMsg, toIstInput, fromIstInput, fmtIst, imgSrc, useEvents, adminStyles as a,
} from '../../src/admin/ui';

const STATE_COLOR: Record<string, string> = { live: '#DC2626', upcoming: '#F59E0B', closed: '#6B7280', draft: '#3B82F6' };
const blank = { title: '', description: '', event_id: '', status: 'draft', starts_at: '', ends_at: '', vote_limit: 'daily', show_counts: false, results_public: true, candidates: [] as any[] };

/** Free fan voting (People's Choice). */
export default function Voting() {
  const [polls, setPolls] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<any>(null);
  const load = async () => { try { setPolls((await api.get('/admin/polls')).data); } catch (e) { notify('Could not load', errMsg(e)); setPolls([]); } };
  useFocusEffect(useCallback(() => { load(); }, []));

  return (
    <AdminScreen eyebrow="FANS" title="Fan Voting" onRefresh={load} right={<Btn small icon="add" title="New poll" onPress={() => setEdit({ ...blank })} />}>
      <Card>
        <Text style={a.body}>
          Voting is always free: one account gets one vote per poll (or one per day). Votes can never be sold — paid voting counts as gambling on Google Play and the App Store.
          Only candidates who agreed to appear publicly can be added (a parent/guardian decides for under-18s). Use the result as “People’s Choice”; the jury decides main titles.
        </Text>
      </Card>
      {polls === null ? null : polls.length === 0 ? <Empty icon="heart-outline" text="No polls yet. Create one when a round is ready for fan voting." /> : polls.map((p) => (
        <Card key={p.id}>
          <View style={[a.row, { justifyContent: 'space-between' }]}>
            <Text style={[a.strong, { flex: 1 }]}>{p.title}</Text>
            <Pill text={p.state} color={STATE_COLOR[p.state] || theme.gold} />
          </View>
          <Text style={[a.muted, { marginTop: 4 }]}>
            {p.event_title ? `${p.event_title} · ` : ''}{p.vote_limit === 'daily' ? '1 vote/day' : '1 vote'} · {p.total_votes ?? 0} votes from {p.voters} people
          </Text>
          <Text style={a.muted}>{p.starts_at ? `Opens ${fmtIst(p.starts_at)}` : 'Opens when set live'}{p.ends_at ? ` · Closes ${fmtIst(p.ends_at)}` : ''}</Text>
          <View style={{ marginTop: 10, gap: 6 }}>
            {p.candidates.slice(0, 6).map((c: any, i: number) => (
              <View key={c.id} style={a.row}>
                <Text style={[a.muted, { width: 18 }]}>{i + 1}.</Text>
                <Text style={[a.body, { flex: 1 }]} numberOfLines={1}>{c.name}{c.city ? ` · ${c.city}` : ''}</Text>
                <Text style={[a.strong, { fontSize: 13 }]}>{c.votes ?? 0}</Text>
              </View>
            ))}
          </View>
          <View style={[a.row, { marginTop: 12, flexWrap: 'wrap' }]}>
            <Btn small kind="ghost" icon="create-outline" title="Edit" onPress={() => setEdit({ ...p, event_id: p.event_id || '', starts_at: toIstInput(p.starts_at), ends_at: toIstInput(p.ends_at) })} />
            {p.status !== 'live' ? <Btn small icon="play" title="Go live" onPress={() => quick(p, 'live', load)} /> : <Btn small kind="ghost" icon="stop" title="Close voting" onPress={() => quick(p, 'closed', load)} />}
            <Btn small kind="danger" icon="trash-outline" title="Delete" onPress={async () => {
              if (await confirmAsk('Delete poll?', 'All its votes are deleted too.')) { await api.delete(`/admin/polls/${p.id}`); load(); }
            }} />
          </View>
        </Card>
      ))}
      <PollSheet value={edit} onClose={() => setEdit(null)} onSaved={load} />
    </AdminScreen>
  );
}

const toBody = (p: any) => ({
  title: p.title, description: p.description || '', event_id: p.event_id || null, status: p.status,
  starts_at: fromIstInput(p.starts_at || ''), ends_at: fromIstInput(p.ends_at || ''), vote_limit: p.vote_limit,
  show_counts: !!p.show_counts, results_public: p.results_public !== false,
  candidates: (p.candidates || []).map((c: any) => ({ id: c.id, application_id: c.application_id || null, name: c.name, city: c.city || '', photo_url: c.photo_url || '', bio: c.bio || '' })),
});

async function quick(p: any, status: string, done: () => void) {
  try {
    await api.put(`/admin/polls/${p.id}`, toBody({ ...p, starts_at: toIstInput(p.starts_at), ends_at: toIstInput(p.ends_at), status }));
    done();
  } catch (e) { notify('Not changed', errMsg(e)); }
}

function PollSheet({ value, onClose, onSaved }: any) {
  const events = useEvents();
  const [p, setP] = useState<any>(blank);
  const [saving, setSaving] = useState(false);
  const [pool, setPool] = useState<any>(null);
  const [guest, setGuest] = useState({ name: '', city: '', photo_url: '' });
  useEffect(() => { if (value) { setP({ ...blank, ...value }); setPool(null); } }, [value]);

  const loadPool = async () => {
    if (!p.event_id) { notify('Choose the event first'); return; }
    try { setPool((await api.get(`/admin/events/${p.event_id}/public-candidates`)).data); } catch (e) { notify('Could not load', errMsg(e)); }
  };
  const has = (appId: string) => p.candidates.some((c: any) => c.application_id === appId);
  const toggle = (c: any) => setP((x: any) => ({
    ...x, candidates: has(c.application_id) ? x.candidates.filter((y: any) => y.application_id !== c.application_id)
      : [...x.candidates, { application_id: c.application_id, name: c.name, city: c.city, photo_url: c.photo_url, bio: c.bio }],
  }));
  const save = async () => {
    if (!p.title.trim()) { notify('Give the poll a title'); return; }
    if (p.status === 'live' && p.candidates.length < 2) { notify('Add at least 2 candidates before going live'); return; }
    setSaving(true);
    try {
      if (p.id) await api.put(`/admin/polls/${p.id}`, toBody(p)); else await api.post('/admin/polls', toBody(p));
      onSaved(); onClose();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  return (
    <Sheet visible={!!value} onClose={onClose} title={p.id ? 'Edit poll' : 'New poll'}>
      <Field label="TITLE" value={p.title} onChangeText={(t) => setP({ ...p, title: t })} autoCapitalize="sentences" placeholder="People's Choice — Miss Teen India 2027" />
      <Field label="DESCRIPTION" value={p.description} onChangeText={(t) => setP({ ...p, description: t })} multiline autoCapitalize="sentences" />
      <Text style={s.lbl}>EVENT</Text>
      <View style={{ marginBottom: 12 }}>
        <Chips options={['', ...events.map((e) => e.id)] as any} value={p.event_id} onChange={(v: any) => { setP({ ...p, event_id: v }); setPool(null); }}
          labels={{ '': 'NONE', ...Object.fromEntries(events.map((e) => [e.id, e.title])) } as any} />
      </View>
      <Text style={s.lbl}>STATUS</Text>
      <View style={{ marginBottom: 12 }}><Chips options={['draft', 'live', 'closed'] as const} value={p.status} onChange={(v) => setP({ ...p, status: v })} /></View>
      <Field label="OPENS (IST, OPTIONAL)" value={p.starts_at} onChangeText={(t) => setP({ ...p, starts_at: t })} placeholder="2027-04-20 10:00" hint="Leave empty to open as soon as it is live." />
      <Field label="CLOSES (IST, OPTIONAL)" value={p.ends_at} onChangeText={(t) => setP({ ...p, ends_at: t })} placeholder="2027-04-27 22:00" hint="Voting closes automatically at this time." />
      <Text style={s.lbl}>VOTES PER PERSON</Text>
      <View style={{ marginBottom: 12 }}><Chips options={['daily', 'once'] as const} value={p.vote_limit} onChange={(v) => setP({ ...p, vote_limit: v })} labels={{ daily: 'ONE PER DAY', once: 'ONE IN TOTAL' }} /></View>
      <Toggle label="Show live vote counts" hint="Off = counts stay hidden until voting closes (fairer, less pressure on kids)." value={p.show_counts} onChange={(v) => setP({ ...p, show_counts: v })} />
      <Toggle label="Show final counts after closing" value={p.results_public} onChange={(v) => setP({ ...p, results_public: v })} />

      <Text style={[s.lbl, { marginTop: 16 }]}>CANDIDATES ({p.candidates.length})</Text>
      {p.candidates.map((c: any, i: number) => (
        <View key={c.id || c.application_id || i} style={s.cand}>
          {c.photo_url ? <Image source={{ uri: imgSrc(c.photo_url) }} style={s.av} /> : <View style={[s.av, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: theme.gold }}>{c.name[0]}</Text></View>}
          <Text style={[a.body, { flex: 1 }]}>{c.name}{c.city ? ` · ${c.city}` : ''}</Text>
          <TouchableOpacity onPress={() => setP((x: any) => ({ ...x, candidates: x.candidates.filter((_: any, j: number) => j !== i) }))}>
            <Ionicons name="close-circle" size={20} color={theme.danger} />
          </TouchableOpacity>
        </View>
      ))}
      <View style={[a.row, { marginVertical: 10, flexWrap: 'wrap' }]}>
        <Btn small kind="ghost" icon="people" title="Add from event" onPress={loadPool} />
      </View>
      {pool ? (
        <View style={s.pool}>
          {pool.candidates.length === 0 ? <Text style={a.muted}>No candidates with public consent yet.</Text> : pool.candidates.map((c: any) => (
            <Check key={c.application_id} on={has(c.application_id)} onPress={() => toggle(c)} label={`${c.name} · ${c.city}`} sub={(c.status || '').replace('_', ' ')} />
          ))}
          {pool.hidden_without_consent ? <Text style={[a.muted, { marginTop: 6 }]}>{pool.hidden_without_consent} candidate(s) hidden: they (or their guardian) have not agreed to appear publicly.</Text> : null}
        </View>
      ) : null}
      <Text style={[s.lbl, { marginTop: 10 }]}>OR ADD A GUEST CANDIDATE</Text>
      <Field label="NAME" value={guest.name} onChangeText={(t) => setGuest({ ...guest, name: t })} autoCapitalize="words" />
      <Field label="CITY" value={guest.city} onChangeText={(t) => setGuest({ ...guest, city: t })} autoCapitalize="words" />
      <ImageField label="PHOTO" value={guest.photo_url} onChange={(v) => setGuest({ ...guest, photo_url: v })} aspect={[4, 5]} />
      <Btn small kind="ghost" icon="add" title="Add guest" onPress={() => {
        if (!guest.name.trim()) return;
        setP((x: any) => ({ ...x, candidates: [...x.candidates, { ...guest }] })); setGuest({ name: '', city: '', photo_url: '' });
      }} />
      <View style={{ height: 16 }} />
      <Btn title="Save poll" icon="checkmark" onPress={save} loading={saving} />
    </Sheet>
  );
}

const s = themed(() => ({
  lbl: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
  cand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  av: { width: 34, height: 34, borderRadius: 17, backgroundColor: theme.raisedGold },
  pool: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 10 },
}));
