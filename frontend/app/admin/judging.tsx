import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme } from '../../src/theme';
import { exportToCsv } from '../../src/utils/csv';
import { AdminScreen, Card, Field, Chips, Btn, Pill, KpiRow, Kpi, Sheet, Empty, IconBtn, notify, errMsg, today, adminStyles as a } from '../../src/admin/ui';

export default function Judging() {
  const [items, setItems] = useState<any[]>([]);
  const [judges, setJudges] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [eventId, setEventId] = useState('');
  const [scoring, setScoring] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [j, e] = await Promise.all([api.get('/admin/judging', { params: eventId ? { event_id: eventId } : {} }), events.length ? null : api.get('/events')]);
      setItems(j.data.items || []); setJudges(j.data.judges || []);
      if (e) setEvents(e.data || []);
    } catch (err) { notify('Could not load', errMsg(err)); }
  };
  useFocusEffect(useCallback(() => { load(); }, [eventId]));

  const submit = async () => {
    const score = parseInt(scoring.score, 10);
    if (isNaN(score) || score < 0 || score > 100) { notify('Score must be 0 to 100'); return; }
    setSaving(true);
    try {
      await api.post('/judge/score', { application_id: scoring.item.id, score, notes: scoring.notes });
      setScoring(null); await load();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  const scored = items.filter((i) => i.score_count > 0);
  const onExport = () => exportToCsv(`alee_scores_${today()}.csv`, items.map((i, idx) => ({
    Rank: i.avg_score !== null ? idx + 1 : '', Name: i.full_name, City: i.city, Event: i.event_title, Status: i.status,
    AverageScore: i.avg_score ?? '', Judges: i.score_count, Scores: (i.judge_scores || []).map((s: any) => `${s.judge_name}: ${s.score}`).join(' | '),
  })));

  return (
    <AdminScreen eyebrow="EVALUATION" title="Judging & Scores" onRefresh={load} right={<IconBtn icon="download-outline" label="CSV" onPress={onExport} />}>
      <KpiRow>
        <Kpi label="Candidates" value={items.length} icon="people" />
        <Kpi label="Scored" value={scored.length} tone="good" icon="checkmark-done" />
        <Kpi label="Judges" value={judges.length} icon="ribbon" hint={judges.length ? undefined : 'Make a user “judge” in Users'} />
      </KpiRow>
      <View style={[a.pad, { marginBottom: 12 }]}>
        <Chips options={['', ...events.map((e) => e.id)]} value={eventId} onChange={setEventId}
          labels={{ '': 'ALL EVENTS', ...Object.fromEntries(events.map((e) => [e.id, e.title])) }} />
      </View>
      <Text style={[a.muted, a.pad, { marginBottom: 10 }]}>Ranked by average score. Candidates appear here once their application is under review, shortlisted or selected.</Text>
      {items.length === 0 ? <Empty icon="trophy-outline" text="No candidates in review yet." /> : items.map((it, idx) => (
        <TouchableOpacity key={it.id} style={styles.row} onPress={() => setScoring({ item: it, score: '', notes: '' })}>
          <Text style={styles.rank}>{it.avg_score !== null ? `#${idx + 1}` : '–'}</Text>
          {it.photo ? <Image source={{ uri: it.photo }} style={styles.photo} /> : <View style={[styles.photo, styles.ph]}><Ionicons name="person" size={18} color={theme.textMuted} /></View>}
          <View style={{ flex: 1 }}>
            <Text style={a.strong} numberOfLines={1}>{it.full_name}</Text>
            <Text style={a.muted} numberOfLines={1}>{it.event_title} · {it.city}</Text>
            <View style={[a.row, { marginTop: 6 }]}>
              <Pill text={it.status.replace('_', ' ')} />
              <Text style={a.muted}>{it.score_count} judge{it.score_count === 1 ? '' : 's'}</Text>
            </View>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.score}>{it.avg_score ?? '—'}</Text>
            <Text style={a.muted}>/100</Text>
          </View>
        </TouchableOpacity>
      ))}

      <Sheet visible={!!scoring} onClose={() => setScoring(null)} title={scoring?.item?.full_name || ''}>
        {scoring ? (
          <>
            <Text style={[a.muted, { marginBottom: 12 }]}>{scoring.item.event_title}</Text>
            {(scoring.item.judge_scores || []).length ? (
              <Card style={{ marginHorizontal: 0 }} title="Scores so far">
                {scoring.item.judge_scores.map((s: any) => (
                  <View key={s.judge_id + s.at} style={styles.scoreRow}>
                    <Text style={[a.body, { flex: 1 }]}>{s.judge_name}{s.notes ? ` — ${s.notes}` : ''}</Text>
                    <Text style={a.strong}>{s.score}</Text>
                  </View>
                ))}
              </Card>
            ) : null}
            <Field label="YOUR SCORE (0–100)" value={scoring.score} onChangeText={(v) => setScoring({ ...scoring, score: v.replace(/\D/g, '').slice(0, 3) })} keyboardType="number-pad" />
            <Field label="NOTES" value={scoring.notes} onChangeText={(v) => setScoring({ ...scoring, notes: v })} multiline autoCapitalize="sentences" />
            <Btn title="Save score" icon="checkmark" onPress={submit} loading={saving} />
          </>
        ) : null}
      </Sheet>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginBottom: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  rank: { color: theme.gold, fontWeight: '800', width: 30, fontSize: 14 },
  photo: { width: 44, height: 44, borderRadius: 22 },
  ph: { backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  score: { color: theme.gold, fontSize: 22, fontWeight: '800' },
  scoreRow: { flexDirection: 'row', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border },
});
