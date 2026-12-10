// Public "Delete your account" page. Google Play requires a web link where people can ask for
// their account to be deleted even without the app installed. Put this page's URL
// (e.g. https://app.aleeclub.net/delete-account) in Play Console → Data safety.
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, Alert, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../src/api';
import { useAuth } from '../src/context/AuthContext';
import { theme } from '../src/theme';
import GoldButton from '../src/components/GoldButton';
import LuxInput from '../src/components/LuxInput';
import { useSupportEmail } from '../src/hooks/useSupportEmail';

const notify = (title: string, msg: string) => {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
  else Alert.alert(title, msg);
};

export default function DeleteAccountPage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { width } = useWindowDimensions();
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState('');
  const supportEmail = useSupportEmail();

  const deleteNow = async () => {
    const go = async () => {
      setLoading(true);
      try {
        await api.delete('/users/me');
        await logout();
        setDone('Your account has been deleted.');
      } catch (e: any) {
        notify('Could not delete', e?.response?.data?.detail || 'Please try again.');
      } finally { setLoading(false); }
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Permanently delete your Alee Club account? This cannot be undone.')) go();
    } else {
      Alert.alert('Delete account?', 'This cannot be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: go },
      ]);
    }
  };

  const sendRequest = async () => {
    if (!email.includes('@')) { notify('Email needed', 'Enter the email address of your Alee Club account.'); return; }
    setLoading(true);
    try {
      const { data } = await api.post('/account-deletion-requests', { email: email.trim(), phone: phone.trim(), reason });
      setDone(data?.message || 'Request received.');
    } catch (e: any) {
      notify('Could not send', e?.response?.data?.detail || 'Please try again later.');
    } finally { setLoading(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      <ScrollView contentContainerStyle={[styles.scroll, width >= 768 && { alignItems: 'center' }]}>
        <View style={{ width: '100%', maxWidth: 640 }}>
          <Text style={styles.eyebrow}>ALEE CLUB</Text>
          <Text style={styles.h1}>Delete your account</Text>

          <Text style={styles.p}>
            You can delete your Alee Club account and personal data at any time.
          </Text>
          <Text style={styles.h2}>What is deleted</Text>
          <Text style={styles.li}>• Your profile, photos, portfolio and ID documents</Text>
          <Text style={styles.li}>• Applications you have not paid for, and your notifications</Text>
          <Text style={styles.h2}>What is kept</Text>
          <Text style={styles.li}>• For paid registrations: the event, amount, date and transaction id, kept for accounting and tax law. Your photos and contact details are removed from these records.</Text>
          <Text style={styles.p}>Requests sent from this page are completed within 30 days. Questions: {supportEmail}</Text>

          {done ? (
            <View style={styles.doneCard}>
              <Ionicons name="checkmark-circle" size={26} color={theme.success} />
              <Text style={styles.doneTxt}>{done}</Text>
            </View>
          ) : user ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Signed in as {user.email?.endsWith('.local') ? user.name : user.email}</Text>
              <Text style={styles.p}>You can delete your account right now.</Text>
              <GoldButton title="Delete my account now" onPress={deleteNow} loading={loading} testID="delete-now" />
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Request deletion</Text>
              <Text style={styles.p}>In the app: Profile → Delete my account. No app? Send a request here:</Text>
              <LuxInput label="Account email" placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
              <LuxInput label="Phone number (optional)" placeholder="98765 43210" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
              <LuxInput label="Reason (optional)" placeholder="" value={reason} onChangeText={setReason} multiline />
              <GoldButton title="Send deletion request" onPress={sendRequest} loading={loading} testID="send-deletion-request" />
              <TouchableOpacity onPress={() => router.push('/auth/login')} style={{ marginTop: 14, alignSelf: 'center' }}>
                <Text style={styles.link}>Or sign in to delete it instantly</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { padding: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 24, paddingBottom: 80 },
  eyebrow: { color: theme.gold, fontSize: 11, letterSpacing: 4, fontWeight: '700' },
  h1: { color: theme.white, fontSize: 32, fontFamily: 'PlayfairDisplay_600SemiBold', marginTop: 8, marginBottom: 12 },
  h2: { color: theme.gold, fontSize: 14, fontWeight: '700', marginTop: 16, marginBottom: 6 },
  p: { color: theme.textSecondary, fontSize: 14, lineHeight: 21, marginVertical: 6 },
  li: { color: theme.textSecondary, fontSize: 14, lineHeight: 21, marginLeft: 4 },
  card: { marginTop: 24, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.05)' },
  cardTitle: { color: theme.white, fontSize: 16, fontWeight: '700' },
  link: { color: theme.gold, fontSize: 13, fontWeight: '600' },
  doneCard: { marginTop: 24, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: theme.success, flexDirection: 'row', gap: 10, alignItems: 'center' },
  doneTxt: { color: theme.white, fontSize: 14, flex: 1 },
});
