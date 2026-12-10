import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, Alert, TextInput, Platform, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { useAuth } from '../../src/context/AuthContext';
import { theme, themed, fg, bgA, getThemeMode } from '../../src/theme';
import GoldButton from '../../src/components/GoldButton';
import ProgressBar from '../../src/components/ProgressBar';
import ThemeToggle from '../../src/components/ThemeToggle';
import AleeIdCard from '../../src/components/AleeIdCard';
import { profileProgress } from '../../src/utils/profileProgress';
import { useAppConfig } from '../../src/hooks/useAppConfig';
import { useSupportEmail } from '../../src/hooks/useSupportEmail';

export default function Profile() {
  const { user, logout, refresh } = useAuth();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [aiScore, setAiScore] = useState<any>(null);
  const [scoring, setScoring] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [latestApp, setLatestApp] = useState<any>(null);
  const cfg = useAppConfig();
  const supportEmail = useSupportEmail();

  useFocusEffect(useCallback(() => {
    // Refresh only once when the screen is focused. Do NOT include `user` in
    // the deps — otherwise every refresh() causes user state to update which
    // re-creates this callback and triggers refresh() again → infinite loop
    // and the screen flickers / redirects to root before the user can interact.
    refresh();
    api.get('/applications/mine')
      .then(({ data }) => {
        const real = (data || []).filter((a: any) => !a.is_draft).sort((a: any, b: any) => (b.created_at || '').localeCompare(a.created_at || ''));
        setLatestApp(real[0] || null);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []));
  const prog = profileProgress(user);

  const startEdit = () => {
    setForm({
      name: user?.name || '',
      phone: user?.phone || '',
      age: user?.age?.toString() || '',
      height_cm: user?.height_cm?.toString() || '',
      city: user?.city || '',
      category: user?.category || '',
      bio: user?.bio || '',
      achievements: user?.achievements || '',
      social_instagram: user?.social_instagram || '',
      social_youtube: user?.social_youtube || '',
    });
    setEditing(true);
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const payload: any = { ...form };
      if (payload.age) payload.age = parseInt(payload.age);
      else delete payload.age;
      if (payload.height_cm) payload.height_cm = parseInt(payload.height_cm);
      else delete payload.height_cm;
      await api.put('/users/me', payload);
      await refresh();
      setEditing(false);
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.detail || 'Save failed');
    } finally { setSaving(false); }
  };

  const pickImage = async (field: 'profile_photo' | 'cover_photo') => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permission required', 'We need access to your photos.'); return; }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: field === 'profile_photo' ? [1, 1] : [16, 9],
      quality: 0.6,
      base64: true,
    });
    if (!res.canceled && res.assets[0]) {
      const b64 = `data:image/jpeg;base64,${res.assets[0].base64}`;
      try {
        await api.put('/users/me', { [field]: b64 });
        await refresh();
      } catch {}
    }
  };

  const addPortfolioPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.5, base64: true, allowsMultipleSelection: false,
    });
    if (!res.canceled && res.assets[0]) {
      const b64 = `data:image/jpeg;base64,${res.assets[0].base64}`;
      const current = user?.portfolio_photos || [];
      await api.put('/users/me', { portfolio_photos: [...current, b64] });
      await refresh();
    }
  };

  const removePortfolioPhoto = async (idx: number) => {
    const current = [...(user?.portfolio_photos || [])];
    current.splice(idx, 1);
    await api.put('/users/me', { portfolio_photos: current });
    await refresh();
  };

  const runAIScore = async () => {
    setScoring(true);
    try {
      const { data } = await api.post('/ai/score-profile', { include_profile: true });
      setAiScore(data);
    } catch (e: any) {
      Alert.alert('AI Score', e?.response?.data?.detail || 'Scoring failed');
    } finally { setScoring(false); }
  };

  const doDeleteAccount = async () => {
    setDeleting(true);
    try {
      await api.delete('/users/me');
      await logout();
      router.replace('/');
    } catch (e: any) {
      const msg = e?.response?.data?.detail || 'Could not delete your account. Please try again.';
      if (Platform.OS === 'web') window.alert(msg); else Alert.alert('Delete account', msg);
    } finally { setDeleting(false); }
  };

  const confirmDeleteAccount = () => {
    const msg = 'This permanently deletes your Alee Club account, profile, photos and unpaid applications. '
      + 'Records of paid registrations are kept without your photos or contact details, as required for accounting. This cannot be undone.';
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete your account?\n\n${msg}`)) doDeleteAccount();
      return;
    }
    Alert.alert('Delete your account?', msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDeleteAccount },
    ]);
  };

  if (!user) return null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        {/* Cover */}
        <View style={styles.cover}>
          {user.cover_photo ? (
            <Image source={{ uri: user.cover_photo }} style={StyleSheet.absoluteFill} />
          ) : (
            <LinearGradient colors={getThemeMode() === 'dark' ? ['#3A2E10', '#17130A', theme.bg] : ['#E6D29C', '#F2E8CC', theme.bg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient colors={[bgA(0.2), bgA(0.9)]} style={StyleSheet.absoluteFill} />
          <SafeAreaView edges={['top']} style={styles.coverTop}>
            <TouchableOpacity onPress={() => pickImage('cover_photo')} style={styles.coverBtn} testID="edit-cover">
              <Ionicons name="image" size={14} color={theme.white} />
              <Text style={styles.coverBtnTxt}>Cover</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={async () => { await logout(); router.replace('/'); }} style={styles.coverBtn} testID="logout-btn">
              <Ionicons name="log-out-outline" size={14} color={theme.white} />
              <Text style={styles.coverBtnTxt}>Sign out</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>

        {/* Avatar */}
        <View style={styles.avatarWrap}>
          <TouchableOpacity onPress={() => pickImage('profile_photo')} testID="edit-avatar">
            {user.profile_photo ? (
              <Image source={{ uri: user.profile_photo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="person" size={42} color={theme.gold} />
              </View>
            )}
            <View style={styles.avatarEdit}><Ionicons name="camera" size={12} color="#000" /></View>
          </TouchableOpacity>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.meta}>{user.email}</Text>
          {user.city ? <Text style={styles.meta}>{user.city}{user.category ? ` · ${user.category}` : ''}</Text> : null}
          {user.role === 'admin' && (
            <TouchableOpacity style={styles.adminBtn} onPress={() => router.push('/admin')}>
              <Ionicons name="shield-checkmark" size={14} color={theme.gold} />
              <Text style={styles.adminBtnTxt}>Admin Panel</Text>
            </TouchableOpacity>
          )}
        </View>

        {!editing ? (
          <View style={styles.body}>
            <TouchableOpacity style={styles.editBtn} onPress={startEdit} testID="edit-profile-btn">
              <Ionicons name="pencil" size={14} color={theme.gold} />
              <Text style={styles.editTxt}>Edit Profile</Text>
            </TouchableOpacity>

            {/* Profile strength */}
            {prog.percent < 100 ? (
              <TouchableOpacity style={styles.progCard} onPress={startEdit} activeOpacity={0.85} testID="profile-progress">
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.progTitle}>Profile strength</Text>
                  <Text style={styles.progPct}>{prog.percent}%</Text>
                </View>
                <ProgressBar percent={prog.percent} style={{ marginTop: 10 }} />
                <View style={styles.missingRow}>
                  {prog.missing.map((m) => (
                    <View key={m} style={styles.missingChip}><Ionicons name="add" size={11} color={theme.gold} /><Text style={styles.missingTxt}>{m}</Text></View>
                  ))}
                </View>
              </TouchableOpacity>
            ) : (
              <View style={[styles.progCard, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                <Ionicons name="checkmark-circle" size={22} color={theme.success} />
                <Text style={styles.progTitle}>Your profile is complete. Judges will love it!</Text>
              </View>
            )}

            {/* Member card */}
            <View style={{ marginTop: 22 }}>
              <AleeIdCard user={user} app={latestApp} />
              <Text style={styles.idHint}>Take a screenshot to share your Alee Club member card</Text>
            </View>

            {/* AI score card (only when AI scoring is configured on the server) */}
            {cfg.ai_scoring_enabled && (
            <View style={styles.aiCard}>
              <View style={styles.aiHead}>
                <Ionicons name="sparkles" size={18} color={theme.gold} />
                <Text style={styles.aiTitle}>AI Profile Score</Text>
              </View>
              {aiScore?.score != null ? (
                <>
                  <Text style={styles.aiScoreBig}>{aiScore.score}<Text style={styles.aiScoreOf}>/100</Text></Text>
                  {aiScore.strengths ? <Text style={styles.aiLine}><Text style={styles.aiLabel}>✦ </Text>{aiScore.strengths}</Text> : null}
                  {aiScore.improve ? <Text style={styles.aiLine}><Text style={styles.aiLabel}>△ </Text>{aiScore.improve}</Text> : null}
                  {aiScore.recommended?.length ? (
                    <Text style={styles.aiLine}><Text style={styles.aiLabel}>→ </Text>Try: {aiScore.recommended.join(', ')}</Text>
                  ) : null}
                </>
              ) : (
                <Text style={styles.aiSub}>Get an AI-powered talent score with suggestions.</Text>
              )}
              <GoldButton title={aiScore ? "Re-score my profile" : "Score my profile"} onPress={runAIScore} loading={scoring} small style={{ marginTop: 12 }} testID="ai-score-btn" />
              <Text style={styles.aiNote}>Your bio, achievements, age, city and height are sent to our AI provider (Anthropic) to generate this score. Name, contact details and photos are not sent.</Text>
            </View>
            )}

            {/* About */}
            <Section title="About">
              {user.bio ? <Text style={styles.body1}>{user.bio}</Text> : <Text style={styles.mutedLine}>No bio yet. Tap Edit Profile to add one.</Text>}
            </Section>

            {/* Stats */}
            <Section title="Details">
              <View style={styles.detailGrid}>
                <Detail label="Age" val={user.age?.toString() || '—'} />
                <Detail label="Height" val={user.height_cm ? `${user.height_cm} cm` : '—'} />
                <Detail label="City" val={user.city || '—'} />
                <Detail label="Category" val={user.category || '—'} />
              </View>
            </Section>

            <Section title="Achievements">
              {user.achievements ? <Text style={styles.body1}>{user.achievements}</Text> : <Text style={styles.mutedLine}>Add your milestones.</Text>}
            </Section>

            {/* Portfolio */}
            <Section title="Portfolio" action={
              <TouchableOpacity onPress={addPortfolioPhoto} testID="add-photo-btn"><Text style={styles.actionLink}>+ Add photo</Text></TouchableOpacity>
            }>
              <View style={styles.portfolioGrid}>
                {(user.portfolio_photos || []).map((p: string, i: number) => (
                  <View key={i} style={styles.portItem}>
                    <Image source={{ uri: p }} style={StyleSheet.absoluteFill} />
                    <TouchableOpacity style={styles.portDelete} onPress={() => removePortfolioPhoto(i)}>
                      <Ionicons name="close" size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ))}
                {(user.portfolio_photos || []).length === 0 && <Text style={styles.mutedLine}>Add photos to build your portfolio.</Text>}
              </View>
            </Section>

            {/* Socials */}
            {(user.social_instagram || user.social_youtube) ? (
              <Section title="Socials">
                {user.social_instagram ? <Text style={styles.body1}>Instagram: {user.social_instagram}</Text> : null}
                {user.social_youtube ? <Text style={styles.body1}>YouTube: {user.social_youtube}</Text> : null}
              </Section>
            ) : null}

            {/* Menu */}
            <View style={styles.menu}>
              <ThemeToggle />
              {[
                { icon: 'notifications-outline', label: 'Notifications', to: '/notifications' },
                { icon: 'trophy-outline', label: 'My Journey', to: '/(tabs)/dashboard' },
                { icon: 'help-buoy-outline', label: 'Help & Contact', to: '/help' },
              ].map((m, i) => (
                <TouchableOpacity key={m.label} style={[styles.menuRow, styles.menuDiv]} onPress={() => router.push(m.to as any)} testID={`menu-${m.label}`}>
                  <Ionicons name={m.icon as any} size={18} color={theme.gold} />
                  <Text style={styles.menuTxt}>{m.label}</Text>
                  <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
                </TouchableOpacity>
              ))}
            </View>

            {/* Legal */}
            <View style={styles.legalRow}>
              <TouchableOpacity onPress={() => router.push('/privacy-policy')} testID="open-privacy" style={styles.legalLink}>
                <Text style={styles.legalTxt}>Privacy Policy</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>·</Text>
              <TouchableOpacity onPress={() => router.push('/legal/terms')} testID="open-terms" style={styles.legalLink}>
                <Text style={styles.legalTxt}>Terms & Conditions</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity onPress={() => Linking.openURL(`mailto:${supportEmail}`)} style={styles.supportRow} testID="contact-support">
              <Ionicons name="mail-outline" size={14} color={theme.textSecondary} />
              <Text style={styles.supportTxt}>Help & support: {supportEmail}</Text>
            </TouchableOpacity>

            {user.role !== 'admin' && (
              <TouchableOpacity onPress={confirmDeleteAccount} disabled={deleting} style={styles.deleteBtn} testID="delete-account-btn">
                <Ionicons name="trash-outline" size={14} color={theme.danger} />
                <Text style={styles.deleteTxt}>{deleting ? 'Deleting…' : 'Delete my account'}</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.body}>
            <Text style={styles.secTitle}>Edit Profile</Text>
            {[
              { key: 'name', label: 'Full Name' },
              { key: 'phone', label: 'Phone' },
              { key: 'age', label: 'Age', kb: 'numeric' },
              { key: 'height_cm', label: 'Height (cm)', kb: 'numeric' },
              { key: 'city', label: 'City' },
              { key: 'category', label: 'Category (e.g., miss-teen)' },
              { key: 'bio', label: 'Bio', multiline: true },
              { key: 'achievements', label: 'Achievements', multiline: true },
              { key: 'social_instagram', label: 'Instagram' },
              { key: 'social_youtube', label: 'YouTube' },
            ].map((f: any) => (
              <View key={f.key} style={{ marginBottom: 12 }}>
                <Text style={styles.label}>{f.label}</Text>
                <TextInput
                  style={[styles.input, f.multiline && { minHeight: 90, textAlignVertical: 'top' }]}
                  value={form[f.key]}
                  onChangeText={(t) => setForm({ ...form, [f.key]: t })}
                  placeholderTextColor={theme.textMuted}
                  keyboardType={f.kb || 'default'}
                  multiline={f.multiline}
                  testID={`edit-${f.key}`}
                />
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GoldButton title="Save" onPress={saveProfile} loading={saving} style={{ flex: 1 }} testID="save-profile" />
              <GoldButton title="Cancel" variant="secondary" onPress={() => setEditing(false)} style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title, children, action }: any) {
  return (
    <View style={{ marginTop: 24 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <Text style={styles.secTitle}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}
function Detail({ label, val }: any) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailVal}>{val}</Text>
    </View>
  );
}

const styles = themed(() => ({
  menu: { marginTop: 28, borderRadius: 18, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 15 },
  menuDiv: { borderTopWidth: 1, borderTopColor: theme.border },
  menuTxt: { color: theme.white, fontSize: 14, fontWeight: '600', flex: 1 },
  progCard: { marginTop: 16, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: theme.raisedGold },
  progTitle: { color: theme.white, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  progPct: { color: theme.gold, fontSize: 20, fontWeight: '800' },
  missingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  missingChip: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: theme.border },
  missingTxt: { color: theme.textSecondary, fontSize: 11 },
  idHint: { color: theme.textMuted, fontSize: 11, textAlign: 'center', marginTop: 8 },
  cover: { height: 220, width: '100%', backgroundColor: theme.raised },
  coverTop: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14 },
  coverBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: bgA(0.7), borderWidth: 1, borderColor: theme.border },
  coverBtnTxt: { color: theme.white, fontSize: 11, fontWeight: '500' },
  avatarWrap: { alignItems: 'center', marginTop: -60 },
  avatar: { width: 120, height: 120, borderRadius: 60, borderWidth: 3, borderColor: theme.gold, backgroundColor: theme.raised },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  avatarEdit: { position: 'absolute', bottom: 4, right: 4, width: 30, height: 30, borderRadius: 15, backgroundColor: theme.gold, alignItems: 'center', justifyContent: 'center' },
  name: { color: theme.white, fontSize: 24, fontFamily: 'PlayfairDisplay_600SemiBold', marginTop: 10 },
  meta: { color: theme.textSecondary, fontSize: 12, marginTop: 3 },
  adminBtn: { flexDirection: 'row', gap: 6, marginTop: 8, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.borderGold, backgroundColor: 'rgba(212,175,55,0.08)' },
  adminBtnTxt: { color: theme.gold, fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  body: { padding: 24 },
  editBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: theme.borderGold, marginTop: 16 },
  editTxt: { color: theme.gold, fontSize: 12, fontWeight: '600', letterSpacing: 1 },
  aiCard: { marginTop: 24, borderWidth: 1, borderColor: theme.borderGold, borderRadius: 18, padding: 18, backgroundColor: 'rgba(212,175,55,0.05)' },
  aiHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aiTitle: { color: theme.gold, fontSize: 12, fontWeight: '700', letterSpacing: 2 },
  aiScoreBig: { color: theme.white, fontSize: 48, fontWeight: '800', marginTop: 6 },
  aiScoreOf: { color: theme.textMuted, fontSize: 20 },
  aiSub: { color: theme.textSecondary, fontSize: 13, marginTop: 6 },
  aiLine: { color: theme.white, fontSize: 13, lineHeight: 19, marginTop: 4 },
  aiLabel: { color: theme.gold, fontWeight: '700' },
  secTitle: { color: theme.white, fontSize: 20, fontFamily: 'PlayfairDisplay_600SemiBold' },
  body1: { color: theme.textSecondary, fontSize: 14, lineHeight: 21 },
  mutedLine: { color: theme.textMuted, fontSize: 13 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  detail: { flex: 1, minWidth: '45%', padding: 14, borderWidth: 1, borderColor: theme.border, borderRadius: 14, backgroundColor: fg(0.02) },
  detailLabel: { color: theme.textMuted, fontSize: 10, letterSpacing: 1.5, fontWeight: '600' },
  detailVal: { color: theme.white, fontSize: 16, marginTop: 4, fontFamily: 'PlayfairDisplay_600SemiBold' },
  actionLink: { color: theme.gold, fontSize: 12, fontWeight: '600', letterSpacing: 1 },
  portfolioGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  portItem: { width: 100, height: 100, borderRadius: 12, overflow: 'hidden', backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.border },
  portDelete: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  label: { color: theme.textSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 1.5, marginBottom: 6 },
  input: { backgroundColor: fg(0.04), borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, color: theme.white, fontSize: 14 },
  aiNote: { color: theme.textMuted, fontSize: 10, marginTop: 10, lineHeight: 14 },
  supportRow: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 6, marginTop: 14 },
  supportTxt: { color: theme.textSecondary, fontSize: 12 },
  deleteBtn: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 6, marginTop: 18, paddingVertical: 10, paddingHorizontal: 16 },
  deleteTxt: { color: theme.danger, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  legalRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 32, paddingBottom: 8 },
  legalLink: { paddingVertical: 6, paddingHorizontal: 4 },
  legalTxt: { color: theme.gold, fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  legalDot: { color: theme.textMuted, fontSize: 12 },
}));
