import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed } from '../../src/theme';
import { Shell } from '../../src/regform/RegForm';

/** app.aleeclub.io/register-form: choose "already paid" or "not registered yet". */
export default function RegisterFormChooser() {
  const router = useRouter();
  const [cfg, setCfg] = useState<any>(null);
  useEffect(() => { api.get('/registration-forms/config').then((r) => setCfg(r.data)).catch(() => {}); }, []);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/' as any));

  if (Platform.OS === 'ios') {
    return (
      <Shell onBack={back}>
        <Text style={s.lead}>The application form is available on the Alee Club website. Please open it in your browser.</Text>
      </Shell>
    );
  }

  return (
    <Shell onBack={back}>
      <Text style={s.eyebrow}>APPLICATION FORM</Text>
      <Text style={s.title}>{cfg?.title || 'Alee Club Miss & Mr Teen India'}</Text>
      <Text style={s.lead}>Choose one option to fill your form.</Text>

      <Option
        icon="checkmark-done-circle"
        tag="ALREADY REGISTERED"
        title="Already paid the registration amount?"
        cta="Fill your form here"
        body="You paid the fee by Paytm, Google Pay, cash or cheque. Fill the full form, upload your payment screenshot and your photo."
        onPress={() => router.push('/register-form/paid' as any)}
        primary
      />
      <Option
        icon="person-add"
        tag="NEW PARTICIPANT"
        title="Still not registered?"
        cta="Click here"
        body={`Pay the registration fee${cfg?.fee ? ` of ₹${Number(cfg.fee).toLocaleString('en-IN')}` : ''} first, then fill the form. The form needs the payment screenshot.`}
        onPress={() => router.push('/register-form/new' as any)}
      />
    </Shell>
  );
}

function Option({ icon, tag, title, cta, body, onPress, primary }: { icon: any; tag: string; title: string; cta: string; body: string; onPress: () => void; primary?: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={s.optWrap} accessibilityRole="button" testID={`regform-${primary ? 'paid' : 'new'}`}>
      <LinearGradient colors={primary ? ['rgba(212,175,55,0.28)', 'rgba(212,175,55,0.06)'] : ['rgba(212,175,55,0.08)', 'rgba(212,175,55,0.02)']} style={s.opt}>
        <View style={s.optHead}>
          <View style={s.icon}><Ionicons name={icon} size={26} color={theme.gold} /></View>
          <Text style={s.tag}>{tag}</Text>
        </View>
        <Text style={s.optTitle}>{title}</Text>
        <Text style={s.optBody}>{body}</Text>
        <View style={[s.cta, primary && s.ctaOn]}>
          <Text style={[s.ctaTxt, primary && { color: '#000' }]}>{cta}</Text>
          <Ionicons name="arrow-forward" size={16} color={primary ? '#000' : theme.gold} />
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const s = themed(() => ({
  eyebrow: { color: theme.gold, fontSize: 11, letterSpacing: 3, fontWeight: '700', marginTop: 6 },
  title: { color: theme.white, fontSize: 28, fontFamily: 'PlayfairDisplay_700Bold', marginTop: 6, lineHeight: 34 },
  lead: { color: theme.textSecondary, fontSize: 15, marginTop: 8, marginBottom: 18, lineHeight: 22 },
  optWrap: { marginBottom: 14, borderRadius: 22, overflow: 'hidden' },
  opt: { padding: 20, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)' },
  optHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(212,175,55,0.14)', alignItems: 'center', justifyContent: 'center' },
  tag: { color: theme.gold, fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  optTitle: { color: theme.white, fontSize: 21, fontFamily: 'PlayfairDisplay_700Bold', marginTop: 14 },
  optBody: { color: theme.textSecondary, fontSize: 14, lineHeight: 21, marginTop: 6 },
  cta: { marginTop: 16, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 999, borderWidth: 1, borderColor: theme.gold },
  ctaOn: { backgroundColor: theme.gold },
  ctaTxt: { color: theme.gold, fontWeight: '800', fontSize: 14 },
}));
