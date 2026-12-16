// Online version of the paper "Application Form" (Miss & Mr Teen India), used for two cases:
//   mode="paid": the participant already paid the registration fee offline and now fills the form.
//   mode="new":  not registered yet; pays by UPI / Paytm first, the form needs the payment screenshot.
// Works without logging in, so the link can be sent on WhatsApp to registered participants.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity, Image, Platform, KeyboardAvoidingView, Alert, ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../api';
import { theme, themed, fg } from '../theme';
import GoldButton from '../components/GoldButton';
import { pickFormImage } from './image';
import { sharePath } from '../utils/share';

export type RegMode = 'paid' | 'new';

const MEDIA_LABELS: Record<string, string> = {
  still_modeling: 'Still modeling', tv_serials: 'T.V. serials', movies: 'Movies', ramp_modeling: 'Ramp modeling',
};
const HEARD_LABELS: Record<string, string> = {
  print_ad: 'Print ad', facebook: 'Facebook', instagram: 'Instagram', news_channel: 'News channel',
  fm_channel: 'FM channel', friends: 'Friends / family', other: 'Other',
};
const PAY_LABELS: Record<string, string> = {
  paytm: 'Paytm', gpay: 'Google Pay', phonepe: 'PhonePe', upi: 'Other UPI', bank: 'Bank transfer',
  cash: 'Cash', cheque: 'Cheque', dd: 'Demand draft', other: 'Other',
};

const notify = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
  else Alert.alert(title, msg);
};

const EMPTY = {
  full_name: '', mobile: '', dd: '', mm: '', yyyy: '', sex: '',
  address: '', city: '', pin_code: '', phone_res: '', email: '',
  school: '', branch: '', father_name: '', father_phone: '', father_occupation: '',
  mother_name: '', mother_phone: '', mother_occupation: '',
  height: '', weight: '', complexion: '', media_preference: '', media_reason: '', heard_from: '',
  cultural_activities: '', why_participate: '', audition_city: '',
  guardian_name: '', guardian_relation: '',
  payment_method: '', transaction_id: '', payment_date: '', amount_paid: '',
};
type FormState = typeof EMPTY;

function calcAge(y: number, m: number, d: number): number | null {
  if (!y || !m || !d || y < 1950 || m > 12 || d > 31) return null;
  const t = new Date();
  let a = t.getFullYear() - y;
  if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a -= 1;
  return a >= 0 && a < 100 ? a : null;
}

