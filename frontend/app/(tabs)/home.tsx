import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, RefreshControl, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { useAuth } from '../../src/context/AuthContext';
import { theme, fonts, CATEGORY_META, gradients, themed, fg } from '../../src/theme';
import { IN_APP_PAYMENTS } from '../../src/utils/payments';
import { logoB64 } from '../../src/logoImage';
import EventCard from '../../src/components/EventCard';
import SectionHeader from '../../src/components/SectionHeader';
import Skeleton from '../../src/components/Skeleton';
import ProgressBar from '../../src/components/ProgressBar';
import NotificationBell from '../../src/components/NotificationBell';
import { useSiteSettings } from '../../src/hooks/useSiteSettings';
import { profileProgress } from '../../src/utils/profileProgress';
import { isOpen } from '../../src/utils/eventInfo';
import { openUrl } from '../../src/utils/share';
import { tap } from '../../src/utils/haptics';
import PollCard from '../../src/components/PollCard';
import { assetUrl } from '../../src/utils/media';

const STATUS_LABEL: Record<string, string> = {
  applied: 'Applied',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  selected: 'Selected',
  rejected: 'Not selected',
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const { settings, reload: reloadSettings } = useSiteSettings();
  const [events, setEvents] = useState<any[] | null>(null);
  const [apps, setApps] = useState<any[]>([]);
  const [promos, setPromos] = useState<any[]>([]);
  const [polls, setPolls] = useState<any[]>([]);
  const [stories, setStories] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [{ data: ev }, { data: mine }] = await Promise.all([
        api.get('/events'),
        user ? api.get('/applications/mine').catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
      ]);
      setEvents(ev || []);
      // Banners, live voting and star stories are extras: never block the home screen on them
      api.get('/promos').then((r) => setPromos(r.data || [])).catch(() => {});
      api.get('/polls').then((r) => setPolls((r.data || []).filter((p: any) => p.state === 'live'))).catch(() => {});
      api.get('/stories').then((r) => setStories(r.data || [])).catch(() => {});
      setApps((mine || []).filter((a: any) => !a.is_draft));
    } catch {
      setEvents((e) => e || []);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { load(); }, [user?.id]));

  const openEvents = (events || []).filter(isOpen);
  const latestApp = [...apps].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0];
  const prog = profileProgress(user);
  const cardW = Math.min(width - 48, 420);
  const firstName = user?.name?.split(' ')[0] || '';

  // ---------- "Your next step" ----------
  let next: { title: string; sub: string; cta: string; icon: any; onPress: () => void } | null = null;
  if (user) {
    if (IN_APP_PAYMENTS && latestApp && latestApp.payment_status === 'pending') {
      next = {
        title: 'Complete your payment',
        sub: `Your application for ${latestApp.event_title} is waiting for the entry fee.`,
        cta: `Pay ₹${Math.round((latestApp.fee || 0) / 100)}`,
        icon: 'card',
        onPress: () => router.push(`/payment/${latestApp.id}`),
      };
    } else if (latestApp) {
      next = {
        title: `Status: ${STATUS_LABEL[latestApp.status] || latestApp.status}`,
        sub: latestApp.event_title,
        cta: 'Track journey',
        icon: 'trophy',
        onPress: () => router.push(`/track/${latestApp.id}`),
      };
    } else if (prog.percent < 60) {
      next = {
        title: 'Complete your profile',
        sub: `Add ${prog.missing.slice(0, 2).join(' and ').toLowerCase()} so judges know you better.`,
        cta: 'Complete profile',
        icon: 'person',
        onPress: () => router.push('/(tabs)/profile'),
      };
    } else if (openEvents[0]) {
      next = {
        title: 'Apply for an audition',
        sub: openEvents[0].title,
        cta: 'Apply now',
        icon: 'sparkles',
        onPress: () => router.push(`/event/${openEvents[0].id}`),
      };
    }
  }
  const fullIdx = !latestApp ? (prog.percent >= 60 ? 1 : 0) : latestApp.payment_status === 'pending' ? 2 : ['selected', 'rejected'].includes(latestApp.status) ? 4 : 3;
  // iOS has no Pay step (fees are handled by email), so its tracker skips it.
  const stepIdx = IN_APP_PAYMENTS ? fullIdx : fullIdx <= 1 ? fullIdx : fullIdx === 4 ? 3 : 2;
  const STEPS = IN_APP_PAYMENTS ? ['Profile', 'Apply', 'Pay', 'Review', 'Result'] : ['Profile', 'Apply', 'Review', 'Result'];

  const quick = [
    { icon: 'calendar', label: 'Auditions', onPress: () => router.push('/(tabs)/events') },
    { icon: 'trophy', label: 'My Journey', onPress: () => router.push('/(tabs)/dashboard') },
    { icon: 'ribbon', label: 'Certificates', onPress: () => router.push({ pathname: '/(tabs)/dashboard', params: { tab: 'certs' } }) },
    { icon: 'star', label: 'Vote & Results', onPress: () => router.push('/(tabs)/spotlight') },
  ];

  const stars = settings.star_achievements || [];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <LinearGradient colors={['rgba(212,175,55,0.10)', 'transparent']} style={styles.glow} pointerEvents="none" />
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <Image source={{ uri: logoB64 }} style={styles.logo} resizeMode="contain" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity onPress={() => { tap(); router.push('/help'); }} style={styles.iconBtn} accessibilityLabel="Help and contact">
              <Ionicons name="chatbubble-ellipses-outline" size={19} color={theme.white} />
            </TouchableOpacity>
            {user ? <NotificationBell /> : null}
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 130 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await Promise.all([load(), reloadSettings()]); setRefreshing(false); }} tintColor={theme.gold} />}
      >
        <View style={styles.pad}>
          <Text style={styles.hello}>{greeting()}{firstName ? ',' : ''}</Text>
          <Text style={styles.name}>{firstName || 'Future Star'} <Text style={{ color: theme.gold }}>✦</Text></Text>
        </View>

        {/* Campaign banners (managed in Admin → Campaigns) */}
        {promos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 12} decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 24, gap: 12, marginTop: 18 }}>
            {promos.map((p) => (
              <TouchableOpacity key={p.id} activeOpacity={0.9} style={[styles.promo, { width: cardW }]} testID={`promo-${p.id}`}
                onPress={() => { tap(); if (p.link?.startsWith('/')) router.push(p.link); else if (p.link) openUrl(p.link); }}>
                {p.image_url ? <Image source={{ uri: assetUrl(p.image_url) }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
                  <LinearGradient colors={['#3A2A07', '#140E02']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                )}
                <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.85)']} style={StyleSheet.absoluteFill} />
                <View style={{ padding: 18 }}>
                  <Text style={styles.promoTitle} numberOfLines={2}>{p.title}</Text>
                  {p.subtitle ? <Text style={styles.promoSub} numberOfLines={2}>{p.subtitle}</Text> : null}
                  {p.link ? <View style={styles.promoCta}><Text style={styles.promoCtaTxt}>{p.cta || 'Know more'}</Text><Ionicons name="arrow-forward" size={13} color="#000" /></View> : null}
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Your next step */}
        {next && (
          <View style={[styles.pad, { marginTop: 18 }]}>
            <View style={styles.nextCard} testID="next-step">
              <LinearGradient colors={['rgba(212,175,55,0.20)', 'rgba(212,175,55,0.03)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Text style={styles.eyebrow}>YOUR NEXT STEP</Text>
              <View style={styles.nextRow}>
                <View style={styles.nextIcon}><Ionicons name={next.icon} size={20} color="#000" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nextTitle}>{next.title}</Text>
                  <Text style={styles.nextSub} numberOfLines={2}>{next.sub}</Text>
                </View>
              </View>
              <View style={styles.steps}>
                {STEPS.map((s, i) => (
                  <View key={s} style={styles.step}>
                    <View style={[styles.stepDot, i < stepIdx && styles.stepDone, i === stepIdx && styles.stepNow]}>
                      {i < stepIdx ? <Ionicons name="checkmark" size={10} color="#000" /> : null}
                    </View>
                    <Text style={[styles.stepTxt, i <= stepIdx && { color: theme.white }]}>{s}</Text>
                  </View>
                ))}
              </View>
              <TouchableOpacity style={styles.nextBtn} onPress={() => { tap(); next!.onPress(); }} testID="next-step-btn">
                <LinearGradient colors={gradients.gold as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.nextBtnGrad}>
                  <Text style={styles.nextBtnTxt}>{next.cta}</Text>
                  <Ionicons name="arrow-forward" size={16} color="#000" />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Live fan voting */}
        {polls.length > 0 && (
          <View style={[styles.pad, { marginTop: 18 }]}>
            {polls.slice(0, 2).map((p) => <PollCard key={p.id} poll={p} onPress={() => { tap(); router.push(`/vote/${p.id}`); }} />)}
          </View>
        )}

        {/* Quick actions */}
        <View style={[styles.pad, styles.quickRow]}>
          {quick.map((q) => (
            <TouchableOpacity key={q.label} style={styles.quick} onPress={() => { tap(); q.onPress(); }} testID={`quick-${q.label}`}>
              <View style={styles.quickIcon}><Ionicons name={q.icon as any} size={20} color={theme.gold} /></View>
              <Text style={styles.quickTxt}>{q.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Paper application form, online (not in the iOS app: it involves fee payment) */}
        {IN_APP_PAYMENTS && (
          <TouchableOpacity style={[styles.pad, { marginTop: 18 }]} onPress={() => { tap(); router.push('/register-form' as any); }} testID="home-regform">
            <View style={styles.formCard}>
              <View style={styles.quickIcon}><Ionicons name="clipboard-outline" size={20} color={theme.gold} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.formTitle}>Already paid the registration amount?</Text>
                <Text style={styles.formSub}>Fill your application form here. Not registered yet? Start here too.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.gold} />
            </View>
          </TouchableOpacity>
        )}

        {/* Auditions carousel */}
        <View style={styles.section}>
          <View style={styles.pad}>
            <SectionHeader eyebrow="NOW OPEN" title="Upcoming Auditions" action="See all" onAction={() => router.push('/(tabs)/events')} />
          </View>
          {events === null ? (
            <View style={styles.pad}><Skeleton style={{ height: 220, borderRadius: 24 }} /></View>
          ) : openEvents.length === 0 ? (
            <View style={[styles.pad]}>
              <View style={styles.emptyCard}>
                <Ionicons name="calendar-outline" size={28} color={theme.gold} />
                <Text style={styles.emptyTxt}>New auditions will be announced soon. Turn on notifications so you don’t miss them.</Text>
              </View>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={cardW + 12}
              decelerationRate="fast"
              contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}
            >
              {openEvents.map((e) => <EventCard key={e.id} event={e} compact style={{ width: cardW }} />)}
            </ScrollView>
          )}
        </View>

        {/* Categories */}
        <View style={styles.section}>
          <View style={styles.pad}><SectionHeader eyebrow="CHOOSE YOUR STAGE" title="Categories" /></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 10 }}>
            {Object.entries(CATEGORY_META).map(([id, m]) => (
              <TouchableOpacity key={id} style={styles.cat} onPress={() => { tap(); router.push({ pathname: '/(tabs)/events', params: { category: id } }); }} testID={`cat-${id}`}>
                <LinearGradient colors={m.colors as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <Ionicons name={m.icon as any} size={24} color={theme.goldOnImage} />
                <Text style={styles.catTxt}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Profile strength */}
        {user && prog.percent < 100 && (
          <View style={[styles.section, styles.pad]}>
            <TouchableOpacity style={styles.profCard} onPress={() => router.push('/(tabs)/profile')} activeOpacity={0.85} testID="profile-strength">
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={styles.profTitle}>Profile strength</Text>
                <Text style={styles.profPct}>{prog.percent}%</Text>
              </View>
              <ProgressBar percent={prog.percent} style={{ marginTop: 10 }} />
              <Text style={styles.profHint} numberOfLines={1}>Add: {prog.missing.join(', ')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Founder */}
        <View style={[styles.section, styles.pad]}>
          <SectionHeader eyebrow="FOUNDER · RAMP GURU" title="Meet Sambita Bose" />
          <TouchableOpacity activeOpacity={0.92} style={styles.videoCard} onPress={() => openUrl(settings.sambita_video_url || '')} testID="sambita-video">
            {settings.sambita_photo ? <Image source={{ uri: settings.sambita_photo }} style={StyleSheet.absoluteFill} /> : <Image source={require('../../assets/hero.jpg')} style={StyleSheet.absoluteFill} />}
            <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.92)']} style={StyleSheet.absoluteFill} />
            <View style={styles.playBtn}><Ionicons name="play" size={24} color="#000" /></View>
            <View style={styles.videoFooter}>
              <Text style={styles.videoTitle}>The vision behind Miss & Mr Teen India</Text>
              <Text style={styles.videoMeta}>Watch the founder’s story</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Hall of Fame */}
        {(stories.length > 0 || stars.length > 0) && (
          <View style={styles.section}>
            <View style={styles.pad}><SectionHeader eyebrow="HALL OF FAME" title="Star Stories" action="See all" onAction={() => router.push('/(tabs)/spotlight')} /></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
              {(stories.length ? stories.map((st) => ({ id: st.id, img: assetUrl(st.photo_url), name: st.name, year: st.achievement || st.headline }))
                : stars.map((st: any, i: number) => ({ id: `wof-${i}`, img: st.img, name: st.name, year: st.year }))).map((s: any, i: number) => (
                <TouchableOpacity key={s.id || i} style={styles.star} activeOpacity={0.85} onPress={() => router.push(`/stories/${s.id}`)}>
                  {s.img ? <Image source={{ uri: s.img }} style={StyleSheet.absoluteFill} /> : null}
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.95)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
                  <View style={styles.crown}><Ionicons name="trophy" size={11} color="#000" /></View>
                  <View style={styles.starContent}>
                    <Text style={styles.starName} numberOfLines={1}>{s.name}</Text>
                    <Text style={styles.starYear} numberOfLines={2}>{s.year}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Reality show */}
        {!!settings.reality_show_url && (
          <View style={[styles.section, styles.pad]}>
            <TouchableOpacity activeOpacity={0.9} style={styles.realityCard} onPress={() => openUrl(settings.reality_show_url || '')} testID="reality-show-btn">
              <View style={styles.ytIcon}><Ionicons name="logo-youtube" size={26} color="#FF3B30" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.realityTitle}>Watch the Reality Show</Text>
                <Text style={styles.realitySub}>Episodes, finales and behind the scenes</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
        )}

        <Text style={styles.footer}>TALENT · FASHION · FAME</Text>
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 320 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 8 },
  logo: { width: 110, height: 46 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border, backgroundColor: fg(0.05) },
  pad: { paddingHorizontal: 24 },
  promo: { height: 170, borderRadius: 22, overflow: 'hidden', justifyContent: 'flex-end', borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)', backgroundColor: '#140E02' },
  promoTitle: { color: '#fff', fontSize: 21, fontFamily: fonts.display },
  promoSub: { color: 'rgba(255,255,255,0.82)', fontSize: 13, marginTop: 4, lineHeight: 18 },
  promoCta: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: '#D4AF37', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 10 },
  promoCtaTxt: { color: '#000', fontSize: 12, fontWeight: '800' },
  hello: { color: theme.textSecondary, fontSize: 14, marginTop: 14 },
  name: { color: theme.white, fontSize: 32, fontFamily: fonts.display, marginTop: 2 },
  eyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  section: { marginTop: 30 },

  nextCard: { borderRadius: 24, padding: 18, overflow: 'hidden', borderWidth: 1, borderColor: theme.borderGold, backgroundColor: theme.raisedGold },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  nextIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.gold, alignItems: 'center', justifyContent: 'center' },
  nextTitle: { color: theme.white, fontSize: 18, fontFamily: fonts.display },
  nextSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  steps: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18 },
  step: { alignItems: 'center', gap: 5, flex: 1 },
  stepDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: fg(0.2), alignItems: 'center', justifyContent: 'center' },
  stepDone: { backgroundColor: theme.gold, borderColor: theme.gold },
  stepNow: { borderColor: theme.gold, borderWidth: 2, backgroundColor: 'rgba(212,175,55,0.25)' },
  stepTxt: { color: theme.textMuted, fontSize: 10, fontWeight: '600' },
  nextBtn: { marginTop: 18, borderRadius: 999, overflow: 'hidden' },
  nextBtnGrad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13 },
  nextBtnTxt: { color: '#000', fontSize: 15, fontWeight: '700' },

  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  formCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)', backgroundColor: 'rgba(212,175,55,0.07)' },
  formTitle: { color: theme.white, fontSize: 15, fontWeight: '700' },
  formSub: { color: theme.textSecondary, fontSize: 12, marginTop: 3, lineHeight: 17 },
  quick: { alignItems: 'center', gap: 8, width: '23%' },
  quickIcon: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.raised, borderWidth: 1, borderColor: 'rgba(212,175,55,0.22)' },
  quickTxt: { color: theme.white, fontSize: 11, fontWeight: '600', textAlign: 'center' },

  emptyCard: { borderRadius: 20, padding: 22, alignItems: 'center', gap: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  emptyTxt: { color: theme.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },

  cat: { width: 96, height: 96, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(212,175,55,0.22)' },
  catTxt: { color: theme.onImage, fontSize: 12, fontWeight: '700' },

  profCard: { borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  profTitle: { color: theme.white, fontSize: 15, fontWeight: '700' },
  profPct: { color: theme.gold, fontSize: 18, fontWeight: '800' },
  profHint: { color: theme.textMuted, fontSize: 11, marginTop: 10 },

  videoCard: { height: 220, borderRadius: 24, overflow: 'hidden', backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderGold },
  playBtn: { position: 'absolute', top: 18, right: 18, width: 52, height: 52, borderRadius: 26, backgroundColor: theme.goldOnImage, alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
  videoFooter: { position: 'absolute', left: 18, right: 18, bottom: 16 },
  videoTitle: { color: theme.onImage, fontSize: 18, fontFamily: fonts.display },
  videoMeta: { color: theme.goldOnImage, fontSize: 12, marginTop: 4 },

  star: { width: 140, height: 190, borderRadius: 18, overflow: 'hidden', backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderGold },
  crown: { position: 'absolute', top: 8, left: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: theme.goldOnImage, alignItems: 'center', justifyContent: 'center' },
  starContent: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  starName: { color: theme.onImage, fontSize: 14, fontFamily: fonts.displaySemi },
  starYear: { color: theme.goldOnImage, fontSize: 10, marginTop: 2, fontWeight: '700' },

  realityCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border },
  ytIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(255,59,48,0.12)', alignItems: 'center', justifyContent: 'center' },
  realityTitle: { color: theme.white, fontSize: 16, fontFamily: fonts.displaySemi },
  realitySub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },
  footer: { color: 'rgba(212,175,55,0.35)', fontSize: 10, letterSpacing: 5, textAlign: 'center', marginTop: 36, fontWeight: '700' },
}));
