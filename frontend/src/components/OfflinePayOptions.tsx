import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { theme, themed } from '../theme';

/** Other ways to pay (UPI / bank / cash) that the admin turned on in Admin → Payment Settings. */
export default function OfflinePayOptions({ reference }: { reference?: string }) {
  const [off, setOff] = useState<any>(null);
  const [wa, setWa] = useState<string>('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api.get('/config').then((r) => setOff(r.data.offline_payment || null)).catch(() => {});
    api.get('/settings').then((r) => setWa(r.data.whatsapp_number || '')).catch(() => {});
  }, []);

  if (!off || !(off.upi || off.bank || off.cash)) return null;
  const msg = encodeURIComponent(`Hi, I have paid the registration fee${reference ? ` for ${reference}` : ''}. Sharing the payment screenshot.`);

  return (
    <View style={s.wrap}>
      <TouchableOpacity style={s.head} onPress={() => setOpen(!open)} accessibilityRole="button">
        <Ionicons name="wallet-outline" size={18} color={theme.gold} />
        <Text style={s.title}>Other ways to pay</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textSecondary} />
      </TouchableOpacity>
      {open ? (
        <View style={{ gap: 12, marginTop: 12 }}>
          {off.upi ? (
            <View>
              <Text style={s.k}>UPI</Text>
              <Text style={s.v} selectable>{off.upi.id}</Text>
              {off.upi.name ? <Text style={s.sub}>{off.upi.name}</Text> : null}
            </View>
          ) : null}
          {off.bank ? (
            <View>
              <Text style={s.k}>BANK TRANSFER</Text>
              <Text style={s.v} selectable>{off.bank.account_name}</Text>
              <Text style={s.sub} selectable>A/c {off.bank.account_number} · IFSC {off.bank.ifsc}</Text>
              {off.bank.name ? <Text style={s.sub}>{off.bank.name}</Text> : null}
            </View>
          ) : null}
          {off.cash ? (
            <View>
              <Text style={s.k}>CASH</Text>
              <Text style={s.sub}>{off.cash.instructions || 'Pay at the Alee Club desk.'}</Text>
            </View>
          ) : null}
          {off.note ? <Text style={s.note}>{off.note}</Text> : null}
          {wa ? (
            <TouchableOpacity style={s.wa} onPress={() => Linking.openURL(`https://wa.me/${wa}?text=${msg}`)}>
              <Ionicons name="logo-whatsapp" size={16} color="#25D366" />
              <Text style={s.waTxt}>Send payment screenshot</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const s = themed(() => ({
  wrap: { marginTop: 16, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 16, backgroundColor: theme.cardBg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: theme.white, fontSize: 15, fontWeight: '600', flex: 1 },
  k: { color: theme.gold, fontSize: 10, letterSpacing: 2, fontWeight: '700', marginBottom: 4 },
  v: { color: theme.white, fontSize: 15, fontWeight: '600' },
  sub: { color: theme.textSecondary, fontSize: 13, marginTop: 2 },
  note: { color: theme.textMuted, fontSize: 12, lineHeight: 18 },
  wa: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderWidth: 1, borderColor: 'rgba(37,211,102,0.5)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  waTxt: { color: '#25D366', fontSize: 13, fontWeight: '700' },
}));
