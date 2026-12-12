import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, RefreshControl, useWindowDimensions, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { api } from '../../src/api';
import { theme, fonts, themed, gradients } from '../../src/theme';
import SectionHeader from '../../src/components/SectionHeader';
import Skeleton from '../../src/components/Skeleton';
import NotificationBell from '../../src/components/NotificationBell';
import { assetUrl, formatDateTime } from '../../src/utils/media';
import PollCard from '../../src/components/PollCard';
import { tap } from '../../src/utils/haptics';

/** Spotlight: live fan voting, results and star stories. */
export default function Spotlight() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [polls, setPolls] = useState<any[] | null>(null);
  const [results, setResults] = useState<any[]>([]);
  const [stories, setStories] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    const [p, r, s] = await Promise.all([
      api.get('/polls').then((x) => x.data).catch(() => []),
      api.get('/results').then((x) => x.data).catch(() => []),
      api.get('/stories').then((x) => x.data).catch(() => []),
    ]);
    setPolls(p || []); setResults(r || []); setStories(s || []);
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const contentW = Math.min(width, 900);
  const cols = contentW > 700 ? 3 : 2;
  const storyW = (contentW - 40 - (cols - 1) * 12) / cols;
  const livePolls = (polls || []).filter((p) => p.state === 'live' || p.state === 'upcoming');
  const closedPolls = (polls || []).filter((p) => p.state === 'closed');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={[s.header, s.max]}>
          <View style={{ flex: 1 }}>
            <Text style={s.eyebrow}>ALEE CLUB</Text>
            <Text style={s.h1}>Spotlight</Text>
          </View>
          <NotificationBell />
        </View>
      </SafeAreaView>
      <ScrollView
        contentContainerStyle={[{ paddingBottom: 120 }, s.max]}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={theme.gold} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {/* Voting */}
        <View style={s.section}>
          <SectionHeader eyebrow="PEOPLE'S CHOICE" title="Vote for your star" />
          {polls === null ? <Skeleton style={{ height: 150, borderRadius: 20 }} /> : null}
          {polls !== null && livePolls.length === 0 ? (
            <View style={s.emptyCard}>
              <Ionicons name="heart-outline" size={26} color={theme.gold} />
              <Text style={s.emptyTxt}>No voting is open right now. When a People’s Choice round opens, you can vote here for free — one vote a day.</Text>
            </View>
          ) : null}
          {livePolls.map((p) => <PollCard key={p.id} poll={p} onPress={() => { tap(); router.push(`/vote/${p.id}`); }} />)}
        </View>

        {/* Results */}
        <View style={s.section}>
          <SectionHeader eyebrow="ANNOUNCED" title="Results" />
          {results.length === 0 && closedPolls.length === 0 ? (
            <View style={s.emptyCard}>
              <Ionicons name="medal-outline" size={26} color={theme.gold} />
              <Text style={s.emptyTxt}>Results of every audition and finale will be announced here.</Text>
            </View>
          ) : null}
          {results.map((r) => (
            <TouchableOpacity key={r.id} style={s.resultCard} activeOpacity={0.9} onPress={() => { tap(); router.push(`/results/${r.id}`); }} testID={`result-${r.id}`}>
              <View style={s.resultIcon}><Ionicons name="trophy" size={20} color="#000" /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.resultTitle} numberOfLines={2}>{r.title}</Text>
                <Text style={s.resultSub} numberOfLines={1}>
                  {(r.winners || []).slice(0, 2).map((w: any) => `${w.title}: ${w.name}`).join(' · ') || 'See the winners'}
                </Text>
                <Text style={s.resultDate}>{formatDateTime(r.published_at)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          ))}
          {closedPolls.map((p) => (
            <TouchableOpacity key={p.id} style={s.resultCard} activeOpacity={0.9} onPress={() => router.push(`/vote/${p.id}`)}>
              <View style={[s.resultIcon, { backgroundColor: theme.raisedGold, borderWidth: 1, borderColor: theme.borderGold }]}><Ionicons name="heart" size={18} color={theme.gold} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.resultTitle} numberOfLines={2}>{p.title}</Text>
                <Text style={s.resultSub}>Voting closed · see the final count</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Stories */}
        <View style={s.section}>
          <SectionHeader eyebrow="WALL OF FAME" title="Star stories" />
          <View style={s.grid}>
            {stories.map((st) => (
              <TouchableOpacity key={st.id} style={[s.story, { width: storyW }]} activeOpacity={0.9} onPress={() => { tap(); router.push(`/stories/${st.id}`); }} testID={`story-${st.id}`}>
                {st.photo_url ? <Image source={{ uri: assetUrl(st.photo_url) }} style={s.storyImg} resizeMode="cover" /> : <View style={[s.storyImg, { backgroundColor: theme.raisedGold }]} />}
                <LinearGradient colors={gradients.fade as any} style={s.storyFade} />
                <View style={s.storyTxt}>
                  {st.achievement ? <Text style={s.storyBadge} numberOfLines={1}>{st.achievement.toUpperCase()}</Text> : null}
                  <Text style={s.storyName} numberOfLines={1}>{st.name}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = themed(() => ({
  max: Platform.OS === 'web' ? { width: '100%', maxWidth: 900, alignSelf: 'center' } : {},
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 6 },
  eyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  h1: { color: theme.white, fontSize: 30, fontFamily: fonts.display },
  section: { paddingHorizontal: 20, marginTop: 22 },
  emptyCard: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: 18, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  emptyTxt: { flex: 1, color: theme.textSecondary, fontSize: 13, lineHeight: 19 },
  resultCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, marginBottom: 10 },
  resultIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: theme.gold, alignItems: 'center', justifyContent: 'center' },
  resultTitle: { color: theme.white, fontSize: 15, fontWeight: '700' },
  resultSub: { color: theme.textSecondary, fontSize: 12, marginTop: 3 },
  resultDate: { color: theme.textMuted, fontSize: 11, marginTop: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  story: { height: 220, borderRadius: 18, overflow: 'hidden', backgroundColor: '#1A1406' },
  storyImg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  storyFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  storyTxt: { position: 'absolute', left: 12, right: 12, bottom: 12 },
  storyBadge: { color: theme.goldOnImage, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  storyName: { color: theme.onImage, fontSize: 17, fontFamily: fonts.display, marginTop: 3 },
}));
