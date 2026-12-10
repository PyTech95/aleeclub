import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { setCachedSupportEmail } from '../../src/hooks/useSupportEmail';
import { AdminScreen, Card, Field, Btn, notify, errMsg, adminStyles as a } from '../../src/admin/ui';

const KEYS = ['whatsapp_number', 'whatsapp_message', 'contact_phone', 'support_email', 'office_address', 'instagram_url', 'youtube_url', 'facebook_url'] as const;

export default function GeneralSettings() {
  const [f, setF] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get('/settings');
      setF(Object.fromEntries(KEYS.map((k) => [k, data[k] || ''])));
    } catch (e) { notify('Could not load', errMsg(e)); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const set = (k: string) => (v: string) => setF((o) => ({ ...(o || {}), [k]: v }));

  const save = async () => {
    if (!f) return;
    setSaving(true);
    try {
      const body: any = { ...f, support_email: f.support_email.trim().toLowerCase() };
      if (!body.support_email) delete body.support_email;
      const { data } = await api.put('/settings', body);
      if (data.support_email) setCachedSupportEmail(data.support_email);
      setF(Object.fromEntries(KEYS.map((k) => [k, data[k] || ''])));
      notify('Saved', 'Contact details updated in the app and website.');
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  return (
    <AdminScreen eyebrow="CONFIGURATION" title="Contact & Social" loading={!f} onRefresh={load}>
      {f ? (
        <>
          <Card title="WhatsApp" sub="The WhatsApp button in the app opens a chat with this number.">
            <Field label="WHATSAPP NUMBER (with country code)" value={f.whatsapp_number} onChangeText={set('whatsapp_number')} keyboardType="phone-pad" placeholder="919811126746" />
            <Field label="PRE-FILLED MESSAGE" value={f.whatsapp_message} onChangeText={set('whatsapp_message')} multiline autoCapitalize="sentences" />
          </Card>
          <Card title="Contact details" sub="Shown on the Help screen, Privacy Policy and Terms.">
            <Field label="PHONE" value={f.contact_phone} onChangeText={set('contact_phone')} keyboardType="phone-pad" />
            <Field label="SUPPORT EMAIL" value={f.support_email} onChangeText={set('support_email')} keyboardType="email-address" />
            <Field label="OFFICE ADDRESS" value={f.office_address} onChangeText={set('office_address')} multiline autoCapitalize="sentences" />
          </Card>
          <Card title="Social links">
            <Field label="INSTAGRAM" value={f.instagram_url} onChangeText={set('instagram_url')} placeholder="https://instagram.com/..." />
            <Field label="YOUTUBE" value={f.youtube_url} onChangeText={set('youtube_url')} placeholder="https://youtube.com/..." />
            <Field label="FACEBOOK" value={f.facebook_url} onChangeText={set('facebook_url')} placeholder="https://facebook.com/..." />
          </Card>
          <Text style={[a.muted, a.pad, { marginBottom: 12 }]}>Founder video, reality show and star achievements are in Content & Videos.</Text>
          <Card><Btn title="Save all" icon="save-outline" onPress={save} loading={saving} /></Card>
        </>
      ) : null}
    </AdminScreen>
  );
}
