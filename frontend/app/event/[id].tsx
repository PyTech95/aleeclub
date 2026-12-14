import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../src/api';
import { theme, fonts, categoryMeta, gradients, themed, fg, bgA } from '../../src/theme';
import { IN_APP_PAYMENTS } from '../../src/utils/payments';
import { useAuth } from '../../src/context/AuthContext';
import EventBanner from '../../src/components/EventBanner';
import { formatDate, currentFee, daysUntil, isOpen } from '../../src/utils/eventInfo';
import { shareEvent, openUrl } from '../../src/utils/share';
import { tap } from '../../src/utils/haptics';
import { useSiteSettings } from '../../src/hooks/useSiteSettings';

const HOW_IT_WORKS = [
  { icon: 'create-outline', title: 'Apply online', text: 'Fill your details and upload photos in a few minutes.' },
  IN_APP_PAYMENTS
    ? { icon: 'card-outline', title: 'Pay the entry fee', text: 'Secure payment by UPI, card or net banking.' }
    : { icon: 'mail-outline', title: 'Get next steps by email', text: 'Our team emails you the fee and audition details.' },
  { icon: 'people-outline', title: 'Audition', text: 'Shortlisted participants are called for the audition.' },
  { icon: 'trophy-outline', title: 'Results', text: 'Track every update and get your certificate in the app.' },
];

