import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme, fonts, categoryMeta } from '../../src/theme';
import EventCard from '../../src/components/EventCard';
import Skeleton from '../../src/components/Skeleton';
import { tap } from '../../src/utils/haptics';

const CATEGORIES = [
  { id: '', label: 'All' },
  { id: 'miss-teen', label: 'Miss Teen' },
  { id: 'mr-teen', label: 'Mr Teen' },
  { id: 'mr-india', label: 'Mr India' },
  { id: 'kids', label: 'Kids' },
  { id: 'mrs', label: 'Mrs' },
];

// Audition cities (from aleeclub.net). Tapping one filters the list.
const CITIES = ['Delhi', 'Mumbai', 'Bengaluru', 'Kolkata', 'Hyderabad', 'Pune', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Chandigarh', 'Indore', 'Patna', 'Nagpur'];

export default function Events() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string; city?: string }>();
  const [category, setCategory] = useState(params.category || '');
  const [city, setCity] = useState(params.city || '');
  const [events, setEvents] = useState<any[] | null>(null);
  useEffect(() => { if (params.category !== undefined) setCategory(params.category || ''); }, [params.category]);
  useEffect(() => { if (params.city !== undefined) setCity(params.city || ''); }, [params.city]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    const q: any = {};
    if (category) q.category = category;
    if (city) q.city = city;
    try {
      const { data } = await api.get('/events', { params: q });
      setEvents(data);
    } catch {
      setEvents((e) => e || []);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, [category, city]));

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>DISCOVER</Text>
          <Text style={styles.h1}>Events & Auditions</Text>
        </View>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={theme.textMuted} />
            <TextInput
              placeholder="Search by city..."
              placeholderTextColor={theme.textMuted}
              value={city}
              onChangeText={setCity}
              style={styles.searchInput}
              testID="city-search"
            />
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {CATEGORIES.map((c) => {
            const active = c.id === category;
            return (
              <TouchableOpacity
                key={c.id || 'all'}
                onPress={() => { tap(); setCategory(c.id); }}
                style={[styles.chip, active && styles.chipActive]}
                testID={`chip-${c.id || 'all'}`}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{c.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cityChips}>
          {CITIES.map((c) => {
            const active = city.toLowerCase() === c.toLowerCase();
            return (
              <TouchableOpacity key={c} onPress={() => { tap(); setCity(active ? '' : c); }} style={[styles.cityChip, active && styles.chipActive]}>
                <Ionicons name="location-outline" size={11} color={active ? theme.gold : theme.textMuted} />
                <Text style={[styles.cityTxt, active && styles.chipTxtActive]}>{c}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </SafeAreaView>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={theme.gold} />}
      >
        {events === null && [0, 1].map((i) => <Skeleton key={i} style={{ height: 250, borderRadius: 24, marginBottom: 16 }} />)}
        {events !== null && events.length > 0 && (
          <Text style={styles.count}>{events.length} {events.length === 1 ? 'event' : 'events'}{category ? ` · ${categoryMeta(category).label}` : ''}</Text>
        )}
        {events !== null && events.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}><Ionicons name="calendar-outline" size={30} color={theme.gold} /></View>
            <Text style={styles.emptyTitle}>No events here yet</Text>
            <Text style={styles.emptyTxt}>Try another city or category. New auditions are announced in the app.</Text>
            {(category || city) ? (
              <TouchableOpacity onPress={() => { setCategory(''); setCity(''); }} style={styles.clearBtn}>
                <Text style={styles.clearTxt}>Clear filters</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
        {(events || []).map((e) => (
          <EventCard key={e.id} event={e} style={{ marginBottom: 16 }} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 24, paddingTop: 12 },
  eyebrow: { color: theme.gold, fontSize: 11, letterSpacing: 4, fontWeight: '700' },
  h1: { color: theme.white, fontSize: 32, fontFamily: fonts.display, marginTop: 4 },
  searchRow: { paddingHorizontal: 24, marginTop: 16 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: theme.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  searchInput: { flex: 1, color: theme.white, fontSize: 14 },
  chips: { paddingHorizontal: 24, gap: 8, paddingTop: 14, paddingBottom: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: 'rgba(255,255,255,0.03)' },
  chipActive: { borderColor: theme.gold, backgroundColor: 'rgba(212,175,55,0.12)' },
  chipTxt: { color: theme.textSecondary, fontSize: 12, fontWeight: '500' },
  chipTxtActive: { color: theme.gold, fontWeight: '700' },
  cityChips: { paddingHorizontal: 24, gap: 6, paddingBottom: 8 },
  cityChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: 'transparent' },
  cityTxt: { color: theme.textMuted, fontSize: 11, fontWeight: '500' },
  count: { color: theme.textMuted, fontSize: 12, marginBottom: 12, letterSpacing: 0.5 },
  empty: { alignItems: 'center', marginTop: 50, gap: 10, paddingHorizontal: 20 },
  emptyIcon: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(212,175,55,0.1)', borderWidth: 1, borderColor: theme.borderGold },
  emptyTitle: { color: theme.white, fontSize: 20, fontFamily: fonts.display, marginTop: 6 },
  emptyTxt: { color: theme.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  clearBtn: { marginTop: 8, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: theme.borderGold },
  clearTxt: { color: theme.gold, fontSize: 12, fontWeight: '700' },
});
