import React, { useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Modal, Platform, TextInput, Alert, Switch, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed, fg, fonts } from '../../src/theme';
import { IN_APP_PAYMENTS, OFFLINE_FEE_NOTE } from '../../src/utils/payments';
import GoldButton from '../../src/components/GoldButton';
import { useAppConfig } from '../../src/hooks/useAppConfig';
import { formatDate } from '../../src/utils/eventInfo';
import { formatDateTime, timeLeft } from '../../src/utils/media';
import { openUrl, sharePath } from '../../src/utils/share';

const FULL_REG_URL = 'https://www.aleeclub.net/miss-mr-teen-india-form.php';
const say = (t: string, m = '') => (Platform.OS === 'web' ? window.alert(m ? `${t}\n\n${m}` : t) : Alert.alert(t, m));

const STATUS: Record<string, { label: string; color: string }> = {
  applied: { label: 'Registered', color: '#3B82F6' },
  under_review: { label: 'Under review', color: '#F59E0B' },
  shortlisted: { label: 'Shortlisted', color: '#8B5CF6' },
  selected: { label: 'Selected', color: '#10B981' },
  rejected: { label: 'Not selected', color: '#EF4444' },
};

/** The candidate's audition journey: rounds, call letter, payment, updates, voting and results. */
export default function TrackJourney() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const cfg = useAppConfig();
  const [j, setJ] = useState<any>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpHint, setOtpHint] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try { setJ((await api.get(`/applications/${id}/journey`)).data); setError(''); } catch (e: any) {
      setError(e?.response?.data?.detail || 'Could not load your journey. Pull down to try again.');
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { load(); }, [id]));

  const sendOtp = async () => {
    setBusy(true);
    try { await api.post(`/applications/${id}/phone/send-otp`); setOtpHint('OTP sent by SMS'); } catch (e: any) {
      say('Error', e?.response?.data?.detail || 'Failed');
    } finally { setBusy(false); }
  };
  const verifyOtp = async () => {
    setBusy(true);
    try { await api.post(`/applications/${id}/phone/verify`, { code: otp }); setOtpOpen(false); say('Verified ✓', 'Phone number verified.'); load(); } catch (e: any) {
      say('Invalid OTP', e?.response?.data?.detail || 'Please check the code and try again.');
    } finally { setBusy(false); }
  };
  const setPublic = async (v: boolean) => {
    setJ((x: any) => ({ ...x, application: { ...x.application, public_consent: v } }));
    try { await api.put(`/applications/${id}/public-consent`, { public_consent: v, stage_name: j?.application?.stage_name || '' }); } catch (e: any) {
      say('Not saved', e?.response?.data?.detail || 'Please try again.'); load();
    }
  };

  const a = j?.application;
  const ev = j?.event || {};
  const st = STATUS[a?.status] || STATUS.applied;
  const isMinor = (a?.age || 0) < 18;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={[styles.header, styles.max]}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/dashboard'))} style={styles.backBtn} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>YOUR JOURNEY</Text>
            <Text style={styles.h1}>Audition Tracker</Text>
          </View>
        </View>
      </SafeAreaView>

      {error && !j ? <Text style={[styles.muted, { textAlign: 'center', marginTop: 60, paddingHorizontal: 30 }]}>{error}</Text> : null}
      {a ? (
        <ScrollView
          contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: 100 }, styles.max]}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={theme.gold} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        >
          {/* Candidate card */}
          <View style={styles.idCard}>
            <LinearGradient colors={['#2A1F06', '#0E0A02']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fill} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={styles.idEyebrow}>{(ev.title || a.event_title || '').toUpperCase()}</Text>
              <View style={[styles.statusPill, { backgroundColor: st.color }]}><Text style={styles.statusTxt}>{st.label.toUpperCase()}</Text></View>
            </View>
            <Text style={styles.idName}>{a.full_name}</Text>
            <View style={styles.idRow}>
              <IdField label="REG. NO." value={a.reg_no} wide />
              <IdField label="ROLL NO." value={a.roll_no || '—'} />
              <IdField label="CITY" value={a.city || ev.city || '—'} />
            </View>
            {(j.titles || []).map((t: any, i: number) => (
              <TouchableOpacity key={i} onPress={() => router.push(`/results/${t.result_id}`)} style={styles.titleBadge}>
                <Ionicons name="trophy" size={14} color="#000" />
                <Text style={styles.titleBadgeTxt}>{t.title} · {t.result}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Payment pending */}
          {a.payment_status === 'pending' && !IN_APP_PAYMENTS ? (
            <View style={styles.alert} testID="track-fee-email">
              <Ionicons name="mail" size={20} color={theme.gold} />
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>Registration received</Text>
                <Text style={styles.alertSub}>{OFFLINE_FEE_NOTE}</Text>
              </View>
            </View>
          ) : null}
          {a.payment_status === 'pending' && IN_APP_PAYMENTS ? (
            <TouchableOpacity style={styles.alert} onPress={() => router.push(`/payment/${a.id}`)} testID="track-pay">
              <Ionicons name="card" size={20} color={theme.gold} />
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>Complete your registration fee</Text>
                <Text style={styles.alertSub}>₹{Math.round((a.fee || 0) / 100)} is pending. Pay online or at the venue to confirm your audition.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.gold} />
            </TouchableOpacity>
          ) : null}

          {/* Call letter */}
          {a.slot ? (
            <View style={styles.callCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="mail-open" size={18} color={theme.gold} />
                <Text style={styles.callEyebrow}>AUDITION CALL LETTER · {(a.slot.round_name || 'Audition').toUpperCase()}</Text>
              </View>
              <Detail icon="calendar" label="Date" value={formatDate(a.slot.date)} />
              <Detail icon="time" label="Reporting" value={a.slot.time} />
              <Detail icon="business" label="Venue" value={a.slot.venue} />
              {a.slot.city ? <Detail icon="location" label="City" value={a.slot.city} /> : null}
              <Detail icon="id-card" label="Roll no." value={a.roll_no} />
              {a.slot.notes ? <Text style={[styles.muted, { marginTop: 8 }]}>{a.slot.notes}</Text> : null}
              <Text style={styles.callFine}>
                Bring this screen and a photo ID{isMinor ? '. A parent or guardian must accompany you' : ''}. Reach 30 minutes early.
              </Text>
            </View>
          ) : (
            <View style={styles.infoCard}>
              <Ionicons name="hourglass-outline" size={18} color={theme.textMuted} />
              <Text style={[styles.muted, { flex: 1 }]}>Your audition date, time and venue will appear here as soon as they are assigned. We’ll also send you a notification.</Text>
            </View>
          )}

          {/* Rounds */}
          <Text style={styles.sec}>Rounds</Text>
          <View style={styles.rounds}>
            {(j.rounds || []).map((r: any, i: number) => {
              const done = r.state === 'done';
              const cur = r.state === 'current';
              const stop = r.state === 'stopped';
              const last = i === j.rounds.length - 1;
              return (
                <View key={r.key} style={{ flexDirection: 'row' }}>
                  <View style={{ alignItems: 'center', width: 34 }}>
                    <View style={[styles.dot, done && styles.dotDone, cur && styles.dotCur, stop && { borderColor: theme.danger }]}>
                      {done ? <Ionicons name="checkmark" size={14} color="#000" /> : stop ? <Ionicons name="close" size={14} color={theme.danger} /> : <Text style={[styles.dotNum, cur && { color: theme.gold }]}>{i + 1}</Text>}
                    </View>
                    {!last ? <View style={[styles.line, done && { backgroundColor: theme.gold }]} /> : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: last ? 0 : 18, paddingLeft: 8 }}>
                    <Text style={[styles.roundName, !done && !cur && { color: theme.textMuted }]}>{r.name}</Text>
                    <Text style={styles.roundSub}>
                      {cur ? (stop ? 'Journey ended here' : 'You are here') : done ? 'Cleared' : 'Upcoming'}
                      {r.date ? ` · ${formatDate(r.date)}` : ''}{r.city ? ` · ${r.city}` : ''}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
          {a.status === 'rejected' ? (
            <Text style={[styles.muted, { marginTop: 8 }]}>{a.feedback || 'You were not selected this time. Every audition makes you stronger — keep going and try the next event.'}</Text>
          ) : null}

          {/* Voting */}
          {(j.polls || []).map((p: any) => (
            <View key={p.id} style={styles.voteCard}>
              <Ionicons name="heart" size={20} color="#DC2626" />
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>You are in “{p.title}”</Text>
                <Text style={styles.alertSub}>{p.status === 'live' && p.ends_at ? `${timeLeft(p.ends_at)}. ` : ''}Share your voting link with family and friends — voting is free.</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <GoldButton small title="Share my link" onPress={() => sharePath(`/vote/${p.id}`, p.title, `Please vote for ${a.stage_name || a.full_name} in ${p.title} on Alee Club. It's free!`)} />
                  <GoldButton small variant="secondary" title="Open" onPress={() => router.push(`/vote/${p.id}`)} />
                </View>
              </View>
            </View>
          ))}

          {/* Updates */}
          <Text style={styles.sec}>Audition updates</Text>
          {(j.updates || []).length === 0 ? <Text style={styles.muted}>Announcements about this event (venue, dress code, timings) will show up here.</Text> : null}
          {(j.updates || []).map((u: any) => (
            <View key={u.id} style={styles.update}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {u.pinned ? <Ionicons name="pin" size={12} color={theme.gold} /> : null}
                <Text style={styles.updTitle}>{u.title}</Text>
              </View>
              <Text style={styles.updBody}>{u.body}</Text>
              <Text style={styles.updTime}>{formatDateTime(u.created_at)}</Text>
            </View>
          ))}

          {/* Timeline */}
          {(a.timeline || []).length ? <Text style={styles.sec}>History</Text> : null}
          {[...(a.timeline || [])].reverse().map((t: any, i: number) => (
            <View key={i} style={styles.hist}>
              <View style={styles.histDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.histNote}>{t.note || t.step}</Text>
                <Text style={styles.updTime}>{formatDateTime(t.at)}</Text>
              </View>
            </View>
          ))}

          {/* Settings */}
          <Text style={styles.sec}>Privacy & verification</Text>
          <View style={styles.setting}>
            <View style={{ flex: 1 }}>
              <Text style={styles.setTitle}>Show me in public voting & results</Text>
              <Text style={styles.muted}>Your name, city and photo can appear on the app and website if you reach a voting round or win a title.{isMinor ? ' As the participant is under 18, this is the parent/guardian’s choice.' : ''}</Text>
            </View>
            <Switch value={!!a.public_consent} onValueChange={setPublic} trackColor={{ true: theme.gold, false: fg(0.2) }} thumbColor="#fff" testID="public-consent" />
          </View>
          {cfg.phone_otp_enabled ? (
            <View style={styles.setting}>
              <View style={{ flex: 1 }}>
                <Text style={styles.setTitle}>Phone {a.phone_verified ? 'verified ✓' : 'not verified'}</Text>
                <Text style={styles.muted}>{a.phone}</Text>
              </View>
              {!a.phone_verified ? <GoldButton small title="Verify" onPress={() => { setOtpOpen(true); sendOtp(); }} testID="open-otp" /> : null}
            </View>
          ) : null}
          <TouchableOpacity onPress={() => openUrl(FULL_REG_URL)} style={{ marginTop: 14 }} testID="open-full-form">
            <Text style={styles.link}>Detailed registration form on aleeclub.net ›</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : null}

      <Modal visible={otpOpen} transparent animationType="fade" onRequestClose={() => setOtpOpen(false)}>
        <View style={styles.otpWrap}>
          <View style={styles.otpModal}>
            <Text style={styles.otpTitle}>Verify your phone</Text>
            <Text style={styles.otpSub}>{a?.phone}</Text>
            <TextInput value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} placeholder="6-digit code" placeholderTextColor={theme.textMuted} style={styles.otpInput} testID="otp-input-track" />
            {otpHint ? <Text style={styles.otpHint}>{otpHint}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <GoldButton title="Cancel" variant="secondary" onPress={() => setOtpOpen(false)} style={{ flex: 1 }} small />
              <GoldButton title="Verify" onPress={verifyOtp} loading={busy} style={{ flex: 1 }} small testID="verify-otp-track" />
            </View>
            <TouchableOpacity onPress={sendOtp} style={{ marginTop: 12, alignSelf: 'center' }}><Text style={styles.link}>Resend OTP</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function IdField({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={{ flex: wide ? 1.5 : 1 }}>
      <Text style={styles.idLabel}>{label}</Text>
      <Text style={styles.idVal} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function Detail({ icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <View style={styles.detRow}>
      <View style={styles.detIcon}><Ionicons name={icon} size={12} color={theme.gold} /></View>
      <Text style={styles.detLabel}>{label}</Text>
      <Text style={styles.detVal}>{value}</Text>
    </View>
  );
}

const styles = themed(() => ({
  max: Platform.OS === 'web' ? { width: '100%', maxWidth: 760, alignSelf: 'center' } : {},
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: fg(0.06), alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  h1: { color: theme.white, fontSize: 26, fontFamily: fonts.displaySemi, marginTop: 2 },
  muted: { color: theme.textMuted, fontSize: 12, lineHeight: 18 },
  idCard: { borderRadius: 22, padding: 18, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(212,175,55,0.45)' },
  idEyebrow: { color: '#D4AF37', fontSize: 9, letterSpacing: 1.6, fontWeight: '800', flex: 1, marginRight: 8 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusTxt: { color: '#fff', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  idName: { color: '#fff', fontSize: 26, fontFamily: fonts.display, marginTop: 10 },
  idRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  idLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 9, letterSpacing: 1.4, fontWeight: '700' },
  idVal: { color: '#fff', fontSize: 13, fontWeight: '800', marginTop: 3, letterSpacing: 0.5 },
  titleBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#D4AF37', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginTop: 12 },
  titleBadgeTxt: { color: '#000', fontSize: 12, fontWeight: '800' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: theme.raisedGold, marginTop: 14 },
  alertTitle: { color: theme.white, fontSize: 14, fontWeight: '700' },
  alertSub: { color: theme.textSecondary, fontSize: 12, marginTop: 2, lineHeight: 17 },
  callCard: { marginTop: 14, padding: 16, borderRadius: 18, borderWidth: 2, borderColor: theme.gold, backgroundColor: theme.cardBg, borderStyle: 'dashed' },
  callEyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 1.5, fontWeight: '800', flex: 1 },
  callFine: { color: theme.textMuted, fontSize: 11, marginTop: 10, lineHeight: 16 },
  infoCard: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 14, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  detRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  detIcon: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(212,175,55,0.12)', alignItems: 'center', justifyContent: 'center' },
  detLabel: { color: theme.textMuted, fontSize: 11, letterSpacing: 1.2, fontWeight: '600', width: 80, textTransform: 'uppercase' },
  detVal: { color: theme.white, fontSize: 14, flex: 1, fontWeight: '600' },
  sec: { color: theme.white, fontSize: 19, fontFamily: fonts.display, marginTop: 26, marginBottom: 12 },
  rounds: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: fg(0.2), alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg },
  dotDone: { backgroundColor: theme.gold, borderColor: theme.gold },
  dotCur: { borderColor: theme.gold, borderWidth: 2 },
  dotNum: { color: theme.textMuted, fontSize: 12, fontWeight: '700' },
  line: { width: 2, flex: 1, backgroundColor: fg(0.12), marginVertical: 2 },
  roundName: { color: theme.white, fontSize: 15, fontWeight: '700', marginTop: 4 },
  roundSub: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  voteCard: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(220,38,38,0.35)', backgroundColor: 'rgba(220,38,38,0.06)', marginTop: 16 },
  update: { padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, marginBottom: 10 },
  updTitle: { color: theme.white, fontSize: 14, fontWeight: '700', flex: 1 },
  updBody: { color: theme.textSecondary, fontSize: 13, marginTop: 4, lineHeight: 19 },
  updTime: { color: theme.textMuted, fontSize: 11, marginTop: 6 },
  hist: { flexDirection: 'row', gap: 10, paddingVertical: 6 },
  histDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.gold, marginTop: 5 },
  histNote: { color: theme.textSecondary, fontSize: 13, lineHeight: 18 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, marginBottom: 10 },
  setTitle: { color: theme.white, fontSize: 14, fontWeight: '700', marginBottom: 3 },
  link: { color: theme.gold, fontSize: 13, fontWeight: '600' },
  otpWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  otpModal: { backgroundColor: theme.bg, borderRadius: 20, padding: 24, width: '100%', maxWidth: 380, borderWidth: 1, borderColor: theme.borderGold },
  otpTitle: { color: theme.white, fontSize: 24, fontFamily: fonts.displaySemi },
  otpSub: { color: theme.gold, fontSize: 13, letterSpacing: 1, marginTop: 4, marginBottom: 20 },
  otpInput: { backgroundColor: fg(0.04), borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 14, color: theme.white, fontSize: 22, letterSpacing: 8, textAlign: 'center' },
  otpHint: { color: theme.gold, fontSize: 12, marginTop: 8, textAlign: 'center', letterSpacing: 1 },
}));
