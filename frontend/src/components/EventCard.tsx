import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { theme, fonts, categoryMeta, themed, fg } from '../theme';
import EventBanner from './EventBanner';
import { formatDate, currentFee, deadlineLabel } from '../utils/eventInfo';
import { shareEvent } from '../utils/share';
import { tap } from '../utils/haptics';

/** Event card used on Home (carousel, compact) and the Events list (full width). */
export default function EventCard({ event, style, compact }: { event: any; style?: StyleProp<ViewStyle>; compact?: boolean }) {
  const router = useRouter();
  const meta = categoryMeta(event.category);
  const fee = currentFee(event);
  const dl = deadlineLabel(event);
  return (
    <TouchableOpacity
      activeOpacity={0.9}
      style={[styles.card, compact && styles.compact, style]}
      onPress={() => { tap(); router.push(`/event/${event.id}`); }}
      testID={`list-event-${event.id}`}
    >
      <EventBanner event={event} iconSize={compact ? 90 : 110} />
      <View style={styles.topRow}>
        <View style={styles.catPill}>
          <Ionicons name={meta.icon as any} size={10} color={theme.goldOnImage} />
          <Text style={styles.catTxt}>{meta.label.toUpperCase()}</Text>
        </View>
        {fee.earlyBird && <View style={styles.ebPill}><Text style={styles.ebTxt}>EARLY BIRD</Text></View>}
        <View style={{ flex: 1 }} />
        <TouchableOpacity hitSlop={10} onPress={() => { tap(); shareEvent(event); }} style={styles.shareBtn} accessibilityLabel="Share event">
          <Ionicons name="share-social-outline" size={16} color={theme.onImage} />
        </TouchableOpacity>
      </View>
      <View style={styles.content}>
        {dl && (
          <View style={[styles.dl, dl.urgent && styles.dlUrgent]}>
            <Ionicons name="time-outline" size={11} color={dl.urgent ? '#FCA5A5' : '#F3E5AB'} />
            <Text style={[styles.dlTxt, dl.urgent && { color: '#FCA5A5' }]}>{dl.text}</Text>
          </View>
        )}
        <Text style={[styles.title, compact && { fontSize: 20 }]} numberOfLines={2}>{event.title}</Text>
        {!compact && !!(event.subtitle || event.description) && (
          <Text style={styles.sub} numberOfLines={1}>{event.subtitle || event.description}</Text>
        )}
        <View style={styles.footer}>
          <Meta icon="location" text={event.city} />
          <Meta icon="calendar" text={formatDate(event.start_date)} />
          <View style={{ flex: 1 }} />
          {fee.rupees > 0 ? (
            <View style={styles.priceBox}>
              {fee.earlyBird && fee.regular > fee.rupees && <Text style={styles.priceOld}>₹{fee.regular}</Text>}
              <Text style={styles.price}>₹{fee.rupees}</Text>
            </View>
          ) : (
            <Text style={styles.price}>Free</Text>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

function Meta({ icon, text }: { icon: any; text?: string }) {
  if (!text) return null;
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={12} color={theme.goldOnImage} />
      <Text style={styles.metaTxt}>{text}</Text>
    </View>
  );
}

const styles = themed(() => ({
  card: { height: 250, borderRadius: 24, overflow: 'hidden', backgroundColor: theme.cardBg, borderWidth: 1, borderColor: 'rgba(212,175,55,0.18)' },
  compact: { height: 220 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 14 },
  catPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: 'rgba(212,175,55,0.35)' },
  catTxt: { color: theme.goldOnImage, fontSize: 9, fontWeight: '800', letterSpacing: 1.5 },
  ebPill: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 999, backgroundColor: theme.goldOnImage },
  ebTxt: { color: '#000', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  shareBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: fg(0.12) },
  content: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16 },
  dl: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginBottom: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(212,175,55,0.14)' },
  dlUrgent: { backgroundColor: 'rgba(239,68,68,0.18)' },
  dlTxt: { color: '#F3E5AB', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  title: { color: theme.onImage, fontSize: 22, lineHeight: 28, fontFamily: fonts.display },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 4 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaTxt: { color: theme.onImage, fontSize: 11, fontWeight: '500' },
  priceBox: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  priceOld: { color: 'rgba(255,255,255,0.55)', fontSize: 11, textDecorationLine: 'line-through' },
  price: { color: theme.goldOnImage, fontSize: 18, fontWeight: '800' },
}));
