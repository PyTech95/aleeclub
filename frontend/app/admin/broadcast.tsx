import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed } from '../../src/theme';
import { AdminScreen, Card, Field, Chips, Btn, Pill, Empty, notify, confirmAsk, errMsg, adminStyles as a } from '../../src/admin/ui';

const AUDIENCES = ['all', 'participants', 'paid', 'shortlisted', 'selected', 'event'] as const;
const LABELS: Record<string, string> = {
  all: 'EVERYONE', participants: 'ALL PARTICIPANTS', paid: 'PAID APPLICANTS', shortlisted: 'SHORTLISTED', selected: 'SELECTED', event: 'ONE EVENT',
};

export default function Broadcast() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]>('all');
  const [eventId, setEventId] = useState('');
  const [events, setEvents] = useState<any[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [sending, setSending] = useState(false);

  const load = async () => {
    try {
      const [h, e] = await Promise.all([api.get('/admin/broadcasts'), api.get('/events')]);
      setHistory(h.data || []); setEvents(e.data || []);
    } catch {}
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  useEffect(() => {
    if (audience === 'event' && !eventId) { setCount(null); return; }
    api.post('/admin/broadcast/preview', { title: 'x', body: 'x', audience, event_id: eventId || null })
      .then((r) => setCount(r.data.recipients)).catch(() => setCount(null));
  }, [audience, eventId]);

  const send = async () => {
    if (!title.trim() || !body.trim()) { notify('Write a title and a message'); return; }
    if (!(await confirmAsk('Send notification?', `“${title.trim()}” will go to ${count ?? 'the selected'} people. This cannot be undone.`))) return;
    setSending(true);
    try {
      const { data } = await api.post('/admin/broadcast', { title, body, audience, event_id: eventId || null });
      notify('Sent', `Delivered to ${data.sent} people. They will see it in the app's notifications.`);
      setTitle(''); setBody(''); await load();
    } catch (e) { notify('Not sent', errMsg(e)); } finally { setSending(false); }
  };

  return (
    <AdminScreen eyebrow="ENGAGEMENT" title="Broadcast" onRefresh={load}>
      <Card title="New announcement" sub="Shows up in every recipient's in-app notifications.">
        <Text style={styles.lbl}>SEND TO</Text>
        <View style={{ marginBottom: 12 }}><Chips options={AUDIENCES} value={audience} onChange={setAudience} labels={LABELS} /></View>
        {audience === 'event' ? (
          <View style={{ marginBottom: 12 }}>
            <Chips options={events.map((e) => e.id)} value={eventId} onChange={setEventId} labels={Object.fromEntries(events.map((e) => [e.id, e.title]))} />
          </View>
        ) : null}
        <Text style={[a.muted, { marginBottom: 14 }]}>{count === null ? ' ' : `${count} recipient${count === 1 ? '' : 's'}`}</Text>
        <Field label="TITLE" value={title} onChangeText={setTitle} maxLength={120} autoCapitalize="sentences" placeholder="Delhi audition venue changed" />
        <Field label="MESSAGE" value={body} onChangeText={setBody} maxLength={2000} multiline autoCapitalize="sentences" placeholder="Write the details here" />
        <Btn title="Send notification" icon="send" onPress={send} loading={sending} disabled={!count} />
      </Card>

      <Text style={a.sec}>Sent earlier</Text>
      {history.length === 0 ? <Empty icon="megaphone-outline" text="No announcements sent yet." /> : history.map((h) => (
        <Card key={h.id}>
          <View style={[a.row, { justifyContent: 'space-between' }]}>
            <Text style={[a.strong, { flex: 1 }]} numberOfLines={1}>{h.title}</Text>
            <Pill text={`${h.sent} sent`} color={theme.success} />
          </View>
          <Text style={[a.body, { marginTop: 6 }]} numberOfLines={3}>{h.body}</Text>
          <Text style={[a.muted, { marginTop: 8 }]}>{LABELS[h.audience] || h.audience} · {h.sent_by} · {new Date(h.created_at).toLocaleString()}</Text>
        </Card>
      ))}
    </AdminScreen>
  );
}

const styles = themed(() => ({
  lbl: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
}));
