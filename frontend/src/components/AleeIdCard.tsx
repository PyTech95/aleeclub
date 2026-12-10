import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { theme, fonts, themed, bgA } from '../theme';
import { logoB64 } from '../logoImage';

/** Participant's Alee Club ID card. Made to look good in a screenshot for sharing. */
export default function AleeIdCard({ user, app }: { user: any; app?: any }) {
  return (
    <View style={styles.card} testID="alee-id-card">
      <LinearGradient colors={['rgba(212,175,55,0.28)', 'rgba(212,175,55,0.05)', bgA(0.6)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.head}>
        <Image source={{ uri: logoB64 }} style={styles.logo} resizeMode="contain" />
        <Text style={styles.brand}>MEMBER CARD</Text>
      </View>
      <View style={styles.body}>
        {user.profile_photo ? (
          <Image source={{ uri: user.profile_photo }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}><Ionicons name="person" size={34} color={theme.gold} /></View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{user.name || 'Star'}</Text>
          <Text style={styles.meta} numberOfLines={1}>{[user.city, user.age ? `Age ${user.age}` : ''].filter(Boolean).join(' · ') || 'Alee Club member'}</Text>
          {app ? (
            <View style={styles.regPill}>
              <Ionicons name="ribbon" size={11} color={theme.gold} />
              <Text style={styles.regTxt}>ALEE-{String(app.id).slice(0, 8).toUpperCase()}</Text>
            </View>
          ) : (
            <Text style={styles.noReg}>Not yet registered for an event</Text>
          )}
        </View>
      </View>
      <View style={styles.foot}>
        <Text style={styles.footTxt}>TALENT · FASHION · FAME</Text>
        {app ? <Text style={styles.status}>{(app.status || 'applied').replace('_', ' ').toUpperCase()}</Text> : null}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  card: { borderRadius: 22, padding: 18, borderWidth: 1, borderColor: theme.borderGold, overflow: 'hidden', backgroundColor: theme.bgPaper },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  logo: { width: 80, height: 32 },
  brand: { color: theme.gold, fontSize: 10, fontWeight: '800', letterSpacing: 3 },
  body: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: theme.gold, backgroundColor: theme.raised },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  name: { color: theme.white, fontSize: 20, fontFamily: fonts.display },
  meta: { color: theme.textSecondary, fontSize: 12, marginTop: 3 },
  regPill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.1)' },
  regTxt: { color: theme.gold, fontSize: 11, letterSpacing: 1.5, fontWeight: '700' },
  noReg: { color: theme.textMuted, fontSize: 11, marginTop: 8, fontStyle: 'italic' },
  foot: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  footTxt: { color: theme.gold, fontSize: 9, letterSpacing: 3, fontWeight: '700' },
  status: { color: theme.white, fontSize: 10, letterSpacing: 1.5, fontWeight: '700', backgroundColor: 'rgba(212,175,55,0.2)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
}));