function useCountdown(dateStr?: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || '');
  if (!m) return null;
  // Deadline is the end of that day, local time.
  const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59).getTime();
  const diff = end - now;
  if (diff <= 0) return null;
  return { d: Math.floor(diff / 86400000), h: Math.floor((diff % 86400000) / 3600000), m: Math.floor((diff % 3600000) / 60000) };
}

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { settings } = useSiteSettings();
  const [event, setEvent] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const [myApp, setMyApp] = useState<any>(null);

  useEffect(() => {
    api.get(`/events/${id}`).then((r) => setEvent(r.data)).catch(() => setFailed(true));
  }, [id]);
  useEffect(() => {
    if (!user) return;
    api.get('/applications/mine')
      .then(({ data }) => setMyApp((data || []).find((a: any) => a.event_id === id && !a.is_draft) || null))
      .catch(() => {});
  }, [id, user]);

  const countdown = useCountdown(event?.application_deadline);

  if (!event) return (
    <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      {failed ? (
        <>
          <Text style={{ color: theme.textSecondary }}>This event could not be found.</Text>
          <TouchableOpacity onPress={() => router.replace('/(tabs)/events')}><Text style={{ color: theme.gold, fontWeight: '700' }}>See all events</Text></TouchableOpacity>
        </>
      ) : <ActivityIndicator color={theme.gold} />}
    </View>
  );

  const meta = categoryMeta(event.category);
  const fee = currentFee(event);
  const open = isOpen(event);
  const ebLeft = daysUntil(event.early_bird_deadline);
  const sameDay = !event.end_date || event.end_date === event.start_date;
  const whatsapp = settings.whatsapp_number
    ? `https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(`Hi, I have a question about ${event.title}.`)}`
    : '';

  const onApply = () => {
    tap();
    if (!user) return router.push('/auth/login');
    if (myApp) return router.push(`/application/${myApp.id}`);
    router.push(`/apply/${event.id}`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <EventBanner event={event} iconSize={150} />
          <SafeAreaView edges={['top']} style={styles.heroTop}>
            <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/events'))} style={styles.roundBtn} accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={22} color={theme.onImage} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { tap(); shareEvent(event); }} style={styles.roundBtn} accessibilityLabel="Share event" testID="share-event">
              <Ionicons name="share-social-outline" size={19} color={theme.onImage} />
            </TouchableOpacity>
          </SafeAreaView>
          <View style={styles.heroContent}>
            <View style={styles.pillRow}>
              <View style={styles.catPill}>
                <Ionicons name={meta.icon as any} size={11} color={theme.goldOnImage} />
                <Text style={styles.catTxt}>{meta.label.toUpperCase()}</Text>
              </View>
              {!open && <View style={styles.closedPill}><Text style={styles.closedTxt}>CLOSED</Text></View>}
            </View>
            <Text style={styles.title}>{event.title}</Text>
            {event.subtitle ? <Text style={styles.subtitle}>{event.subtitle}</Text> : null}
          </View>
        </View>

        <View style={styles.body}>
          {/* Key facts */}
          <View style={styles.facts}>
            <Fact icon="calendar" label="Date" value={sameDay ? formatDate(event.start_date) : `${formatDate(event.start_date, false)} – ${formatDate(event.end_date)}`} />
            <View style={styles.factDiv} />
            <Fact icon="location" label="City" value={event.city} />
            <View style={styles.factDiv} />
            <Fact icon="people" label="Age" value={`${event.min_age}–${event.max_age} yrs`} />
          </View>

          {/* Countdown */}
          {open && countdown && (
            <View style={styles.countCard}>
              <Text style={styles.countLabel}>APPLICATIONS CLOSE IN</Text>
              <View style={styles.countRow}>
                <CountBox n={countdown.d} label="Days" />
                <Text style={styles.colon}>:</Text>
                <CountBox n={countdown.h} label="Hours" />
                <Text style={styles.colon}>:</Text>
                <CountBox n={countdown.m} label="Mins" />
              </View>
              <Text style={styles.countFoot}>Last date: {formatDate(event.application_deadline)}</Text>
            </View>
          )}

          {/* Early bird */}
          {fee.earlyBird && fee.regular > fee.rupees && (
            <View style={styles.ebCard}>
              <View style={styles.ebIcon}><Ionicons name="flash" size={18} color="#000" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.ebTitle}>Early bird: save ₹{fee.regular - fee.rupees}</Text>
                <Text style={styles.ebSub}>
                  {IN_APP_PAYMENTS ? 'Pay ' : ''}₹{fee.rupees} instead of ₹{fee.regular} until {formatDate(event.early_bird_deadline)}
                  {ebLeft !== null && ebLeft <= 7 ? ` (${ebLeft === 0 ? 'today only' : `${ebLeft} days left`})` : ''}
                </Text>
              </View>
            </View>
          )}

          <Section title="About the Event">
            <Text style={styles.body1}>{event.description}</Text>
          </Section>

          <Section title="Who can apply">
            <View style={styles.infoRow}>
              <Ionicons name="checkmark-circle" size={18} color={theme.gold} />
              <Text style={styles.body1}>{event.eligibility || `Age ${event.min_age}–${event.max_age}`}</Text>
            </View>
            {event.venue ? (
              <View style={styles.infoRow}>
                <Ionicons name="business" size={18} color={theme.gold} />
                <Text style={styles.body1}>{event.venue}</Text>
              </View>
            ) : null}
          </Section>

          {event.prizes ? (
            <Section title="Prizes">
              <Text style={styles.body1}>{event.prizes}</Text>
            </Section>
          ) : null}

          <Section title="How it works">
            {HOW_IT_WORKS.map((s, i) => (
              <View key={s.title} style={styles.howRow}>
                <View style={styles.howLeft}>
                  <View style={styles.howNum}><Text style={styles.howNumTxt}>{i + 1}</Text></View>
                  {i < HOW_IT_WORKS.length - 1 && <View style={styles.howLine} />}
                </View>
                <View style={{ flex: 1, paddingBottom: 18 }}>
                  <Text style={styles.howTitle}>{s.title}</Text>
                  <Text style={styles.howTxt}>{s.text}</Text>
                </View>
              </View>
            ))}
          </Section>

          {whatsapp ? (
            <TouchableOpacity style={styles.helpRow} onPress={() => openUrl(whatsapp)} testID="event-whatsapp">
              <View style={styles.waIcon}><Ionicons name="logo-whatsapp" size={22} color="#25D366" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.helpTitle}>Have a question?</Text>
                <Text style={styles.helpSub}>Chat with the Alee Club team on WhatsApp</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky apply bar */}
      <View style={styles.bar}>
        <LinearGradient colors={[bgA(0), bgA(0.96), theme.bg]} locations={[0, 0.3, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <SafeAreaView edges={['bottom']} style={styles.barInner}>
          <View>
            <Text style={styles.barLabel}>{fee.earlyBird ? 'Early bird fee' : 'Entry fee'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text style={styles.barPrice}>{fee.rupees > 0 ? `₹${fee.rupees}` : 'Free'}</Text>
              {fee.earlyBird && fee.regular > fee.rupees && <Text style={styles.barOld}>₹{fee.regular}</Text>}
            </View>
          </View>
          <TouchableOpacity
            style={[styles.applyBtn, !open && !myApp && { opacity: 0.45 }]}
            disabled={!open && !myApp}
            onPress={onApply}
            testID="apply-btn"
          >
            <LinearGradient colors={gradients.gold as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.applyGrad}>
              <Text style={styles.applyTxt}>
                {myApp ? 'View my application' : !open ? 'Applications closed' : user ? 'Apply now' : 'Sign in to apply'}
              </Text>
              {(open || myApp) && <Ionicons name="arrow-forward" size={16} color="#000" />}
            </LinearGradient>
          </TouchableOpacity>
        </SafeAreaView>
      </View>
    </View>
  );
}

function Section({ title, children }: any) {
  return (
    <View style={{ marginTop: 28 }}>
      <Text style={styles.secTitle}>{title}</Text>
      <View style={{ marginTop: 10, gap: 10 }}>{children}</View>
    </View>
  );
}

function Fact({ icon, label, value }: any) {
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={16} color={theme.gold} />
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factVal} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function CountBox({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.countBox}>
      <Text style={styles.countNum}>{String(n).padStart(2, '0')}</Text>
      <Text style={styles.countUnit}>{label}</Text>
    </View>
  );
}

const styles = themed(() => ({
  hero: { height: 420, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden', marginBottom: 16 },
  heroTop: { position: 'absolute', top: 0, left: 0, right: 0, padding: 16, flexDirection: 'row', justifyContent: 'space-between' },
  roundBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  heroContent: { position: 'absolute', left: 24, right: 24, bottom: 18 },
  pillRow: { flexDirection: 'row', gap: 6 },
  catPill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)' },
  catTxt: { color: theme.goldOnImage, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  closedPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(239,68,68,0.2)' },
  closedTxt: { color: '#FCA5A5', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: theme.onImage, fontSize: 32, lineHeight: 38, fontFamily: fonts.display, marginTop: 10 },
  subtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 14, marginTop: 6 },
  body: { paddingHorizontal: 24, paddingTop: 8 },

  facts: { flexDirection: 'row', borderRadius: 20, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, paddingVertical: 14 },
  fact: { flex: 1, alignItems: 'center', gap: 3, paddingHorizontal: 6 },
  factDiv: { width: 1, backgroundColor: theme.border },
  factLabel: { color: theme.textMuted, fontSize: 10, letterSpacing: 1, fontWeight: '600', marginTop: 2 },
  factVal: { color: theme.white, fontSize: 13, fontWeight: '600', textAlign: 'center' },

  countCard: { marginTop: 14, borderRadius: 20, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.06)' },
  countLabel: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  countBox: { width: 68, paddingVertical: 8, borderRadius: 14, alignItems: 'center', backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.border },
  countNum: { color: theme.white, fontSize: 26, fontWeight: '800' },
  countUnit: { color: theme.textMuted, fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  colon: { color: theme.gold, fontSize: 22, fontWeight: '700' },
  countFoot: { color: theme.textSecondary, fontSize: 11, marginTop: 10 },

  ebCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, borderRadius: 18, padding: 14, backgroundColor: 'rgba(212,175,55,0.12)', borderWidth: 1, borderColor: theme.borderGold },
  ebIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.gold, alignItems: 'center', justifyContent: 'center' },
  ebTitle: { color: theme.goldLight, fontSize: 14, fontWeight: '800' },
  ebSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2, lineHeight: 17 },

  secTitle: { color: theme.white, fontSize: 21, fontFamily: fonts.display },
  body1: { color: theme.textSecondary, fontSize: 14, lineHeight: 22, flex: 1 },
  infoRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },

  howRow: { flexDirection: 'row', gap: 14 },
  howLeft: { alignItems: 'center' },
  howNum: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: theme.gold, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(212,175,55,0.1)' },
  howNumTxt: { color: theme.gold, fontWeight: '800', fontSize: 13 },
  howLine: { width: 1, flex: 1, backgroundColor: theme.borderGold, marginVertical: 4 },
  howTitle: { color: theme.white, fontSize: 15, fontWeight: '700', marginTop: 4 },
  howTxt: { color: theme.textSecondary, fontSize: 13, marginTop: 2, lineHeight: 19 },

  helpRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  waIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(37,211,102,0.12)', alignItems: 'center', justifyContent: 'center' },
  helpTitle: { color: theme.white, fontSize: 15, fontWeight: '700' },
  helpSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2 },

  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 28 },
  barInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingHorizontal: 24, paddingBottom: 14 },
  barLabel: { color: theme.textMuted, fontSize: 11, fontWeight: '600' },
  barPrice: { color: theme.white, fontSize: 24, fontWeight: '800' },
  barOld: { color: theme.textMuted, fontSize: 13, textDecorationLine: 'line-through' },
  applyBtn: { flex: 1, maxWidth: 240, borderRadius: 999, overflow: 'hidden' },
  applyGrad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, paddingHorizontal: 18 },
  applyTxt: { color: '#000', fontSize: 15, fontWeight: '800' },
}));
