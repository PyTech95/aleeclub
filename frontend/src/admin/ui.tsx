// Shared building blocks for the admin console (web + phone).
import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Switch, Modal, Platform, Alert,
  RefreshControl, ActivityIndicator, KeyboardAvoidingView, TextInputProps, StyleProp, ViewStyle, Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../api';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { theme, font, themed, fg } from '../theme';
import { ThemeIconButton } from '../components/ThemeToggle';

export const money = (paise?: number, opts: { sign?: boolean } = {}) => {
  const v = Math.round((paise || 0) / 100);
  const s = '₹' + Math.abs(v).toLocaleString('en-IN');
  return v < 0 ? '-' + s : opts.sign && v > 0 ? '+' + s : s;
};

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const errMsg = (e: any, fallback = 'Something went wrong') => {
  const d = e?.response?.data?.detail;
  if (Array.isArray(d)) return d.map((x: any) => x?.msg).filter(Boolean).join('\n') || fallback;
  return typeof d === 'string' ? d : fallback;
};

export function notify(title: string, msg = '') {
  if (Platform.OS === 'web') window.alert(msg ? `${title}\n\n${msg}` : title);
  else Alert.alert(title, msg);
}

export function confirmAsk(title: string, msg: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${msg}`));
  return new Promise((res) => Alert.alert(title, msg, [
    { text: 'Cancel', style: 'cancel', onPress: () => res(false) },
    { text: 'Yes', style: 'destructive', onPress: () => res(true) },
  ]));
}

type ScreenProps = {
  eyebrow?: string;
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  onRefresh?: () => Promise<any>;
  loading?: boolean;
  back?: boolean;
};

export function AdminScreen({ eyebrow = 'ADMIN', title, right, children, onRefresh, loading, back = true }: ScreenProps) {
  const router = useRouter();
  const [refreshing, setRefreshing] = React.useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={['top']}>
        <View style={[s.header, s.max]}>
          {back ? (
            <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin'))} style={s.backBtn} accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={22} color={theme.white} />
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={s.eyebrow}>{eyebrow}</Text>
            <Text style={s.h1} numberOfLines={1}>{title}</Text>
          </View>
          {right}
          {/* Light / dark switch, where the header has room for it (always on the Overview screen) */}
          {!right ? <ThemeIconButton /> : null}
        </View>
      </SafeAreaView>
      <ScrollView
        contentContainerStyle={[{ paddingBottom: 80 }, s.max]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? (
          <RefreshControl refreshing={refreshing} tintColor={theme.gold}
            onRefresh={async () => { setRefreshing(true); try { await onRefresh(); } finally { setRefreshing(false); } }} />
        ) : undefined}
      >
        {loading ? <ActivityIndicator color={theme.gold} style={{ marginTop: 60 }} /> : children}
      </ScrollView>
    </View>
  );
}

export function IconBtn({ icon, onPress, label, testID }: { icon: any; onPress: () => void; label?: string; testID?: string }) {
  return (
    <TouchableOpacity onPress={onPress} style={s.iconBtn} accessibilityLabel={label} testID={testID}>
      <Ionicons name={icon} size={18} color={theme.gold} />
      {label && Platform.OS === 'web' ? <Text style={s.iconBtnTxt}>{label}</Text> : null}
    </TouchableOpacity>
  );
}

export function Card({ children, style, title, sub, right }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; title?: string; sub?: string; right?: React.ReactNode }) {
  return (
    <View style={[s.card, style]}>
      {title ? (
        <View style={s.cardHead}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>{title}</Text>
            {sub ? <Text style={s.cardSub}>{sub}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Kpi({ label, value, tone = 'default', icon, hint }: { label: string; value: string | number; tone?: 'default' | 'good' | 'bad' | 'gold'; icon?: any; hint?: string }) {
  const color = tone === 'good' ? theme.success : tone === 'bad' ? theme.danger : tone === 'gold' ? theme.gold : theme.white;
  return (
    <View style={s.kpi}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon ? <Ionicons name={icon} size={14} color={theme.gold} /> : null}
        <Text style={s.kpiLabel}>{label.toUpperCase()}</Text>
      </View>
      <Text style={[s.kpiVal, { color }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {hint ? <Text style={s.kpiHint}>{hint}</Text> : null}
    </View>
  );
}

export function KpiRow({ children }: { children: React.ReactNode }) {
  return <View style={s.kpiRow}>{children}</View>;
}

export function Field({ label, hint, secure, ...rest }: TextInputProps & { label: string; hint?: string; secure?: boolean }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        placeholderTextColor={theme.textMuted}
        style={[s.input, rest.multiline && { minHeight: 80, textAlignVertical: 'top' }]}
        secureTextEntry={secure}
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
      />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <View style={s.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.toggleLabel}>{label}</Text>
        {hint ? <Text style={s.hint}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.gold, false: fg(0.2) }} thumbColor="#fff" />
    </View>
  );
}

export function Chips<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T | ''; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {options.map((o) => {
        const active = value === o;
        return (
          <TouchableOpacity key={o} onPress={() => onChange(o)} style={[s.chip, active && s.chipActive]}>
            <Text style={[s.chipTxt, active && s.chipTxtActive]}>{labels?.[o] || o.replace(/_/g, ' ').toUpperCase()}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function Btn({ title, onPress, kind = 'primary', loading, icon, disabled, small }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; loading?: boolean; icon?: any; disabled?: boolean; small?: boolean }) {
  const bg = kind === 'primary' ? theme.gold : 'transparent';
  const fg = kind === 'primary' ? '#000' : kind === 'danger' ? theme.danger : theme.gold;
  const border = kind === 'danger' ? theme.danger : theme.gold;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[s.btn, small && s.btnSmall, { backgroundColor: bg, borderColor: border }, (disabled || loading) && { opacity: 0.5 }]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 14 : 16} color={fg} /> : null}
          <Text style={[s.btnTxt, small && { fontSize: 12 }, { color: fg }]}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

export function Pill({ text, color = theme.gold }: { text: string; color?: string }) {
  return (
    <View style={[s.pill, { borderColor: color }]}>
      <Text style={[s.pillTxt, { color }]}>{text.toUpperCase()}</Text>
    </View>
  );
}

export function Empty({ icon = 'file-tray-outline', text }: { icon?: any; text: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 50, gap: 10 }}>
      <Ionicons name={icon} size={42} color={theme.textMuted} />
      <Text style={{ color: theme.textMuted, fontSize: 14, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetBackdrop}>
        <View style={s.sheet}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close"><Ionicons name="close" size={24} color={theme.white} /></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 30 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const adminStyles = themed(() => ({
  pad: { paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  muted: { color: theme.textMuted, fontSize: 12 },
  body: { color: theme.textSecondary, fontSize: 13, lineHeight: 19 },
  strong: { color: theme.white, fontSize: 15, fontWeight: '600' },
  sec: { color: theme.white, fontSize: 18, fontFamily: font.heading, marginHorizontal: 20, marginTop: 22, marginBottom: 10 },
}));

const s = themed(() => ({
  max: Platform.OS === 'web' ? { width: '100%', maxWidth: 1180, alignSelf: 'center' } : {},
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: fg(0.06), alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700' },
  h1: { color: theme.white, fontSize: 28, fontFamily: font.heading, marginTop: 2 },
  iconBtn: { height: 40, minWidth: 40, paddingHorizontal: 10, borderRadius: 20, borderWidth: 1, borderColor: theme.borderGold, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  iconBtnTxt: { color: theme.gold, fontSize: 12, fontWeight: '700' },
  card: { marginHorizontal: 20, marginBottom: 12, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  cardHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 10 },
  cardTitle: { color: theme.white, fontSize: 17, fontFamily: font.heading },
  cardSub: { color: theme.textMuted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20, marginBottom: 12 },
  kpi: { flexGrow: 1, flexBasis: 150, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, gap: 6 },
  kpiLabel: { color: theme.textMuted, fontSize: 10, letterSpacing: 1.3, fontWeight: '700' },
  kpiVal: { fontSize: 22, fontWeight: '800' },
  kpiHint: { color: theme.textMuted, fontSize: 11 },
  label: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: theme.border, backgroundColor: fg(0.03), borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: theme.white, fontSize: 15 },
  hint: { color: theme.textMuted, fontSize: 11, marginTop: 5, lineHeight: 16 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  toggleLabel: { color: theme.white, fontSize: 15 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.border },
  chipActive: { borderColor: theme.gold, backgroundColor: 'rgba(212,175,55,0.12)' },
  chipTxt: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1, fontWeight: '600' },
  chipTxtActive: { color: theme.gold, fontWeight: '700' },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 12, paddingVertical: 13, paddingHorizontal: 18 },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  btnTxt: { fontSize: 14, fontWeight: '700' },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  pillTxt: { fontSize: 9, letterSpacing: 1, fontWeight: '700' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 640, maxHeight: '92%', backgroundColor: theme.bgPaper, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: theme.borderGold, padding: 20 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sheetTitle: { color: theme.white, fontSize: 20, fontFamily: font.heading },
}));

// ---------- Date/time in Indian time (admin types "2027-01-31 18:00") ----------
export function toIstInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const ist = new Date(d.getTime() + 330 * 60000);
  return ist.toISOString().slice(0, 16).replace('T', ' ');
}

/** "2027-01-31 18:00" (IST) → "2027-01-31T18:00" (the server reads zone-less times as IST). '' stays ''. */
export function fromIstInput(v: string): string {
  const t = (v || '').trim();
  if (!t) return '';
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(t);
  if (!m) return t; // let the server explain what's wrong
  return `${m[1]}T${(m[2] || '00').padStart(2, '0')}:${m[3] || '00'}`;
}

export function fmtIst(iso?: string): string {
  const v = toIstInput(iso);
  return v ? `${v} IST` : '';
}

// ---------- Images ----------
const API_BASE = (process.env.EXPO_PUBLIC_BACKEND_URL || '').replace(/\/+$/, '');
export const imgSrc = (u?: string) => (!u ? '' : u.startsWith('/api/') ? `${API_BASE}${u}` : u);

export async function pickImage(aspect?: [number, number]): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { notify('Permission needed', 'Allow photo access to choose an image.'); return null; }
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], quality: 0.6, base64: true, allowsEditing: !!aspect, aspect,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  if (a.base64) return `data:${a.mimeType || 'image/jpeg'};base64,${a.base64}`;
  return a.uri?.startsWith('data:') ? a.uri : null;
}

export function ImageField({ label, value, onChange, aspect, round }: { label: string; value?: string; onChange: (v: string) => void; aspect?: [number, number]; round?: boolean }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {value ? (
          <Image source={{ uri: imgSrc(value) }} style={{ width: round ? 64 : 96, height: 64, borderRadius: round ? 32 : 10, backgroundColor: fg(0.05) }} />
        ) : (
          <View style={{ width: round ? 64 : 96, height: 64, borderRadius: round ? 32 : 10, backgroundColor: fg(0.05), alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="image-outline" size={22} color={theme.textMuted} />
          </View>
        )}
        <Btn small kind="ghost" icon="cloud-upload-outline" title={value ? 'Change' : 'Upload'} onPress={async () => { const v = await pickImage(aspect); if (v) onChange(v); }} />
        {value ? <Btn small kind="danger" title="Remove" onPress={() => onChange('')} /> : null}
      </View>
    </View>
  );
}

export function Check({ on, onPress, label, sub }: { on: boolean; onPress: () => void; label: string; sub?: string }) {
  return (
    <TouchableOpacity onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={20} color={theme.gold} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.white, fontSize: 14 }}>{label}</Text>
        {sub ? <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>{sub}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

/** Event picker used across the audition admin pages. */
export function useEvents() {
  const [events, setEvents] = React.useState<any[]>([]);
  React.useEffect(() => {
    api.get('/events').then((r) => setEvents(r.data || [])).catch(() => {});
  }, []);
  return events;
}
