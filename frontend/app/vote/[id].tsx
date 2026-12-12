import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator, Platform, Alert, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../src/api';
import { useAuth } from '../../src/context/AuthContext';
import { theme, fonts, themed, fg } from '../../src/theme';
import { assetUrl, formatDateTime, timeLeft } from '../../src/utils/media';
import { sharePath } from '../../src/utils/share';
import { tap } from '../../src/utils/haptics';

const say = (t: string, m = '') => (Platform.OS === 'web' ? window.alert(m ? `${t}\n\n${m}` : t) : Alert.alert(t, m));

/** Free fan voting: logged-in users get one vote per poll (or one per day for daily polls). */
export default function Vote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [poll, setPoll] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    try { setPoll((await api.get(`/polls/${id}`)).data); setError(''); } catch (e: any) { setError(e?.response?.data?.detail || 'Could not load voting'); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { load(); }, [id, user?.id]));

  const vote = async (c: any) => {
    if (!user) { router.push('/auth/login'); return; }
    tap();
    setBusy(c.id);
    try {
      const { data } = await api.post(`/polls/${id}/vote`, { candidate_id: c.id });
      setPoll(data);
      say('Thank you for voting! 💛', data.vote_limit === 'daily' ? `Your vote for ${c.name} is counted. You can vote again tomorrow.` : `Your vote for ${c.name} is counted.`);
    } catch (e: any) {
      say('Vote not counted', e?.response?.data?.detail || 'Please try again.');
      load();
    } finally { setBusy(null); }
  };

  const cols = width > 900 ? 4 : width > 600 ? 3 : 2;
  const cardW = (Math.min(width, 1000) - 40 - (cols - 1) * 12) / cols;
  const live = poll?.state === 'live';
  const maxVotes = Math.max(1, ...((poll?.candidates || []).map((c: any) => c.votes || 0)));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={[s.header, s.max]}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/spotlight'))} style={s.back} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={s.hTitle}>People’s Choice</Text>
          <TouchableOpacity onPress={() => poll && sharePath(`/vote/${id}`, poll.title, `Vote for your favourite in ${poll.title} on Alee Club — it's free!`)} style={s.back} accessibilityLabel="Share">
            <Ionicons name="share-social-outline" size={20} color={theme.white} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      {!poll && !error ? <ActivityIndicator color={theme.gold} style={{ marginTop: 60 }} /> : null}
      {error ? <Text style={[s.desc, { textAlign: 'center', marginTop: 60 }]}>{error}</Text> : null}
      {poll ? (
        <ScrollView contentContainerStyle={[{ padding: 20, paddingBottom: 80 }, s.max]}>
          <View style={[s.statePill, live ? { backgroundColor: '#DC2626' } : { backgroundColor: fg(0.12) }]}>
            <Text style={[s.stateTxt, !live && { color: theme.white }]}>{live ? 'VOTING LIVE' : poll.state === 'upcoming' ? 'OPENS SOON' : 'VOTING CLOSED'}</Text>
          </View>
          <Text style={s.title}>{poll.title}</Text>
          {poll.event_title ? <Text style={s.event}>{poll.event_title}</Text> : null}
          {poll.description ? <Text style={s.desc}>{poll.description}</Text> : null}
          <View style={s.metaRow}>
            {live && poll.ends_at ? <Meta icon="time-outline" text={`${timeLeft(poll.ends_at)} · closes ${formatDateTime(poll.ends_at)}`} /> : null}
            {poll.state === 'upcoming' ? <Meta icon="calendar-outline" text={`Opens ${formatDateTime(poll.starts_at)}`} /> : null}
            <Meta icon="heart-outline" text={poll.vote_limit === 'daily' ? '1 free vote every day' : '1 free vote'} />
            {poll.total_votes != null ? <Meta icon="stats-chart-outline" text={`${poll.total_votes} votes`} /> : null}
          </View>
          {poll.my_vote ? (
            <View style={s.voted}>
              <Ionicons name="checkmark-circle" size={18} color={theme.success} />
              <Text style={s.votedTxt}>
                You voted for {(poll.candidates.find((c: any) => c.id === poll.my_vote) || {}).name || 'a contestant'}
                {poll.vote_limit === 'daily' ? ' today. Come back tomorrow to vote again!' : '.'}
              </Text>
            </View>
          ) : null}
          {!user && live ? (
            <TouchableOpacity style={s.loginNote} onPress={() => router.push('/auth/login')}>
              <Ionicons name="log-in-outline" size={18} color={theme.gold} />
              <Text style={s.loginTxt}>Sign in to vote. It’s free — one account, one vote.</Text>
            </TouchableOpacity>
          ) : null}

          <View style={s.grid}>
            {poll.candidates.map((c: any, i: number) => {
              const mine = poll.my_vote === c.id;
              return (
                <View key={c.id} style={[s.card, { width: cardW }, mine && { borderColor: theme.gold }]}>
                  {c.photo_url ? <Image source={{ uri: assetUrl(c.photo_url) }} style={s.photo} resizeMode="cover" /> : (
                    <View style={[s.photo, s.photoEmpty]}><Text style={s.initial}>{(c.name || '?')[0]}</Text></View>
                  )}
                  {poll.state === 'closed' && i < 3 && c.votes != null ? (
                    <View style={s.rank}><Text style={s.rankTxt}>#{i + 1}</Text></View>
                  ) : null}
                  <View style={{ padding: 12 }}>
                    <Text style={s.name} numberOfLines={1}>{c.name}</Text>
                    {c.city ? <Text style={s.city} numberOfLines={1}>{c.city}</Text> : null}
                    {c.votes != null ? (
                      <View style={{ marginTop: 8 }}>
                        <View style={s.bar}><View style={[s.barFill, { width: `${Math.round((c.votes / maxVotes) * 100)}%` }]} /></View>
                        <Text style={s.votes}>{c.votes} vote{c.votes === 1 ? '' : 's'}</Text>
                      </View>
                    ) : null}
                    {live ? (
                      <TouchableOpacity
                        disabled={!!poll.my_vote || !!busy}
                        onPress={() => vote(c)}
                        style={[s.voteBtn, (poll.my_vote && !mine) && { opacity: 0.35 }, mine && { backgroundColor: theme.success, borderColor: theme.success }]}
                        testID={`vote-${c.id}`}
                      >
                        {busy === c.id ? <ActivityIndicator color="#000" size="small" /> : (
                          <>
                            <Ionicons name={mine ? 'checkmark' : 'heart'} size={14} color="#000" />
                            <Text style={s.voteTxt}>{mine ? 'Voted' : 'Vote'}</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
          <Text style={s.fine}>
            Voting is always free. Votes cannot be bought, and each account can vote {poll.vote_limit === 'daily' ? 'once a day' : 'once'}.
            Suspicious or automated votes are removed. The jury decides the main titles; fan votes decide People’s Choice.
          </Text>
        </ScrollView>
      ) : null}
    </View>
  );
}

function Meta({ icon, text }: { icon: any; text: string }) {
  return (
    <View style={s.meta}>
      <Ionicons name={icon} size={13} color={theme.gold} />
      <Text style={s.metaTxt}>{text}</Text>
    </View>
  );
}

const s = themed(() => ({
  max: Platform.OS === 'web' ? { width: '100%', maxWidth: 1000, alignSelf: 'center' } : {},
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: fg(0.06) },
  hTitle: { color: theme.white, fontSize: 16, fontWeight: '700' },
  statePill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  stateTxt: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: theme.white, fontSize: 30, fontFamily: fonts.display, marginTop: 10 },
  event: { color: theme.gold, fontSize: 13, fontWeight: '600', marginTop: 4 },
  desc: { color: theme.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 10 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.border },
  metaTxt: { color: theme.textSecondary, fontSize: 12 },
  voted: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: 'rgba(16,185,129,0.1)', marginTop: 14 },
  votedTxt: { flex: 1, color: theme.white, fontSize: 13, lineHeight: 18 },
  loginNote: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: theme.borderGold, marginTop: 14 },
  loginTxt: { flex: 1, color: theme.gold, fontSize: 13, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 20 },
  card: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  photo: { width: '100%', aspectRatio: 0.85 },
  photoEmpty: { backgroundColor: theme.raisedGold, alignItems: 'center', justifyContent: 'center' },
  initial: { color: theme.gold, fontSize: 48, fontFamily: fonts.display },
  rank: { position: 'absolute', top: 10, left: 10, backgroundColor: '#D4AF37', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  rankTxt: { color: '#000', fontWeight: '800', fontSize: 12 },
  name: { color: theme.white, fontSize: 15, fontWeight: '700' },
  city: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  bar: { height: 6, borderRadius: 3, backgroundColor: fg(0.08), overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: theme.gold },
  votes: { color: theme.textSecondary, fontSize: 11, marginTop: 4, fontWeight: '600' },
  voteBtn: { marginTop: 10, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D4AF37', borderRadius: 999, paddingVertical: 9, borderWidth: 1, borderColor: '#D4AF37' },
  voteTxt: { color: '#000', fontWeight: '800', fontSize: 13 },
  fine: { color: theme.textMuted, fontSize: 11, lineHeight: 16, marginTop: 24, textAlign: 'center' },
}));
