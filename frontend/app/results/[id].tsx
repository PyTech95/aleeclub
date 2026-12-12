import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../src/api';
import { theme, fonts, themed, fg } from '../../src/theme';
import { assetUrl, formatDateTime } from '../../src/utils/media';
import { sharePath } from '../../src/utils/share';

const MEDAL: Record<number, string> = { 0: '#D4AF37', 1: '#C0C0C0', 2: '#CD7F32' };

/** A published result: the winners with their titles, photo and city. */
export default function Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [r, setR] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get(`/results/${id}`).then((x) => setR(x.data)).catch((e) => setError(e?.response?.data?.detail || 'Result not found'));
  }, [id]);

  const winners: any[] = r?.winners || [];
  const top = winners.slice(0, 3);
  const rest = winners.slice(3);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={[s.header, s.max]}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/spotlight'))} style={s.back} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={s.hTitle}>Results</Text>
          <TouchableOpacity onPress={() => r && sharePath(`/results/${id}`, r.title, `🏆 ${r.title} — results are out!`)} style={s.back} accessibilityLabel="Share">
            <Ionicons name="share-social-outline" size={20} color={theme.white} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      {!r && !error ? <ActivityIndicator color={theme.gold} style={{ marginTop: 60 }} /> : null}
      {error ? <Text style={[s.summary, { textAlign: 'center', marginTop: 60 }]}>{error}</Text> : null}
      {r ? (
        <ScrollView contentContainerStyle={[{ paddingBottom: 80 }, s.max]}>
          <View style={s.hero}>
            {r.cover_url ? <Image source={{ uri: assetUrl(r.cover_url) }} style={s.heroImg} resizeMode="cover" /> : null}
            <LinearGradient colors={['rgba(20,14,2,0.55)', 'rgba(10,7,1,0.96)']} style={s.heroImg} />
            <Ionicons name="trophy" size={34} color="#D4AF37" />
            <Text style={s.heroEyebrow}>RESULTS ANNOUNCED</Text>
            <Text style={s.heroTitle}>{r.title}</Text>
            <Text style={s.heroDate}>{formatDateTime(r.published_at)}</Text>
          </View>

          <View style={s.podium}>
            {top.map((w, i) => (
              <View key={i} style={[s.winner, i === 0 && s.winnerFirst]}>
                <View style={[s.ring, { borderColor: MEDAL[i] }]}>
                  {w.photo_url ? <Image source={{ uri: assetUrl(w.photo_url) }} style={s.photo} /> : (
                    <View style={[s.photo, s.photoEmpty]}><Text style={s.initial}>{(w.name || '?')[0]}</Text></View>
                  )}
                </View>
                <View style={[s.badge, { backgroundColor: MEDAL[i] }]}><Text style={s.badgeTxt} numberOfLines={1}>{w.title}</Text></View>
                <Text style={s.wName} numberOfLines={2}>{w.name}</Text>
                {w.city ? <Text style={s.wCity}>{w.city}</Text> : null}
                {w.note ? <Text style={s.wNote}>{w.note}</Text> : null}
              </View>
            ))}
          </View>

          {rest.length ? (
            <View style={{ paddingHorizontal: 20, marginTop: 10 }}>
              <Text style={s.sec}>Special titles</Text>
              {rest.map((w, i) => (
                <View key={i} style={s.row}>
                  {w.photo_url ? <Image source={{ uri: assetUrl(w.photo_url) }} style={s.rowPhoto} /> : (
                    <View style={[s.rowPhoto, s.photoEmpty]}><Text style={[s.initial, { fontSize: 18 }]}>{(w.name || '?')[0]}</Text></View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={s.rowTitle}>{w.title}</Text>
                    <Text style={s.rowName}>{w.name}{w.city ? ` · ${w.city}` : ''}</Text>
                  </View>
                  <Ionicons name="ribbon" size={18} color={theme.gold} />
                </View>
              ))}
            </View>
          ) : null}

          {r.summary ? <Text style={[s.summary, { paddingHorizontal: 20, marginTop: 18 }]}>{r.summary}</Text> : null}
          <Text style={s.fine}>Congratulations to every participant. Titles are decided by the Alee Club jury{winners.some((w) => /people/i.test(w.title)) ? '; People\'s Choice is decided by free fan votes' : ''}.</Text>
        </ScrollView>
      ) : null}
    </View>
  );
}

const s = themed(() => ({
  max: Platform.OS === 'web' ? { width: '100%', maxWidth: 900, alignSelf: 'center' } : {},
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: fg(0.06) },
  hTitle: { color: theme.white, fontSize: 16, fontWeight: '700' },
  hero: { margin: 20, borderRadius: 24, overflow: 'hidden', padding: 26, alignItems: 'center', minHeight: 200, justifyContent: 'center', backgroundColor: '#140E02' },
  heroImg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  heroEyebrow: { color: '#D4AF37', fontSize: 10, letterSpacing: 3, fontWeight: '800', marginTop: 10 },
  heroTitle: { color: '#fff', fontSize: 28, fontFamily: fonts.display, textAlign: 'center', marginTop: 6 },
  heroDate: { color: 'rgba(255,255,255,0.65)', fontSize: 12, marginTop: 6 },
  podium: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, paddingHorizontal: 16 },
  winner: { width: 150, alignItems: 'center', paddingVertical: 14 },
  winnerFirst: { width: 180 },
  ring: { borderWidth: 3, borderRadius: 999, padding: 3 },
  photo: { width: 110, height: 110, borderRadius: 55, backgroundColor: theme.raisedGold },
  photoEmpty: { backgroundColor: theme.raisedGold, alignItems: 'center', justifyContent: 'center' },
  initial: { color: theme.gold, fontSize: 40, fontFamily: fonts.display },
  badge: { marginTop: -12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, maxWidth: 170 },
  badgeTxt: { color: '#000', fontSize: 11, fontWeight: '800' },
  wName: { color: theme.white, fontSize: 17, fontFamily: fonts.display, marginTop: 8, textAlign: 'center' },
  wCity: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  wNote: { color: theme.textSecondary, fontSize: 12, marginTop: 4, textAlign: 'center' },
  sec: { color: theme.white, fontSize: 18, fontFamily: fonts.display, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, marginBottom: 8 },
  rowPhoto: { width: 46, height: 46, borderRadius: 23 },
  rowTitle: { color: theme.gold, fontSize: 12, fontWeight: '800' },
  rowName: { color: theme.white, fontSize: 15, fontWeight: '600', marginTop: 2 },
  summary: { color: theme.textSecondary, fontSize: 14, lineHeight: 21 },
  fine: { color: theme.textMuted, fontSize: 11, textAlign: 'center', marginTop: 24, paddingHorizontal: 30, lineHeight: 16 },
}));
