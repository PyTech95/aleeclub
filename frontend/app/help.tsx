import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, LayoutAnimation, Platform, UIManager } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { theme, fonts, themed } from '../src/theme';
import { useSiteSettings } from '../src/hooks/useSiteSettings';
import { useSupportEmail } from '../src/hooks/useSupportEmail';
import { openUrl } from '../src/utils/share';
import { tap } from '../src/utils/haptics';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// Audition cities listed on aleeclub.net
const CITIES = ['Ahmedabad', 'Bengaluru', 'Chandigarh', 'Delhi', 'Hyderabad', 'Indore', 'Jaipur', 'Kolkata', 'Lucknow', 'Mumbai', 'Nagpur', 'Patna', 'Pune'];

const FAQ = [
  { q: 'Who can take part?', a: 'Each event page shows its age range and who can apply. Teen events are for teenagers, Kids events are registered by a parent or guardian, and Mrs India is for married women.' },
  { q: 'How do I apply?', a: 'Open an event, tap Apply now, fill in your details, add your photos and pay the entry fee. You can save a draft and finish later.' },
  { q: 'What if I am under 18?', a: 'A parent or guardian must give consent and share their name and phone number in the application form. For Kids events, the parent or guardian fills the form.' },
  { q: 'How do I know if I am shortlisted?', a: 'Every status change appears in My Journey and as a notification in the app. Tap the bell on the Home screen to see all updates.' },
  { q: 'How do I pay, and is the fee refundable?', a: 'You can pay securely by UPI, card or net banking inside the app. Fees are non-refundable once an application is submitted, except as described in the Terms & Conditions.' },
  { q: 'Where do I get my certificate?', a: 'Once your participation is confirmed, your certificate appears in My Journey → Certificates, where you can download or share it.' },
  { q: 'How do I delete my account?', a: 'Go to Profile and tap Delete my account at the bottom. You can also request deletion from the web page linked in the Privacy Policy.' },
];

export default function Help() {
  const router = useRouter();
  const { settings } = useSiteSettings();
  const email = useSupportEmail();
  const [open, setOpen] = useState<number | null>(0);

  const wa = settings.whatsapp_number
    ? `https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(settings.whatsapp_message || 'Hi, I want to know more about Alee Club.')}`
    : '';
  const phone = settings.whatsapp_number ? `+${settings.whatsapp_number.replace(/^\+/, '')}` : '';

  const toggle = (i: number) => {
    tap();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen(open === i ? null : i);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))} style={styles.back} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={styles.h1}>Help & Contact</Text>
          <View style={{ width: 40 }} />
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <Text style={styles.lead}>We’re here to help with auditions, payments and your application.</Text>

        <View style={styles.contactGrid}>
          {!!wa && <Contact icon="logo-whatsapp" color="#25D366" label="WhatsApp" sub="Quick replies" onPress={() => openUrl(wa)} testID="help-whatsapp" />}
          {!!phone && <Contact icon="call" color={theme.gold} label="Call us" sub={phone} onPress={() => openUrl(`tel:${phone}`)} testID="help-call" />}
          <Contact icon="mail" color="#60A5FA" label="Email" sub={email} onPress={() => openUrl(`mailto:${email}`)} testID="help-email" />
        </View>

        <Text style={styles.sec}>Frequently asked questions</Text>
        {FAQ.map((f, i) => (
          <TouchableOpacity key={f.q} style={[styles.faq, open === i && styles.faqOpen]} onPress={() => toggle(i)} activeOpacity={0.85}>
            <View style={styles.faqHead}>
              <Text style={styles.faqQ}>{f.q}</Text>
              <Ionicons name={open === i ? 'remove' : 'add'} size={18} color={theme.gold} />
            </View>
            {open === i && <Text style={styles.faqA}>{f.a}</Text>}
          </TouchableOpacity>
        ))}

        <Text style={styles.sec}>Audition cities</Text>
        <View style={styles.cities}>
          {CITIES.map((c) => (
            <TouchableOpacity key={c} style={styles.city} onPress={() => router.push({ pathname: '/(tabs)/events', params: { city: c } })}>
              <Ionicons name="location-outline" size={12} color={theme.gold} />
              <Text style={styles.cityTxt}>{c}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.links}>
          <TouchableOpacity onPress={() => router.push('/legal/terms')}><Text style={styles.link}>Terms & Conditions</Text></TouchableOpacity>
          <Text style={styles.dot}>·</Text>
          <TouchableOpacity onPress={() => router.push('/privacy-policy')}><Text style={styles.link}>Privacy Policy</Text></TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

function Contact({ icon, color, label, sub, onPress, testID }: any) {
  return (
    <TouchableOpacity style={styles.contact} onPress={() => { tap(); onPress(); }} testID={testID}>
      <View style={[styles.cIcon, { backgroundColor: `${color}1F` }]}><Ionicons name={icon} size={22} color={color} /></View>
      <Text style={styles.cLabel}>{label}</Text>
      <Text style={styles.cSub} numberOfLines={1}>{sub}</Text>
    </TouchableOpacity>
  );
}

const styles = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border },
  h1: { color: theme.white, fontSize: 22, fontFamily: fonts.display },
  lead: { color: theme.textSecondary, fontSize: 14, lineHeight: 20 },
  contactGrid: { flexDirection: 'row', gap: 10, marginTop: 16 },
  contact: { flex: 1, alignItems: 'center', padding: 14, borderRadius: 18, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, gap: 6 },
  cIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  cLabel: { color: theme.white, fontSize: 13, fontWeight: '700' },
  cSub: { color: theme.textMuted, fontSize: 10, maxWidth: '100%' },
  sec: { color: theme.white, fontSize: 20, fontFamily: fonts.display, marginTop: 30, marginBottom: 12 },
  faq: { borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, padding: 14, marginBottom: 8 },
  faqOpen: { borderColor: theme.borderGold },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  faqQ: { color: theme.white, fontSize: 14, fontWeight: '600', flex: 1 },
  faqA: { color: theme.textSecondary, fontSize: 13, lineHeight: 20, marginTop: 8 },
  cities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.06)' },
  cityTxt: { color: theme.white, fontSize: 12 },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 34 },
  link: { color: theme.gold, fontSize: 12 },
  dot: { color: theme.textMuted },
}));
