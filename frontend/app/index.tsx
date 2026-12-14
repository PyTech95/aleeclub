import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, Image, ScrollView, TouchableOpacity, useWindowDimensions, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../src/context/AuthContext';
import GoldButton from '../src/components/GoldButton';
import { theme, fonts, themed } from '../src/theme';
import { logoB64 } from '../src/logoImage';
import { tap } from '../src/utils/haptics';

const SLIDES = [
  {
    key: 'stage',
    eyebrow: 'TALENT · FASHION · FAME',
    title: 'Your journey to',
    gold: 'stardom',
    tail: 'begins here',
    text: "Audition for Alee Club Miss & Mr Teen India, Kids and Mrs India, one of India's oldest teen pageants.",
  },
  {
    key: 'apply',
    icon: 'sparkles',
    eyebrow: 'APPLY IN MINUTES',
    title: 'Find an audition',
    gold: 'near you',
    tail: '',
    text: 'Browse auditions across India, apply with your photos and pay the entry fee securely in the app.',
  },
  {
    key: 'track',
    icon: 'trophy',
    eyebrow: 'TRACK EVERY STEP',
    title: 'Follow your',
    gold: 'journey',
    tail: 'live',
    text: 'Get notified when you are shortlisted, see every update, and download your certificate.',
  },
];

export default function Welcome() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const scroller = useRef<ScrollView>(null);

  // Send a signed-in person on to the app, but ONLY while this welcome screen is the one on top.
  // After login this screen stays underneath the tabs; if it reacted to every change of `user`
  // (e.g. the Profile tab refreshing the profile), it would replace the tabs and throw the
  // person back to Home. Depend on the id/role only, not the whole user object.
  useFocusEffect(useCallback(() => {
    if (!loading && user?.id) {
      if (user.role === 'admin') router.replace('/admin');
      else router.replace('/(tabs)/home');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role, loading]));

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Image source={{ uri: logoB64 }} style={{ width: 160, height: 80 }} resizeMode="contain" />
      </View>
    );
  }

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(i);
  };

  const next = () => {
    tap();
    if (index < SLIDES.length - 1) {
      scroller.current?.scrollTo({ x: (index + 1) * width, animated: true });
      setIndex(index + 1);
    } else {
      router.push('/auth/login');
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      {/* Background: stage photo on the first slide, soft gold glow on the others */}
      <Image source={require('../assets/hero.jpg')} style={[StyleSheet.absoluteFill, { opacity: index === 0 ? 0.55 : 0.12 }]} resizeMode="cover" blurRadius={index === 0 ? 0 : 6} />
      <LinearGradient colors={['rgba(5,5,5,0.35)', 'rgba(5,5,5,0.75)', '#050505']} locations={[0, 0.45, 0.75]} style={StyleSheet.absoluteFill} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Image source={{ uri: logoB64 }} style={styles.logo} resizeMode="contain" />
          <TouchableOpacity onPress={() => router.push('/auth/login')} hitSlop={10} testID="skip-intro">
            <Text style={styles.skip}>Sign in</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          style={{ flex: 1 }}
        >
          {SLIDES.map((s) => (
            <View key={s.key} style={[styles.slide, { width }]}>
              {s.icon ? (
                <View style={styles.iconWrap}>
                  <LinearGradient colors={['rgba(212,175,55,0.35)', 'rgba(212,175,55,0.05)']} style={StyleSheet.absoluteFill} />
                  <Ionicons name={s.icon as any} size={40} color={theme.goldOnImage} />
                </View>
              ) : null}
              <Text style={styles.eyebrow}>{s.eyebrow}</Text>
              <Text style={styles.h1} testID={s.key === 'stage' ? 'hero-tagline' : undefined}>
                {s.title}{'\n'}<Text style={styles.h1Gold}>{s.gold}</Text>{s.tail ? ` ${s.tail}` : ''}
              </Text>
              <Text style={styles.sub}>{s.text}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.bottom}>
          <View style={styles.dots}>
            {SLIDES.map((s, i) => <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />)}
          </View>
          <GoldButton title={index < SLIDES.length - 1 ? 'Next' : 'Get Started'} onPress={next} testID="cta-start" />
          <TouchableOpacity onPress={() => router.push('/(tabs)/events')} style={styles.browse} testID="browse-events">
            <Text style={styles.browseTxt}>Browse auditions first</Text>
            <Ionicons name="arrow-forward" size={14} color={'rgba(255,255,255,0.75)'} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = themed(() => ({
  container: { flex: 1, backgroundColor: '#050505', width: '100%' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 8 },
  logo: { width: 120, height: 52 },
  skip: { color: theme.onImage, fontSize: 14, fontWeight: '600' },
  slide: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 28, paddingBottom: 18 },
  iconWrap: { width: 84, height: 84, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)', marginBottom: 26 },
  eyebrow: { color: theme.goldOnImage, fontSize: 11, letterSpacing: 4, fontWeight: '700', marginBottom: 14 },
  h1: { color: theme.onImage, fontSize: 40, lineHeight: 48, fontFamily: fonts.display },
  h1Gold: { color: theme.goldOnImage, fontFamily: fonts.displayItalic },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 15, marginTop: 16, lineHeight: 22 },
  bottom: { paddingHorizontal: 24, paddingBottom: 16, gap: 14 },
  dots: { flexDirection: 'row', gap: 6, paddingHorizontal: 4, marginBottom: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)' },
  dotActive: { width: 26, backgroundColor: theme.goldOnImage },
  browse: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  browseTxt: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '500' },
}));
