import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, Platform, KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../src/api';
import { useAuth } from '../../src/context/AuthContext';
import { theme, themed, fg } from '../../src/theme';
import GoldButton from '../../src/components/GoldButton';
import { openRazorpayCheckout } from '../../src/utils/razorpay';
import { IN_APP_PAYMENTS, OFFLINE_FEE_NOTE } from '../../src/utils/payments';

const notify = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
  else Alert.alert(title, msg);
};

export default function Apply() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [event, setEvent] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'form' | 'pay' | 'done'>('form');
  const [form, setForm] = useState({ full_name: '', phone: '', city: '', age: '', gender: '', guardian_name: '', guardian_phone: '' });
  const [consent, setConsent] = useState(false);
  const [devMockOrder, setDevMockOrder] = useState<any>(null);
  const [createdApp, setCreatedApp] = useState<any>(null);
  const [forWho, setForWho] = useState<'self' | 'child'>('self');
  const [publicOk, setPublicOk] = useState(false);
  const [existing, setExisting] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(true);

  useEffect(() => {
    api.get(`/events/${id}`).then((r) => {
      setEvent(r.data);
      // Kids events are always registered by a parent or guardian
      if ((r.data?.max_age ?? 99) < 13) setForWho('child');
    });
  }, [id]);

  // Already registered for this event? Offer to continue (payment / tracking) instead of a duplicate.
  useEffect(() => {
    if (!user) return;
    api.get('/applications/mine').then(({ data }) => {
      const mine = (data || []).filter((a: any) => a.event_id === id && !a.is_draft);
      setExisting(mine);
      if (mine.length) setShowForm(false);
    }).catch(() => {});
  }, [user, id]);

  useEffect(() => {
    if (!user) return;
    if (forWho === 'self') {
      setForm((f) => ({
        ...f,
        full_name: f.full_name || user.name || '',
        phone: f.phone || user.phone || '',
        city: f.city || user.city || '',
        age: f.age || (user.age ? String(user.age) : ''),
      }));
    } else {
      // A parent registers the child: the parent's details become the guardian's.
      setForm((f) => ({
        ...f,
        full_name: f.full_name === user.name ? '' : f.full_name,
        age: f.age === (user.age ? String(user.age) : '') ? '' : f.age,
        phone: f.phone || user.phone || '',
        city: f.city || user.city || '',
        guardian_name: f.guardian_name || user.name || '',
        guardian_phone: f.guardian_phone || user.phone || '',
      }));
    }
  }, [user, forWho]);

  const ageNum = parseInt(form.age, 10);
  const isMinor = !isNaN(ageNum) && ageNum < 18;

  const submit = async () => {
    if (!form.full_name || !form.phone || !form.city || !form.age) {
      notify('Required', 'Please fill name, age, phone and city.'); return;
    }
    if (isNaN(ageNum) || ageNum < 1 || ageNum > 100) { notify('Age', 'Please enter a valid age.'); return; }
    if (event.min_age != null && event.max_age != null && (ageNum < event.min_age || ageNum > event.max_age)) {
      notify('Not eligible', `This event is for ages ${event.min_age}–${event.max_age}.`); return;
    }
    if (isMinor && (!form.guardian_name.trim() || !form.guardian_phone.trim() || !consent)) {
      notify('Parent / guardian consent', 'For participants under 18, a parent or guardian must enter their name and phone number and give consent.'); return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/applications', {
        event_id: id,
        full_name: form.full_name,
        age: ageNum,
        gender: event.gender && event.gender !== 'any' ? event.gender : (form.gender || 'any'),
        city: form.city,
        phone: form.phone,
        photos: [],
        videos: [],
        is_draft: false,
        guardian_name: isMinor ? form.guardian_name.trim() : '',
        guardian_phone: isMinor ? form.guardian_phone.trim() : '',
        guardian_consent: isMinor ? consent : false,
        public_consent: publicOk,
        registering_for: forWho,
      });
      setCreatedApp(data);
      // Save missing details to the profile so the next registration is pre-filled
      if (forWho === 'self' && user && (!user.phone || !user.city || !user.age)) {
        api.put('/users/me', {
          phone: user.phone || form.phone, city: user.city || form.city, age: user.age || ageNum,
        }).catch(() => {});
      }
      if (IN_APP_PAYMENTS && data.fee > 0 && data.payment_status !== 'paid') setStep('pay');
      else setStep('done');
    } catch (e: any) {
      notify('Error', e?.response?.data?.detail || 'Submission failed');
    } finally { setLoading(false); }
  };

  const completePayment = async () => {
    setLoading(true);
    try {
      const { data: order } = await api.post('/payments/create-order', { application_id: createdApp.id });
      if (order.mode === 'dev_mock') { setDevMockOrder(order); return; }
      const result = await openRazorpayCheckout(order);
      if (!result) return; // user closed the checkout
      await api.post('/payments/verify', { application_id: createdApp.id, ...result });
      setStep('done');
    } catch (e: any) {
      notify('Payment not completed', e?.response?.data?.detail || e?.message || 'Please try again.');
    } finally { setLoading(false); }
  };

  const simulateDevPayment = async () => {
    setLoading(true);
    try {
      await api.post('/payments/verify', { application_id: createdApp.id, razorpay_order_id: devMockOrder.order_id });
      setStep('done');
    } catch (e: any) {
      notify('Error', e?.response?.data?.detail || 'Verification failed');
    } finally { setLoading(false); }
  };

  if (!event || authLoading) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', padding: 30 }}>
        <Ionicons name="person-circle-outline" size={56} color={theme.gold} />
        <Text style={[styles.doneTitle, { fontSize: 22 }]}>Sign in to register</Text>
        <Text style={styles.doneSub}>Create a free account in seconds. You can then track your audition, get updates and vote.</Text>
        <GoldButton title="Sign in / Create account" onPress={() => router.push('/auth/login')} style={{ marginTop: 22, alignSelf: 'stretch' }} />
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 14 }}><Text style={styles.backHome}>Go back</Text></TouchableOpacity>
      </View>
    );
  }
  const stepLabels = IN_APP_PAYMENTS ? ['Details', 'Payment', 'Done'] : ['Details', 'Done'];
  const stepIdx = step === 'form' ? 0 : step === 'pay' ? 1 : stepLabels.length - 1;

  const ebFee = event.early_bird_fee || 0;
  const ebDeadline = event.early_bird_deadline || '';
  const ebActive = ebFee && ebDeadline && new Date(ebDeadline) >= new Date();
  const displayFee = ebActive ? ebFee : event.fee;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => step === 'done' ? router.replace('/(tabs)/home') : router.back()} style={styles.backBtn} testID="back-btn">
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={styles.h1}>{step === 'form' ? 'Register' : step === 'pay' ? 'Payment' : 'Complete'}</Text>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={styles.steps}>
            {stepLabels.map((l, i) => (
              <React.Fragment key={l}>
                <View style={styles.stepItem}>
                  <View style={[styles.stepDot, i <= stepIdx && styles.stepDotOn]}>
                    {i < stepIdx ? <Ionicons name="checkmark" size={12} color="#000" /> : <Text style={[styles.stepNum, i <= stepIdx && { color: '#000' }]}>{i + 1}</Text>}
                  </View>
                  <Text style={[styles.stepLbl, i <= stepIdx && { color: theme.gold }]}>{l}</Text>
                </View>
                {i < stepLabels.length - 1 ? <View style={[styles.stepLine, i < stepIdx && { backgroundColor: theme.gold }]} /> : null}
              </React.Fragment>
            ))}
          </View>

          {step === 'form' && !showForm && (
            <>
              <Text style={styles.exTitle}>You’re already registered</Text>
              {existing.map((a) => (
                <View key={a.id} style={styles.exCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.exName}>{a.full_name}</Text>
                    <Text style={styles.eventMeta}>ALEE-{String(a.id).slice(0, 8).toUpperCase()} · {a.payment_status === 'pending' ? (IN_APP_PAYMENTS ? 'Fee pending' : 'Registered') : 'Confirmed'}</Text>
                  </View>
                  {a.payment_status === 'pending' && IN_APP_PAYMENTS
                    ? <GoldButton small title="Pay now" onPress={() => router.push(`/payment/${a.id}`)} />
                    : <GoldButton small variant="secondary" title="Track" onPress={() => router.push(`/track/${a.id}`)} />}
                </View>
              ))}
              <TouchableOpacity onPress={() => { setShowForm(true); setForWho('child'); setForm((f) => ({ ...f, full_name: '', age: '' })); }} style={{ marginTop: 16, alignSelf: 'center' }} testID="register-another">
                <Text style={styles.backHome}>+ Register another child for this event</Text>
              </TouchableOpacity>
            </>
          )}

          {step === 'form' && showForm && (
            <>
              <View style={styles.eventCard}>
                <Text style={styles.eventEyebrow}>{event.category.toUpperCase()}</Text>
                <Text style={styles.eventTitle}>{event.title}</Text>
                <Text style={styles.eventMeta}>{event.city} · {event.start_date}</Text>
              </View>

              <Text style={styles.label}>Who is taking part?</Text>
              <View style={styles.chipRow}>
                {([['self', 'Myself'], ['child', 'My child']] as const).map(([v, l]) => (
                  <TouchableOpacity key={v} onPress={() => setForWho(v)} style={[styles.chip, forWho === v && styles.chipActive]} testID={`for-${v}`}>
                    <Text style={[styles.chipTxt, forWho === v && styles.chipTxtActive]}>{l}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>{forWho === 'child' ? "Child's Full Name" : 'Full Name'}</Text>
              <TextInput value={form.full_name} onChangeText={(t) => setForm({ ...form, full_name: t })} placeholder="Your name" placeholderTextColor={theme.textMuted} style={styles.input} testID="reg-name" />
              <Text style={styles.label}>Age</Text>
              <TextInput value={form.age} onChangeText={(t) => setForm({ ...form, age: t.replace(/[^0-9]/g, '') })} placeholder={`${event.min_age ?? ''}–${event.max_age ?? ''}`} keyboardType="number-pad" maxLength={3} placeholderTextColor={theme.textMuted} style={styles.input} testID="reg-age" />
              {(!event.gender || event.gender === 'any') && (
                <>
                  <Text style={styles.label}>Gender</Text>
                  <View style={styles.chipRow}>
                    {[['female', 'Female'], ['male', 'Male'], ['other', 'Other']].map(([v, l]) => (
                      <TouchableOpacity key={v} onPress={() => setForm({ ...form, gender: v })} style={[styles.chip, form.gender === v && styles.chipActive]}>
                        <Text style={[styles.chipTxt, form.gender === v && styles.chipTxtActive]}>{l}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}
              <Text style={styles.label}>Contact Number</Text>
              <TextInput value={form.phone} onChangeText={(t) => setForm({ ...form, phone: t })} placeholder="+91 98765 43210" keyboardType="phone-pad" placeholderTextColor={theme.textMuted} style={styles.input} testID="reg-phone" />
              <Text style={styles.label}>City</Text>
              <TextInput value={form.city} onChangeText={(t) => setForm({ ...form, city: t })} placeholder="Delhi" placeholderTextColor={theme.textMuted} style={styles.input} testID="reg-city" />

              {isMinor && (
                <View style={styles.guardianCard}>
                  <Text style={styles.guardianTitle}>Parent / Guardian</Text>
                  <Text style={styles.guardianSub}>Participants under 18 must be registered with the consent of a parent or legal guardian.</Text>
                  <Text style={styles.label}>Parent / Guardian Name</Text>
                  <TextInput value={form.guardian_name} onChangeText={(t) => setForm({ ...form, guardian_name: t })} placeholder="Full name" placeholderTextColor={theme.textMuted} style={styles.input} testID="reg-guardian-name" />
                  <Text style={styles.label}>Parent / Guardian Phone</Text>
                  <TextInput value={form.guardian_phone} onChangeText={(t) => setForm({ ...form, guardian_phone: t })} placeholder="98765 43210" keyboardType="phone-pad" placeholderTextColor={theme.textMuted} style={styles.input} testID="reg-guardian-phone" />
                  <TouchableOpacity onPress={() => setConsent(!consent)} style={styles.consentRow} testID="reg-guardian-consent">
                    <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={22} color={theme.gold} />
                    <Text style={styles.consentTxt}>I am the parent / legal guardian of this participant. I consent to this registration and to Alee Club processing their details as described in the Privacy Policy.</Text>
                  </TouchableOpacity>
                </View>
              )}

              <TouchableOpacity onPress={() => setPublicOk(!publicOk)} style={[styles.consentRow, { marginTop: 18 }]} testID="reg-public-consent">
                <Ionicons name={publicOk ? 'checkbox' : 'square-outline'} size={22} color={theme.gold} />
                <Text style={styles.consentTxt}>
                  Optional: show {forWho === 'child' ? 'my child’s' : 'my'} name, city and photo in public fan voting and results if selected. You can change this any time in the audition tracker.
                </Text>
              </TouchableOpacity>

              <View style={styles.priceCard}>
                <LinearGradient colors={['rgba(212,175,55,0.15)', 'rgba(212,175,55,0.02)']} style={StyleSheet.absoluteFill} />
                <Text style={styles.priceEyebrow}>{ebActive ? 'EARLY BIRD PRICE' : 'REGISTRATION FEE'}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 6 }}>
                  {ebActive && <Text style={styles.priceOld}>₹{Math.round(event.fee / 100)}</Text>}
                  <Text style={styles.priceBig}>₹{Math.round(displayFee / 100)}</Text>
                </View>
                {ebActive && <Text style={styles.priceSave}>Save ₹{Math.round((event.fee - ebFee) / 100)} — ends {ebDeadline}</Text>}
              </View>

              <GoldButton title={IN_APP_PAYMENTS && displayFee > 0 ? `Continue to Pay ₹${Math.round(displayFee / 100)}` : 'Complete Registration'} onPress={submit} loading={loading} testID="continue-pay" />
            </>
          )}

          {step === 'pay' && createdApp && (
            <>
              <View style={styles.payCard}>
                <LinearGradient colors={['rgba(212,175,55,0.18)', 'rgba(212,175,55,0.02)']} style={StyleSheet.absoluteFill} />
                <Text style={styles.eyebrowGold}>AMOUNT DUE</Text>
                <Text style={styles.payAmt}>₹{Math.round(createdApp.fee / 100)}</Text>
                <Text style={styles.eventTitle}>{event.title}</Text>
                <Text style={styles.eventMeta}>for {createdApp.full_name}</Text>
              </View>
              <View style={styles.methodCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons name="card" size={20} color={theme.gold} />
                  <Text style={styles.methodTitle}>Razorpay Secure</Text>
                </View>
                <Text style={styles.methodSub}>UPI · Cards · Netbanking · Wallets</Text>
              </View>
              {devMockOrder ? (
                <>
                  <Text style={styles.mockNote}>DEVELOPER TEST MODE — the server has PAYMENTS_DEV_MOCK on. This never appears in production.</Text>
                  <GoldButton title="Simulate Payment" onPress={simulateDevPayment} loading={loading} testID="complete-pay" />
                </>
              ) : (
                <>
                  <Text style={styles.mockNote}>Payments are processed securely by Razorpay. We never see your card, UPI or bank details.</Text>
                  <GoldButton title="Pay with Razorpay" onPress={completePayment} loading={loading} testID="complete-pay" />
                </>
              )}
            </>
          )}

          {step === 'done' && createdApp && (
            <View style={styles.doneWrap}>
              <View style={styles.tickCircle}>
                <Ionicons name="checkmark" size={48} color="#000" />
              </View>
              <Text style={styles.doneTitle}>Registration Complete!</Text>
              <Text style={styles.doneSub}>You are now part of the Alee Club journey.</Text>
              {!IN_APP_PAYMENTS && createdApp.fee > 0 && createdApp.payment_status !== 'paid' ? (
                <Text style={[styles.doneSub, { marginTop: 8 }]}>{OFFLINE_FEE_NOTE}</Text>
              ) : null}

              <View style={styles.regNumCard}>
                <Text style={styles.regLabel}>YOUR REGISTRATION NUMBER</Text>
                <Text style={styles.regNum}>ALEE-{String(createdApp.id).slice(0, 8).toUpperCase()}</Text>
              </View>

              <GoldButton title="Track My Journey" onPress={() => router.replace(`/track/${createdApp.id}`)} style={{ marginTop: 24 }} testID="goto-track" />
              <TouchableOpacity onPress={() => router.replace('/(tabs)/home')} style={{ marginTop: 14 }}>
                <Text style={styles.backHome}>Back to Home</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: fg(0.06), alignItems: 'center', justifyContent: 'center' },
  h1: { color: theme.white, fontSize: 28, fontFamily: 'PlayfairDisplay_600SemiBold' },
  eventCard: { padding: 18, borderRadius: 16, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.05)', marginBottom: 22 },
  eventEyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 2.5, fontWeight: '700' },
  eventTitle: { color: theme.white, fontSize: 18, fontFamily: 'PlayfairDisplay_600SemiBold', marginTop: 4 },
  eventMeta: { color: theme.textSecondary, fontSize: 12, marginTop: 4 },
  label: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.5, fontWeight: '600', marginBottom: 6, textTransform: 'uppercase', marginTop: 10 },
  input: { backgroundColor: fg(0.04), borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 14, color: theme.white, fontSize: 15, marginBottom: 6 },
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  chip: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: theme.border },
  chipActive: { borderColor: theme.gold, backgroundColor: 'rgba(212,175,55,0.12)' },
  chipTxt: { color: theme.textSecondary, fontSize: 13 },
  chipTxtActive: { color: theme.gold, fontWeight: '700' },
  guardianCard: { marginTop: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.05)' },
  guardianTitle: { color: theme.gold, fontSize: 14, fontWeight: '700', letterSpacing: 0.5 },
  guardianSub: { color: theme.textSecondary, fontSize: 12, marginTop: 4, lineHeight: 17 },
  consentRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 12 },
  consentTxt: { flex: 1, color: theme.textSecondary, fontSize: 12, lineHeight: 17 },
  priceCard: { borderRadius: 18, padding: 18, borderWidth: 1, borderColor: theme.borderGold, marginVertical: 18, overflow: 'hidden' },
  priceEyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 2.5, fontWeight: '700' },
  priceOld: { color: theme.textMuted, fontSize: 16, textDecorationLine: 'line-through', paddingBottom: 6 },
  priceBig: { color: theme.white, fontSize: 38, fontWeight: '800', lineHeight: 42 },
  priceSave: { color: theme.gold, fontSize: 12, fontWeight: '600', marginTop: 8 },
  payCard: { borderRadius: 22, padding: 24, borderWidth: 1, borderColor: theme.borderGold, alignItems: 'center', overflow: 'hidden', marginBottom: 18 },
  eyebrowGold: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  payAmt: { color: theme.white, fontSize: 60, fontWeight: '800', marginVertical: 6 },
  methodCard: { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.06)', marginBottom: 12 },
  methodTitle: { color: theme.white, fontSize: 14, fontWeight: '600' },
  methodSub: { color: theme.textSecondary, fontSize: 12, marginTop: 4, marginLeft: 30 },
  mockNote: { color: theme.gold, fontSize: 12, textAlign: 'center', marginVertical: 12, paddingHorizontal: 10, lineHeight: 18 },
  doneWrap: { alignItems: 'center', paddingTop: 30 },
  tickCircle: { width: 100, height: 100, borderRadius: 50, backgroundColor: theme.gold, alignItems: 'center', justifyContent: 'center', shadowColor: theme.gold, shadowOpacity: 0.6, shadowRadius: 16, elevation: 12 },
  doneTitle: { color: theme.white, fontSize: 28, fontFamily: 'PlayfairDisplay_600SemiBold', marginTop: 22, textAlign: 'center' },
  doneSub: { color: theme.textSecondary, fontSize: 14, marginTop: 8, textAlign: 'center' },
  regNumCard: { marginTop: 28, padding: 20, borderRadius: 16, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.06)', alignItems: 'center', alignSelf: 'stretch' },
  regLabel: { color: theme.gold, fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  regNum: { color: theme.white, fontSize: 26, fontWeight: '800', letterSpacing: 3, marginTop: 8 },
  backHome: { color: theme.gold, fontSize: 13, letterSpacing: 1, fontWeight: '600', textAlign: 'center' },
  steps: { flexDirection: 'row', alignItems: 'center', marginBottom: 22 },
  stepItem: { alignItems: 'center', gap: 4 },
  stepDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: 'center', justifyContent: 'center' },
  stepDotOn: { backgroundColor: theme.gold, borderColor: theme.gold },
  stepNum: { color: theme.textMuted, fontSize: 11, fontWeight: '700' },
  stepLbl: { color: theme.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  stepLine: { flex: 1, height: 2, backgroundColor: theme.border, marginHorizontal: 6, marginBottom: 16 },
  exTitle: { color: theme.white, fontSize: 20, fontFamily: 'PlayfairDisplay_600SemiBold', marginBottom: 12 },
  exCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: theme.raisedGold, marginBottom: 10 },
  exName: { color: theme.white, fontSize: 16, fontWeight: '700' },
}));
