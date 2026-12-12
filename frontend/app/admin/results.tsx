import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { theme, themed } from '../../src/theme';
import {
  AdminScreen, Card, Field, Chips, Btn, Pill, Empty, Sheet, ImageField,
  notify, confirmAsk, errMsg, toIstInput, fromIstInput, fmtIst, imgSrc, useEvents, adminStyles as a,
} from '../../src/admin/ui';

const TITLES = ['Winner', '1st Runner-up', '2nd Runner-up', "People's Choice", 'Best Talent', 'Best Personality', 'Best Smile', 'Best Walk'];
const COLOR: Record<string, string> = { draft: '#3B82F6', scheduled: '#F59E0B', published: '#10B981', publishing: '#F59E0B' };
const blank = { title: '', event_id: '', summary: '', cover_url: '', winners: [] as any[], mode: 'draft', publish_at: '', notify: 'participants' };

/** Announce results: winners with titles, now or at a scheduled time. */
export default function Results() {
  const [items, setItems] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<any>(null);
  const load = async () => { try { setItems((await api.get('/admin/results')).data); } catch (e) { notify('Could not load', errMsg(e)); setItems([]); } };
  useFocusEffect(useCallback(() => { load(); }, []));

  return (
    <AdminScreen eyebrow="FANS" title="Results" onRefresh={load} right={<Btn small icon="add" title="New result" onPress={() => setEdit({ ...blank })} />}>
      {items === null ? null : items.length === 0 ? <Empty icon="medal-outline" text="No results yet. Create one, add the winners and publish now or schedule it." /> : items.map((r) => (
        <Card key={r.id}>
          <View style={[a.row, { justifyContent: 'space-between' }]}>
            <Text style={[a.strong, { flex: 1 }]}>{r.title}</Text>
            <Pill text={r.status} color={COLOR[r.status] || theme.gold} />
          </View>
          <Text style={[a.muted, { marginTop: 4 }]}>
            {r.event_title ? `${r.event_title} · ` : ''}{r.status === 'published' ? `Published ${fmtIst(r.published_at)}` : r.status === 'scheduled' ? `Publishes ${fmtIst(r.publish_at)}` : 'Draft — only admins can see it'}
          </Text>
          <View style={{ marginTop: 8 }}>
            {(r.winners || []).map((w: any, i: number) => <Text key={i} style={a.body}>🏆 {w.title}: <Text style={{ color: theme.white }}>{w.name}</Text>{w.city ? ` · ${w.city}` : ''}</Text>)}
          </View>
          <View style={[a.row, { marginTop: 12 }]}>
            <Btn small kind="ghost" icon="create-outline" title="Edit" onPress={() => setEdit({ ...blank, ...r, event_id: r.event_id || '', mode: r.status === 'publishing' ? 'scheduled' : r.status, publish_at: toIstInput(r.publish_at) })} />
            <Btn small kind="danger" icon="trash-outline" title="Delete" onPress={async () => { if (await confirmAsk('Delete result?', r.title)) { await api.delete(`/admin/results/${r.id}`); load(); } }} />
          </View>
        </Card>
      ))}
      <ResultSheet value={edit} onClose={() => setEdit(null)} onSaved={load} />
    </AdminScreen>
  );
}

