import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed, fg } from '../../src/theme';
import GoldButton from '../../src/components/GoldButton';
import { openRazorpayCheckout } from '../../src/utils/razorpay';
import OfflinePayOptions from '../../src/components/OfflinePayOptions';
import { IN_APP_PAYMENTS } from '../../src/utils/payments';

export default function Payment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // iOS app: no in-app payment; the team emails payment details. (Constant per platform, so hook order is stable.)
  if (!IN_APP_PAYMENTS) return <Redirect href={`/track/${id}`} />;
  const router = useRouter();
  const [appd, setAppd] = useState<any>(null);
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await api.get(`/applications/${id}`);
      setAppd(data);
    })();
  }, [id]);

  const showError = (title: string, msg: string) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${msg}`);
    else Alert.alert(title, msg);
  };

  const verify = async (body: any) => {
    await api.post('/payments/verify', { application_id: id, ...body });
    const { data } = await api.get(`/applications/${id}`);
    setAppd(data);
    if (Platform.OS !== 'web') {
      Alert.alert('Payment successful', 'Your application is now confirmed.', [
        { text: 'View Status', onPress: () => router.replace(`/application/${id}`) },
      ]);
    }
  };

  const pay = async () => {
    setLoading(true);
    try {
      const { data } = await api.post('/payments/create-order', { application_id: id });
      setOrder(data);
      if (data.mode === 'dev_mock') return; // developer test mode: show the simulate button
      const result = await openRazorpayCheckout(data);
      if (!result) return; // user closed checkout
      await verify(result);
    } catch (e: any) {
      showError('Payment not completed', e?.response?.data?.detail || e?.message || 'Please try again.');
    } finally { setLoading(false); }
  };

  const completeDevMock = async () => {
    setLoading(true);
    try {
      await verify({ razorpay_order_id: order.order_id });
    } catch (e: any) {
      showError('Error', e?.response?.data?.detail || 'Verification failed');
    } finally { setLoading(false); }
  };

  if (!appd) return (
    <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={theme.gold} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={styles.h1}>Payment</Text>
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <View style={styles.card}>
          <LinearGradient colors={['rgba(212,175,55,0.15)', 'rgba(212,175,55,0.02)']} style={StyleSheet.absoluteFill} />
          <Text style={styles.eyebrow}>ENTRY FEE</Text>
          <Text style={styles.amount}>₹{Math.round(appd.fee / 100)}</Text>
          <Text style={styles.subtitle}>{appd.event_title}</Text>
          <Text style={styles.applicant}>for {appd.full_name}</Text>
        </View>

        <View style={styles.summary}>
          <SumRow label="Event fee" val={`₹${Math.round(appd.fee / 100)}`} />
          <SumRow label="GST & charges" val="₹0" />
          <View style={styles.divider} />
          <SumRow label="Total" val={`₹${Math.round(appd.fee / 100)}`} bold />
        </View>

        <View style={styles.methodCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name="card" size={20} color={theme.gold} />
            <Text style={styles.methodTitle}>Razorpay Secure</Text>
          </View>
          <Text style={styles.methodSub}>UPI · Cards · Netbanking · Wallets</Text>
        </View>

        {appd.payment_status === 'paid' ? (
          <View style={styles.successCard}>
            <Ionicons name="checkmark-circle" size={28} color={theme.success} />
            <Text style={styles.successTitle}>Payment complete</Text>
            <GoldButton title="View Application" onPress={() => router.replace(`/application/${id}`)} style={{ marginTop: 12 }} />
          </View>
        ) : order?.mode === 'dev_mock' ? (
          <>
            <Text style={styles.mockNote}>
              DEVELOPER TEST MODE — the server has PAYMENTS_DEV_MOCK on. This never appears in production.
            </Text>
            <GoldButton title="Simulate Payment" onPress={completeDevMock} loading={loading} testID="complete-pay" />
          </>
        ) : (
          <GoldButton title={`Pay ₹${Math.round(appd.fee / 100)}`} onPress={pay} loading={loading} testID="proceed-pay" />
        )}

        {appd.payment_status !== 'paid' ? <OfflinePayOptions reference={`${appd.full_name}, ${appd.event_title}`} /> : null}

        <Text style={styles.legal}>Payments are processed securely by Razorpay. Alee Club never sees or stores your card, UPI or bank details. Registration fees are subject to our refund policy.</Text>
      </ScrollView>
    </View>
  );
}

function SumRow({ label, val, bold }: any) {
  return (
    <View style={styles.sumRow}>
      <Text style={[styles.sumLabel, bold && { color: theme.white, fontWeight: '700' }]}>{label}</Text>
      <Text style={[styles.sumVal, bold && { fontSize: 18 }]}>{val}</Text>
    </View>
  );
}

const styles = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: fg(0.06), alignItems: 'center', justifyContent: 'center' },
  h1: { color: theme.white, fontSize: 28, fontFamily: 'PlayfairDisplay_600SemiBold' },
  card: { borderRadius: 22, padding: 24, borderWidth: 1, borderColor: theme.borderGold, overflow: 'hidden', alignItems: 'center' },
  eyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  amount: { color: theme.white, fontSize: 64, fontWeight: '800', marginVertical: 6 },
  subtitle: { color: theme.white, fontSize: 16, fontFamily: 'PlayfairDisplay_600SemiBold', textAlign: 'center' },
  applicant: { color: theme.textSecondary, fontSize: 13, marginTop: 4 },
  summary: { marginTop: 24, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 16, backgroundColor: theme.cardBg },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 },
  sumLabel: { color: theme.textSecondary, fontSize: 14 },
  sumVal: { color: theme.white, fontSize: 14 },
  divider: { height: 1, backgroundColor: theme.border, marginVertical: 8 },
  methodCard: { marginTop: 14, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.06)' },
  methodTitle: { color: theme.white, fontSize: 14, fontWeight: '600' },
  methodSub: { color: theme.textSecondary, fontSize: 12, marginTop: 4, marginLeft: 30 },
  successCard: { alignItems: 'center', gap: 8, padding: 24, marginTop: 20, borderWidth: 1, borderColor: theme.success, backgroundColor: `${theme.success}10`, borderRadius: 16 },
  successTitle: { color: theme.success, fontSize: 16, fontWeight: '700' },
  mockNote: { color: theme.gold, fontSize: 12, textAlign: 'center', marginVertical: 12, paddingHorizontal: 20, lineHeight: 18 },
  legal: { color: theme.textMuted, fontSize: 11, textAlign: 'center', marginTop: 20 },
}));