export default function RegForm({ mode }: { mode: RegMode }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const scroll = useRef<ScrollView>(null);
  const [cfg, setCfg] = useState<any>(null);
  const [cfgErr, setCfgErr] = useState(false);
  const [f, setF] = useState<FormState>(EMPTY);
  const [photo, setPhoto] = useState('');
  const [fullPhoto, setFullPhoto] = useState('');
  const [shot, setShot] = useState('');
  const [agree, setAgree] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<{ ref: string } | null>(null);

  useEffect(() => {
    api.get('/registration-forms/config').then((r) => setCfg(r.data)).catch(() => setCfgErr(true));
  }, []);

  const set = (k: keyof FormState) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const age = useMemo(() => calcAge(+f.yyyy, +f.mm, +f.dd), [f.dd, f.mm, f.yyyy]);
  const minor = age !== null && age < 18;
  const fee = cfg?.fee ?? 1200;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/register-form' as any));

  // The iOS app has no payments of any kind, so this form is only offered on the web and Android.
  if (Platform.OS === 'ios') {
    return (
      <Shell onBack={back}>
        <View style={s.centerBox}>
          <Ionicons name="globe-outline" size={36} color={theme.gold} />
          <Text style={s.doneTitle}>Fill this form on the web</Text>
          <Text style={s.doneSub}>The application form is available on the Alee Club website. Please open it in your browser.</Text>
        </View>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell onBack={() => router.replace('/register-form' as any)}>
        <View style={s.centerBox}>
          <View style={s.tick}><Ionicons name="checkmark" size={40} color="#000" /></View>
          <Text style={s.doneTitle}>Form submitted</Text>
          <Text style={s.doneSub}>Thank you, {f.full_name.trim().toUpperCase()}. Our team will check your payment and call you on your mobile number.</Text>
          <View style={s.refBox}>
            <Text style={s.refK}>YOUR REFERENCE NUMBER</Text>
            <Text style={s.refV} selectable>{done.ref}</Text>
          </View>
          <Text style={s.hint}>Take a screenshot of this page and keep the reference number for any questions.</Text>
          <GoldButton title="Back to home" variant="secondary" onPress={() => router.replace('/' as any)} style={{ marginTop: 20, alignSelf: 'stretch' }} />
        </View>
      </Shell>
    );
  }

  if (!cfg) {
    return (
      <Shell onBack={back}>
        <View style={s.centerBox}>
          {cfgErr ? <Text style={s.doneSub}>Could not load the form. Please check your internet and try again.</Text> : <ActivityIndicator color={theme.gold} />}
        </View>
      </Shell>
    );
  }

  if (!cfg.open) {
    return (
      <Shell onBack={back}>
        <View style={s.centerBox}>
          <Ionicons name="lock-closed-outline" size={36} color={theme.gold} />
          <Text style={s.doneTitle}>Form closed</Text>
          <Text style={s.doneSub}>Registrations through this form are closed right now. Please contact Alee Club.</Text>
        </View>
      </Shell>
    );
  }

  const check = (): string | null => {
    if (f.full_name.trim().length < 2) return 'Enter the candidate’s full name.';
    if (f.mobile.replace(/\D/g, '').length < 10) return 'Enter a valid 10-digit mobile number.';
    if (age === null) return 'Enter the date of birth (DD / MM / YYYY).';
    if (!f.sex) return 'Select sex.';
    if (f.address.trim().length < 3 || f.city.trim().length < 2) return 'Enter your address and city.';
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return 'Enter a valid email address or leave it empty.';
    if (!f.audition_city) return 'Choose your preferred city of audition.';
    if (!photo) return 'Upload your photo (passport size or any clear photo).';
    if (mode === 'new' && !shot) return 'Upload the screenshot of your registration fee payment. The form cannot be sent without it.';
    if (mode === 'paid' && !shot && !f.transaction_id.trim()) return 'Upload the payment screenshot or enter the transaction id / cheque number.';
    if (minor && (!f.guardian_name.trim() || !f.guardian_relation.trim())) return 'For participants under 18, enter the name and relationship of the parent / guardian.';
    if (!agree) return 'Please tick the declaration at the end of the form.';
    return null;
  };

  const submit = async () => {
    const err = check();
    if (err) { notify('Please complete the form', err); return; }
    setSending(true);
    try {
      const pad = (n: string) => n.padStart(2, '0');
      const { data } = await api.post('/registration-forms', {
        mode,
        ...Object.fromEntries(Object.entries(f).filter(([k]) => !['dd', 'mm', 'yyyy', 'amount_paid', 'email'].includes(k)).map(([k, v]) => [k, v.trim()])),
        full_name: f.full_name.trim().toUpperCase(),
        email: f.email.trim() || null,
        dob: `${f.yyyy}-${pad(f.mm)}-${pad(f.dd)}`,
        amount_paid: f.amount_paid ? parseInt(f.amount_paid.replace(/\D/g, ''), 10) || null : null,
        declaration: agree,
        photo, full_photo: fullPhoto, payment_screenshot: shot,
        source: Platform.OS,
      }, { timeout: 90000 });
      setDone({ ref: data.ref });
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (e: any) {
      const d = e?.response?.data?.detail;
      notify('Not submitted', Array.isArray(d) ? d.map((x: any) => x?.msg).join('\n') : d || 'Please check your internet and try again.');
    } finally { setSending(false); }
  };

  const payTo = [cfg.pay_number ? `${cfg.pay_number} (Paytm / Google Pay / PhonePe)` : '', cfg.upi_id ? `UPI: ${cfg.upi_id}` : ''].filter(Boolean);
  const row = wide ? s.row : null;

  return (
    <Shell onBack={back} scrollRef={scroll}>
      {/* Header */}
      <LinearGradient colors={['rgba(212,175,55,0.22)', 'rgba(212,175,55,0.02)']} style={s.hero}>
        <View style={s.badge}><Text style={s.badgeTxt}>{mode === 'paid' ? 'ALREADY PAID' : 'NEW REGISTRATION'}</Text></View>
        <Text style={s.eyebrow}>APPLICATION FORM</Text>
        <Text style={s.title}>{cfg.title}</Text>
        {cfg.subtitle ? <Text style={s.subtitle}>{cfg.subtitle}</Text> : null}
        <Text style={s.heroNote}>
          Fill every detail in capital letters, as on the paper form. An incomplete form will not be accepted.
          Registration fee: ₹{fee.toLocaleString('en-IN')} (non-refundable).
        </Text>
      </LinearGradient>

      {mode === 'new' ? (
        <Section n="★" title="Step 1: Pay the registration fee" icon="wallet-outline">
          <Text style={s.p}>Pay <Text style={s.b}>₹{fee.toLocaleString('en-IN')}</Text> to {cfg.pay_name || 'Alee Club'}:</Text>
          {payTo.map((t) => <Text key={t} style={s.payLine} selectable>{t}</Text>)}
          <Text style={[s.p, { marginTop: 8 }]}>Then take a screenshot of the successful payment. You must upload it below (section 17), otherwise the form cannot be submitted.</Text>
          {cfg.note ? <Text style={s.hint}>{cfg.note}</Text> : null}
        </Section>
      ) : (
        <View style={s.info}>
          <Ionicons name="information-circle-outline" size={18} color={theme.gold} />
          <Text style={[s.p, { flex: 1 }]}>You have already paid the registration fee. Fill your details below and upload the payment screenshot (or enter the transaction id / cheque number) in section 17.</Text>
        </View>
      )}

      <Section n="1" title="Candidate" icon="person-outline">
        <Input label="Full name *" value={f.full_name} onChangeText={(v) => set('full_name')(v.toUpperCase())} autoCapitalize="characters" placeholder="AS ON SCHOOL RECORDS" />
        <View style={row}>
          <Input flex label="Mobile no. *" value={f.mobile} onChangeText={set('mobile')} keyboardType="phone-pad" maxLength={14} placeholder="10-digit mobile" />
          <View style={wide ? { flex: 1 } : null}>
            <Text style={s.label}>Date of birth *</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              <TextInput style={[s.input, s.dobBox]} value={f.dd} onChangeText={(v) => set('dd')(v.replace(/\D/g, ''))} placeholder="DD" maxLength={2} keyboardType="number-pad" placeholderTextColor={theme.textMuted} />
              <TextInput style={[s.input, s.dobBox]} value={f.mm} onChangeText={(v) => set('mm')(v.replace(/\D/g, ''))} placeholder="MM" maxLength={2} keyboardType="number-pad" placeholderTextColor={theme.textMuted} />
              <TextInput style={[s.input, s.dobBox, { width: 84 }]} value={f.yyyy} onChangeText={(v) => set('yyyy')(v.replace(/\D/g, ''))} placeholder="YYYY" maxLength={4} keyboardType="number-pad" placeholderTextColor={theme.textMuted} />
              <View style={s.ageBox}><Text style={s.ageK}>AGE</Text><Text style={s.ageV}>{age ?? '–'}</Text></View>
            </View>
          </View>
        </View>
        <Text style={s.label}>Sex *</Text>
        <Chips options={['female', 'male', 'other']} labels={{ female: 'Female', male: 'Male', other: 'Other' }} value={f.sex} onChange={set('sex')} />
      </Section>

      <Section n="2–3" title="Address & contact" icon="home-outline">
        <Input label="Address *" value={f.address} onChangeText={set('address')} multiline placeholder="House no., street, area" />
        <View style={row}>
          <Input flex label="City *" value={f.city} onChangeText={set('city')} />
          <Input flex label="Pin code" value={f.pin_code} onChangeText={(v) => set('pin_code')(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} />
        </View>
        <View style={row}>
          <Input flex label="Phone (residence)" value={f.phone_res} onChangeText={set('phone_res')} keyboardType="phone-pad" />
          <Input flex label="E-mail" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" placeholder="We send the confirmation here" />
        </View>
      </Section>

      <Section n="4–8" title="School & family" icon="school-outline">
        <View style={row}>
          <Input flex label="Name of school / college" value={f.school} onChangeText={set('school')} />
          <Input flex label="Class / branch" value={f.branch} onChangeText={set('branch')} />
        </View>
        <View style={row}>
          <Input flex label="Father’s name" value={f.father_name} onChangeText={set('father_name')} />
          <Input flex label="Father’s phone" value={f.father_phone} onChangeText={set('father_phone')} keyboardType="phone-pad" />
        </View>
        <Input label="Father’s occupation (give details)" value={f.father_occupation} onChangeText={set('father_occupation')} />
        <View style={row}>
          <Input flex label="Mother’s name" value={f.mother_name} onChangeText={set('mother_name')} />
          <Input flex label="Mother’s phone" value={f.mother_phone} onChangeText={set('mother_phone')} keyboardType="phone-pad" />
        </View>
        <Input label="Mother’s occupation (give details)" value={f.mother_occupation} onChangeText={set('mother_occupation')} />
      </Section>

      <Section n="9–11" title="Physical details" icon="body-outline">
        <View style={s.row}>
          <Input flex label="Height" value={f.height} onChangeText={set('height')} placeholder={'e.g. 5\'4"'} />
          <Input flex label="Weight (kg)" value={f.weight} onChangeText={set('weight')} keyboardType="number-pad" />
          <Input flex label="Complexion" value={f.complexion} onChangeText={set('complexion')} />
        </View>
      </Section>

      <Section n="12" title="If you get an opportunity in media, which do you prefer?" icon="film-outline">
        <Chips options={cfg.media_preferences} labels={MEDIA_LABELS} value={f.media_preference} onChange={set('media_preference')} />
        <Input label="Explain why" value={f.media_reason} onChangeText={set('media_reason')} multiline />
      </Section>

      <Section n="13" title="How did you come to know about this contest?" icon="megaphone-outline">
        <Chips options={cfg.heard_from} labels={HEARD_LABELS} value={f.heard_from} onChange={set('heard_from')} />
      </Section>

      <Section n="14–15" title="About you" icon="sparkles-outline">
        <Input label="Have you ever participated in cultural activities or any kind of events? Explain" value={f.cultural_activities} onChangeText={set('cultural_activities')} multiline />
        <Input label="Why do you want to participate in Miss & Mr Teen India?" value={f.why_participate} onChangeText={set('why_participate')} multiline />
      </Section>

      <Section n="16" title="Preferred city of audition *" icon="location-outline">
        <Chips options={cfg.cities} value={f.audition_city} onChange={set('audition_city')} />
      </Section>

      <Section n="17" title="Payment details" icon="card-outline">
        <Text style={s.label}>Paid by</Text>
        <Chips options={cfg.payment_methods} labels={PAY_LABELS} value={f.payment_method} onChange={set('payment_method')} />
        <View style={row}>
          <Input flex label={mode === 'paid' ? 'Transaction id / cheque / DD no.' : 'Transaction id (UTR)'} value={f.transaction_id} onChangeText={set('transaction_id')} autoCapitalize="characters" />
          <Input flex label="Amount paid (₹)" value={f.amount_paid} onChangeText={(v) => set('amount_paid')(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={String(fee)} />
        </View>
        <Upload
          label={mode === 'new' ? 'Payment screenshot * (required)' : 'Payment screenshot'}
          hint={mode === 'new' ? 'Screenshot of the successful payment.' : 'Upload it if you have it. If not, enter the transaction id above.'}
          value={shot} onChange={setShot} icon="receipt-outline"
        />
      </Section>

      <Section n="18" title="Photographs" icon="camera-outline">
        <View style={wide ? s.row : { gap: 4 }}>
          <Upload label="Passport-size photo *" hint="A clear recent photo of the face. Any good photo works." value={photo} onChange={setPhoto} icon="person-circle-outline" portrait />
          <Upload label="Full-length photo (optional)" hint="Post-card size, full length." value={fullPhoto} onChange={setFullPhoto} icon="body-outline" portrait />
        </View>
      </Section>

      <Section n="✓" title="Declaration" icon="shield-checkmark-outline">
        <View style={row}>
          <Input flex label={`Name of the guardian${minor ? ' *' : ''}`} value={f.guardian_name} onChangeText={set('guardian_name')} />
          <Input flex label={`Relationship${minor ? ' *' : ''}`} value={f.guardian_relation} onChangeText={set('guardian_relation')} placeholder="Father / Mother / ..." />
        </View>
        <TouchableOpacity style={s.agree} onPress={() => setAgree(!agree)} accessibilityRole="checkbox" accessibilityState={{ checked: agree }}>
          <Ionicons name={agree ? 'checkbox' : 'square-outline'} size={22} color={theme.gold} />
          <Text style={[s.p, { flex: 1 }]}>
            I certify that the information given above is correct to the best of my knowledge and I completely understand
            that the registration fee I have submitted is non-refundable. In case of any disputes, the court in Delhi will
            have the jurisdiction. I have carefully read and understood the information.
            {minor ? ' (To be accepted by the parent / guardian for candidates under 18.)' : ''}
          </Text>
        </TouchableOpacity>
      </Section>

      <GoldButton title={sending ? 'Submitting…' : 'Submit application form'} onPress={submit} loading={sending} style={{ marginTop: 8 }} testID="regform-submit" />
      <Text style={[s.hint, { textAlign: 'center', marginTop: 12 }]}>Your photos and payment details are seen only by the Alee Club team.</Text>
    </Shell>
  );
}

// ---------- Small building blocks ----------
export function Shell({ children, onBack, scrollRef }: { children: React.ReactNode; onBack: () => void; scrollRef?: React.RefObject<ScrollView | null> }) {
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView ref={scrollRef as any} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
            <View style={s.inner}>
              <View style={s.topbar}>
                <TouchableOpacity onPress={onBack} style={s.back} accessibilityLabel="Back"><Ionicons name="chevron-back" size={22} color={theme.white} /></TouchableOpacity>
                <Text style={s.brand}>ALEE CLUB</Text>
                <TouchableOpacity onPress={() => sharePath('/register-form', 'Alee Club application form', 'Fill your Alee Club Miss & Mr Teen India application form here:')} style={s.back} accessibilityLabel="Share">
                  <Ionicons name="share-social-outline" size={20} color={theme.white} />
                </TouchableOpacity>
              </View>
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function Section({ n, title, icon, children }: { n: string; title: string; icon: any; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={s.cardHead}>
        <View style={s.num}><Text style={s.numTxt}>{n}</Text></View>
        <Text style={s.cardTitle}>{title}</Text>
        <Ionicons name={icon} size={18} color={theme.gold} />
      </View>
      {children}
    </View>
  );
}

function Input({ label, flex, multiline, style, ...rest }: React.ComponentProps<typeof TextInput> & { label: string; flex?: boolean }) {
  return (
    <View style={[{ marginBottom: 14 }, flex ? { flex: 1, minWidth: 140 } : null]}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        placeholderTextColor={theme.textMuted}
        multiline={multiline}
        style={[s.input, multiline ? { minHeight: 84, textAlignVertical: 'top' } : null, style]}
        {...rest}
      />
    </View>
  );
}

function Chips({ options, value, onChange, labels }: { options: string[]; value: string; onChange: (v: string) => void; labels?: Record<string, string> }) {
  return (
    <View style={s.chips}>
      {options.map((o) => {
        const on = value === o;
        return (
          <TouchableOpacity key={o} onPress={() => onChange(on ? '' : o)} style={[s.chip, on && s.chipOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
            {on ? <Ionicons name="checkmark" size={14} color={theme.gold} /> : null}
            <Text style={[s.chipTxt, on && s.chipTxtOn]}>{labels?.[o] || o}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Upload({ label, hint, value, onChange, icon, portrait }: { label: string; hint?: string; value: string; onChange: (v: string) => void; icon: any; portrait?: boolean }) {
  return (
    <View style={[{ marginBottom: 14 }, portrait ? { flex: 1 } : null]}>
      <Text style={s.label}>{label}</Text>
      <TouchableOpacity style={s.upload} onPress={async () => { const v = await pickFormImage(); if (v) onChange(v); }} accessibilityRole="button">
        {value ? (
          <Image source={{ uri: value }} style={portrait ? s.thumbP : s.thumb} resizeMode="cover" />
        ) : (
          <View style={[portrait ? s.thumbP : s.thumb, s.thumbEmpty]}><Ionicons name={icon} size={28} color={theme.gold} /></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={s.upTitle}>{value ? 'Uploaded ✓  Tap to change' : 'Tap to upload'}</Text>
          {hint ? <Text style={s.hint}>{hint}</Text> : null}
          {value ? (
            <TouchableOpacity onPress={() => onChange('')} style={{ marginTop: 6 }}><Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600' }}>Remove</Text></TouchableOpacity>
          ) : null}
        </View>
      </TouchableOpacity>
    </View>
  );
}

const s = themed(() => ({
  page: { padding: 16, paddingBottom: 60 },
  inner: { width: '100%', maxWidth: 860, alignSelf: 'center' },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: fg(0.06), alignItems: 'center', justifyContent: 'center' },
  brand: { color: theme.gold, fontSize: 12, letterSpacing: 4, fontWeight: '800' },
  hero: { borderRadius: 22, padding: 22, borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)', marginBottom: 14 },
  badge: { alignSelf: 'flex-start', backgroundColor: theme.gold, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 12 },
  badgeTxt: { color: '#000', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  eyebrow: { color: theme.gold, fontSize: 11, letterSpacing: 3, fontWeight: '700' },
  title: { color: theme.white, fontSize: 26, fontFamily: 'PlayfairDisplay_700Bold', marginTop: 6, lineHeight: 32 },
  subtitle: { color: theme.textSecondary, fontSize: 14, marginTop: 6 },
  heroNote: { color: theme.textSecondary, fontSize: 12, marginTop: 12, lineHeight: 18 },
  info: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16, backgroundColor: 'rgba(212,175,55,0.08)', borderWidth: 1, borderColor: 'rgba(212,175,55,0.3)', marginBottom: 14 },
  card: { backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 20, padding: 18, marginBottom: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  num: { minWidth: 34, height: 26, paddingHorizontal: 6, borderRadius: 13, backgroundColor: 'rgba(212,175,55,0.14)', alignItems: 'center', justifyContent: 'center' },
  numTxt: { color: theme.gold, fontSize: 11, fontWeight: '800' },
  cardTitle: { color: theme.white, fontSize: 16, fontWeight: '700', flex: 1 },
  row: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  label: { color: theme.textSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 7 },
  input: { backgroundColor: fg(0.04), borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: theme.white, fontSize: 15 },
  dobBox: { width: 62, paddingHorizontal: 10, textAlign: 'center' },
  ageBox: { width: 58, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)', alignItems: 'center', justifyContent: 'center' },
  ageK: { color: theme.gold, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  ageV: { color: theme.white, fontSize: 16, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: fg(0.03) },
  chipOn: { borderColor: theme.gold, backgroundColor: 'rgba(212,175,55,0.14)' },
  chipTxt: { color: theme.textSecondary, fontSize: 13, fontWeight: '600' },
  chipTxtOn: { color: theme.gold },
  upload: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(212,175,55,0.5)', backgroundColor: fg(0.02) },
  thumb: { width: 84, height: 84, borderRadius: 10 },
  thumbP: { width: 72, height: 92, borderRadius: 10 },
  thumbEmpty: { backgroundColor: 'rgba(212,175,55,0.08)', alignItems: 'center', justifyContent: 'center' },
  upTitle: { color: theme.white, fontSize: 14, fontWeight: '700' },
  hint: { color: theme.textMuted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  p: { color: theme.textSecondary, fontSize: 14, lineHeight: 21 },
  b: { color: theme.white, fontWeight: '800' },
  payLine: { color: theme.gold, fontSize: 17, fontWeight: '800', marginTop: 6 },
  agree: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingTop: 4 },
  centerBox: { alignItems: 'center', paddingVertical: 50, paddingHorizontal: 10, gap: 10 },
  tick: { width: 76, height: 76, borderRadius: 38, backgroundColor: theme.gold, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  doneTitle: { color: theme.white, fontSize: 26, fontFamily: 'PlayfairDisplay_700Bold', textAlign: 'center' },
  doneSub: { color: theme.textSecondary, fontSize: 15, textAlign: 'center', lineHeight: 22, maxWidth: 460 },
  refBox: { marginTop: 14, paddingVertical: 16, paddingHorizontal: 28, borderRadius: 16, borderWidth: 1, borderColor: theme.gold, alignItems: 'center' },
  refK: { color: theme.gold, fontSize: 10, letterSpacing: 2, fontWeight: '800' },
  refV: { color: theme.white, fontSize: 28, fontWeight: '800', letterSpacing: 2, marginTop: 4 },
}));
