import React from 'react';
import { View, Text, TouchableOpacity, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fonts, themed } from '../theme';
import { assetUrl, timeLeft, formatDateTime } from '../utils/media';

/** Card for a fan-voting poll (Spotlight and Home). Always dark gold, in both themes. */
export default function PollCard({ poll, onPress }: { poll: any; onPress: () => void }) {
  const live = poll.state === 'live';
  const count = poll.candidate_count ?? (poll.candidates || []).length;
  return (
    <TouchableOpacity style={s.poll} activeOpacity={0.92} onPress={onPress} testID={`poll-${poll.id}`}>
      <LinearGradient colors={['#2A1F06', '#120D03']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={[s.livePill, !live && { backgroundColor: 'rgba(255,255,255,0.12)' }]}>
          {live ? <View style={s.liveDot} /> : null}
          <Text style={s.liveTxt}>{live ? 'VOTING LIVE' : 'OPENS SOON'}</Text>
        </View>
        {poll.ends_at && live ? <Text style={s.pollLeft}>{timeLeft(poll.ends_at)}</Text> : null}
        {!live && poll.starts_at ? <Text style={s.pollLeft}>{formatDateTime(poll.starts_at)}</Text> : null}
      </View>
      <Text style={s.pollTitle} numberOfLines={2}>{poll.title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
        {(poll.candidates || []).slice(0, 5).map((c: any, i: number) => (
          c.photo_url
            ? <Image key={c.id} source={{ uri: assetUrl(c.photo_url) }} style={[s.avatar, { marginLeft: i ? -10 : 0 }]} />
            : <View key={c.id} style={[s.avatar, s.avatarEmpty, { marginLeft: i ? -10 : 0 }]}><Text style={s.avatarTxt}>{(c.name || '?')[0]}</Text></View>
        ))}
        <Text style={s.pollCount}>{count} {count === 1 ? 'contestant' : 'contestants'}</Text>
      </View>
      <View style={s.pollCta}>
        <Text style={s.pollCtaTxt}>{poll.my_vote ? 'You voted today ✓' : live ? 'Vote free' : 'See contestants'}</Text>
        <Ionicons name="arrow-forward" size={14} color="#000" />
      </View>
    </TouchableOpacity>
  );
}

const s = themed(() => ({
  poll: { borderRadius: 22, padding: 18, overflow: 'hidden', marginBottom: 12, borderWidth: 1, borderColor: 'rgba(212,175,55,0.4)' },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#DC2626', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  liveTxt: { color: '#fff', fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  pollLeft: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '600' },
  pollTitle: { color: '#fff', fontSize: 22, fontFamily: fonts.display, marginTop: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#120D03' },
  avatarEmpty: { backgroundColor: '#D4AF37', alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#000', fontWeight: '800' },
  pollCount: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginLeft: 10 },
  pollCta: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#D4AF37', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, marginTop: 16 },
  pollCtaTxt: { color: '#000', fontSize: 13, fontWeight: '800' },
}));
