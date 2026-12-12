import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator, Platform, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../../src/api';
import { theme, fonts, themed, gradients } from '../../src/theme';
import { assetUrl } from '../../src/utils/media';
import { openUrl, sharePath } from '../../src/utils/share';
import GoldButton from '../../src/components/GoldButton';

/** A star's story: from audition to the spotlight. */
export default function Story() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [st, setSt] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get(`/stories/${id}`).then((x) => setSt(x.data)).catch((e) => setError(e?.response?.data?.detail || 'Story not found'));
  }, [id]);

  const heroH = Math.min(520, Math.max(340, height * 0.55));
  const img = st ? assetUrl(st.cover_url || st.photo_url) : '';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {!st && !error ? <ActivityIndicator color={theme.gold} style={{ marginTop: 120 }} /> : null}
      {error ? <Text style={[s.body, { textAlign: 'center', marginTop: 120 }]}>{error}</Text> : null}
      {st ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 80 }}>
          <View style={[s.hero, { height: heroH }]}>
            {img ? <Image source={{ uri: img }} style={s.heroImg} resizeMode="cover" /> : <View style={[s.heroImg, { backgroundColor: '#1A1406' }]} />}
            <LinearGradient colors={gradients.fade as any} style={s.heroImg} />
            <View style={[s.heroTxt, s.max]}>
              {st.achievement ? <Text style={s.badge}>{st.achievement.toUpperCase()}</Text> : null}
              <Text style={s.name}>{st.name}</Text>
              {st.headline && st.headline !== st.achievement ? <Text style={s.headline}>{st.headline}</Text> : null}
            </View>
          </View>
          <View style={[{ padding: 20 }, s.max]}>
            {st.body ? st.body.split(/\n{2,}/).map((p: string, i: number) => <Text key={i} style={s.body}>{p.trim()}</Text>) : (
              <Text style={s.body}>{st.name} is part of the Alee Club Wall of Fame{st.achievement ? ` as ${st.achievement}` : ''}. Every star started with an audition — yours could be next.</Text>
            )}
            <View style={{ gap: 10, marginTop: 10 }}>
              {st.video_url ? <GoldButton title="Watch the video" onPress={() => openUrl(st.video_url)} variant="secondary" /> : null}
              {st.instagram_url ? <GoldButton title="Follow on Instagram" onPress={() => openUrl(st.instagram_url)} variant="ghost" /> : null}
              <GoldButton title="Start your own journey" onPress={() => router.push('/(tabs)/events')} testID="story-apply" />
            </View>
          </View>
        </ScrollView>
      ) : null}
      <View style={[s.topBar, { top: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/spotlight'))} style={s.round} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color="#fff" />
        </TouchableOpacity>
        {st ? (
          <TouchableOpacity onPress={() => sharePath(`/stories/${id}`, st.name, `⭐ ${st.name}${st.achievement ? ` — ${st.achievement}` : ''}. Read the story on Alee Club:`)} style={s.round} accessibilityLabel="Share">
            <Ionicons name="share-social-outline" size={20} color="#fff" />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const s = themed(() => ({
  max: Platform.OS === 'web' ? { width: '100%', maxWidth: 760, alignSelf: 'center' } : {},
  hero: { width: '100%', justifyContent: 'flex-end', backgroundColor: '#111' },
  heroImg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  heroTxt: { padding: 22 },
  badge: { color: theme.goldOnImage, fontSize: 11, letterSpacing: 2, fontWeight: '800' },
  name: { color: theme.onImage, fontSize: 38, fontFamily: fonts.display, marginTop: 6 },
  headline: { color: 'rgba(255,255,255,0.85)', fontSize: 16, marginTop: 6, lineHeight: 22 },
  body: { color: theme.textSecondary, fontSize: 15, lineHeight: 24, marginBottom: 14 },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
}));