function ResultSheet({ value, onClose, onSaved }: any) {
  const events = useEvents();
  const [r, setR] = useState<any>(blank);
  const [w, setW] = useState({ title: 'Winner', name: '', city: '', photo_url: '', application_id: null as string | null });
  const [pool, setPool] = useState<any[] | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) { setR({ ...blank, ...value }); setPool(null); } }, [value]);
  const published = value?.status === 'published';

  const addWinner = () => {
    if (!w.title.trim() || !w.name.trim()) { notify('Add the title and name'); return; }
    setR((x: any) => ({ ...x, winners: [...x.winners, { ...w }] }));
    setW({ title: '', name: '', city: '', photo_url: '', application_id: null });
  };
  const loadPool = async () => {
    if (!r.event_id) { notify('Choose the event first'); return; }
    try { setPool((await api.get(`/admin/events/${r.event_id}/public-candidates`)).data.candidates); } catch (e) { notify('Could not load', errMsg(e)); }
  };
  const save = async () => {
    if (!r.title.trim()) { notify('Give the result a title'); return; }
    if (r.mode !== 'draft' && !r.winners.length) { notify('Add at least one winner'); return; }
    if (r.mode === 'published' && !published && !(await confirmAsk('Publish now?', 'Everyone will see it and participants get a notification. This cannot be undone.'))) return;
    setSaving(true);
    const body = {
      title: r.title, event_id: r.event_id || null, summary: r.summary || '', cover_url: r.cover_url || '', notify: r.notify,
      status: r.mode, publish_at: fromIstInput(r.publish_at || ''),
      winners: r.winners.map((x: any) => ({ title: x.title, name: x.name, city: x.city || '', photo_url: x.photo_url || '', application_id: x.application_id || null, note: x.note || '' })),
    };
    try {
      if (r.id) await api.put(`/admin/results/${r.id}`, body); else await api.post('/admin/results', body);
      onSaved(); onClose();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  return (
    <Sheet visible={!!value} onClose={onClose} title={r.id ? 'Edit result' : 'New result'}>
      <Field label="TITLE" value={r.title} onChangeText={(t) => setR({ ...r, title: t })} autoCapitalize="sentences" placeholder="Miss Teen India 2027 — Grand Finale" />
      <Text style={s.lbl}>EVENT</Text>
      <View style={{ marginBottom: 12 }}>
        <Chips options={['', ...events.map((e) => e.id)] as any} value={r.event_id} onChange={(v: any) => { setR({ ...r, event_id: v }); setPool(null); }}
          labels={{ '': 'NONE', ...Object.fromEntries(events.map((e) => [e.id, e.title])) } as any} />
      </View>
      <Field label="SUMMARY (OPTIONAL)" value={r.summary} onChangeText={(t) => setR({ ...r, summary: t })} multiline autoCapitalize="sentences" />
      <ImageField label="COVER PHOTO (OPTIONAL)" value={r.cover_url} onChange={(v) => setR({ ...r, cover_url: v })} aspect={[16, 9]} />

      <Text style={[s.lbl, { marginTop: 8 }]}>WINNERS ({r.winners.length})</Text>
      {r.winners.map((x: any, i: number) => (
        <View key={i} style={s.row}>
          {x.photo_url ? <Image source={{ uri: imgSrc(x.photo_url) }} style={s.av} /> : <View style={s.av} />}
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.gold, fontSize: 11, fontWeight: '800' }}>{x.title}</Text>
            <Text style={a.body}>{x.name}{x.city ? ` · ${x.city}` : ''}</Text>
          </View>
          <TouchableOpacity onPress={() => setR((y: any) => ({ ...y, winners: y.winners.filter((_: any, j: number) => j !== i) }))}>
            <Ionicons name="close-circle" size={20} color={theme.danger} />
          </TouchableOpacity>
        </View>
      ))}
      <View style={s.box}>
        <Text style={s.lbl}>ADD A WINNER</Text>
        <View style={{ marginBottom: 10 }}><Chips options={TITLES as any} value={w.title as any} onChange={(v: any) => setW({ ...w, title: v })} labels={Object.fromEntries(TITLES.map((t) => [t, t.toUpperCase()])) as any} /></View>
        <Field label="TITLE" value={w.title} onChangeText={(t) => setW({ ...w, title: t })} autoCapitalize="words" />
        <Btn small kind="ghost" icon="people" title="Pick from candidates" onPress={loadPool} />
        {pool ? (
          <View style={{ marginTop: 8 }}>
            {pool.length === 0 ? <Text style={a.muted}>No candidates with public consent yet.</Text> : pool.map((c: any) => (
              <TouchableOpacity key={c.application_id} style={[s.row, w.application_id === c.application_id && { backgroundColor: 'rgba(212,175,55,0.1)' }]}
                onPress={() => setW({ ...w, name: c.name, city: c.city, photo_url: c.photo_url, application_id: c.application_id })}>
                {c.photo_url ? <Image source={{ uri: imgSrc(c.photo_url) }} style={s.av} /> : <View style={s.av} />}
                <Text style={[a.body, { flex: 1 }]}>{c.name} · {c.city}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        <View style={{ height: 10 }} />
        <Field label="NAME" value={w.name} onChangeText={(t) => setW({ ...w, name: t, application_id: null })} autoCapitalize="words" />
        <Field label="CITY" value={w.city} onChangeText={(t) => setW({ ...w, city: t })} autoCapitalize="words" />
        <ImageField label="PHOTO" value={w.photo_url} onChange={(v) => setW({ ...w, photo_url: v })} aspect={[1, 1]} round />
        <Btn small icon="add" title="Add winner" onPress={addWinner} />
      </View>

      <Text style={[s.lbl, { marginTop: 14 }]}>WHEN</Text>
      {published ? <Text style={[a.muted, { marginBottom: 10 }]}>Already published. Edits show immediately; no new notification is sent.</Text> : (
        <View style={{ marginBottom: 12 }}>
          <Chips options={['draft', 'scheduled', 'published'] as const} value={r.mode} onChange={(v) => setR({ ...r, mode: v })}
            labels={{ draft: 'SAVE AS DRAFT', scheduled: 'SCHEDULE', published: 'PUBLISH NOW' }} />
        </View>
      )}
      {r.mode === 'scheduled' && !published ? (
        <Field label="PUBLISH AT (IST)" value={r.publish_at} onChangeText={(t) => setR({ ...r, publish_at: t })} placeholder="2027-05-01 19:00" hint="Published automatically at this time, with notifications." />
      ) : null}
      <Text style={s.lbl}>NOTIFY</Text>
      <View style={{ marginBottom: 14 }}>
        <Chips options={['participants', 'everyone', 'none'] as const} value={r.notify} onChange={(v) => setR({ ...r, notify: v })}
          labels={{ participants: "EVENT'S PARTICIPANTS", everyone: 'ALL USERS', none: 'NOBODY' }} />
      </View>
      <Btn title={published ? 'Save changes' : r.mode === 'published' ? 'Publish now' : r.mode === 'scheduled' ? 'Schedule' : 'Save draft'} icon="checkmark" onPress={save} loading={saving} />
    </Sheet>
  );
}

const s = themed(() => ({
  lbl: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 10 },
  av: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.raisedGold },
  box: { padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.border, marginTop: 8 },
}));
