import React, { useCallback, useState } from 'react';
import { View, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme } from '../../src/theme';
import { AdminScreen, Card, Field, Toggle, Btn, Pill, KpiRow, Kpi, notify, confirmAsk, errMsg, adminStyles as a } from '../../src/admin/ui';

const API_BASE = (process.env.EXPO_PUBLIC_BACKEND_URL || '').replace(/\/+$/, '');

export default function PaymentSettings() {
  const [g, setG] = useState<any>(null);
  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [off, setOff] = useState<any>({});
  const [saving, setSaving] = useState<string>('');

  const load = async () => {
    try {
      const { data } = await api.get('/admin/payment-gateway');
      setG(data);
      setKeyId(data.source === 'admin' ? data.key_id : '');
      setOff(data.offline || {});
      setKeySecret(''); setWebhookSecret('');
    } catch (e) { notify('Could not load', errMsg(e)); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const save = async (what: string, body: any) => {
    setSaving(what);
    try {
      const { data } = await api.put('/admin/payment-gateway', body);
      setG(data); setOff(data.offline || {}); setKeySecret(''); setWebhookSecret('');
      if (data.source === 'admin') setKeyId(data.key_id);
      notify('Saved', 'Payment settings updated.');
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(''); }
  };

  const saveKeys = () => {
    const body: any = {};
    if (keyId.trim()) body.key_id = keyId.trim();
    if (keySecret.trim()) body.key_secret = keySecret.trim();
    if (webhookSecret.trim()) body.webhook_secret = webhookSecret.trim();
    if (!Object.keys(body).length) { notify('Nothing to save', 'Enter the keys first.'); return; }
    save('keys', body);
  };

  const test = async () => {
    setSaving('test');
    try {
      const { data } = await api.post('/admin/payment-gateway/test');
      notify('Connected', `Razorpay accepted the keys (${data.mode} mode).`);
    } catch (e) { notify('Test failed', errMsg(e)); } finally { setSaving(''); }
  };

  const clearKeys = async () => {
    if (!(await confirmAsk('Remove saved keys?', 'The app will fall back to the keys in the server .env file (if any).'))) return;
    save('clear', { clear_keys: true });
  };

  const set = (k: string) => (v: any) => setOff((o: any) => ({ ...o, [k]: v }));

  const statusColor = g?.live ? theme.success : theme.danger;
  return (
    <AdminScreen eyebrow="FINANCE" title="Payment Settings" loading={!g} onRefresh={load}>
      {g ? (
        <>
          <KpiRow>
            <Kpi label="Online payments" value={g.live ? 'Live' : g.online_enabled ? 'Not set up' : 'Turned off'} tone={g.live ? 'good' : 'bad'} icon="card" />
            <Kpi label="Razorpay mode" value={g.mode ? g.mode.toUpperCase() : '-'} tone={g.mode === 'live' ? 'good' : 'gold'} icon="flash" hint={g.mode === 'test' ? 'Test keys: no real money' : undefined} />
            <Kpi label="Keys from" value={g.source === 'admin' ? 'Admin panel' : g.source === 'server_env' ? 'Server .env' : 'Not set'} icon="key" />
          </KpiRow>

          <Card title="Online payments (Razorpay)" sub="Users pay registration fees by UPI, card or net banking inside the app." right={<Pill text={g.live ? 'active' : 'inactive'} color={statusColor} />}>
            <Toggle label="Accept online payments" value={!!g.online_enabled} onChange={(v) => save('toggle', { online_enabled: v })}
              hint="Turn off to stop new online payments (for example during maintenance)." />
          </Card>

          <Card title="Razorpay API keys" sub="Razorpay Dashboard → Account & Settings → API Keys. Secrets are stored encrypted and are never shown again.">
            <Field label="KEY ID" value={keyId} onChangeText={setKeyId} placeholder={g.source === 'server_env' ? `${g.key_id} (from server)` : 'rzp_live_xxxxxxxxxxxx'} />
            <Field label="KEY SECRET" value={keySecret} onChangeText={setKeySecret} secure
              placeholder={g.key_secret_set ? `Saved (${g.key_secret_hint}). Type to replace` : 'Paste key secret'} />
            <Field label="WEBHOOK SECRET" value={webhookSecret} onChangeText={setWebhookSecret} secure
              placeholder={g.webhook_secret_set ? 'Saved. Type to replace' : 'Paste webhook secret'}
              hint={`Webhook URL for Razorpay: ${API_BASE || 'https://api.aleeclub.online'}${g.webhook_url_path}  ·  Events: payment.captured, order.paid`} />
            <View style={[a.row, { flexWrap: 'wrap' }]}>
              <Btn title="Save keys" icon="save-outline" onPress={saveKeys} loading={saving === 'keys'} />
              <Btn title="Test connection" kind="ghost" icon="pulse-outline" onPress={test} loading={saving === 'test'} disabled={!g.key_secret_set} />
              {g.source === 'admin' ? <Btn title="Remove saved keys" kind="danger" icon="trash-outline" onPress={clearKeys} loading={saving === 'clear'} /> : null}
            </View>
            {g.updated_at ? <Text style={[a.muted, { marginTop: 12 }]}>Last changed by {g.updated_by} on {new Date(g.updated_at).toLocaleString()}</Text> : null}
          </Card>

          <Text style={a.sec}>Offline payment methods</Text>
          <Text style={[a.body, { marginHorizontal: 20, marginBottom: 12 }]}>
            Shown to users on the payment screen as another way to pay. When money arrives, record it in Fee Collection and the registration is confirmed.
          </Text>

          <Card title="UPI">
            <Toggle label="Show UPI details" value={!!off.upi_enabled} onChange={set('upi_enabled')} />
            <Field label="UPI ID" value={off.upi_id || ''} onChangeText={set('upi_id')} placeholder="aleeclub@okhdfcbank" />
            <Field label="NAME ON UPI" value={off.upi_name || ''} onChangeText={set('upi_name')} placeholder="Alee Club" autoCapitalize="words" />
          </Card>
          <Card title="Bank transfer (NEFT / IMPS)">
            <Toggle label="Show bank details" value={!!off.bank_enabled} onChange={set('bank_enabled')} />
            <Field label="ACCOUNT NAME" value={off.bank_account_name || ''} onChangeText={set('bank_account_name')} autoCapitalize="words" />
            <Field label="ACCOUNT NUMBER" value={off.bank_account_number || ''} onChangeText={set('bank_account_number')} keyboardType="number-pad" />
            <Field label="IFSC" value={off.bank_ifsc || ''} onChangeText={set('bank_ifsc')} autoCapitalize="characters" placeholder="HDFC0001234" />
            <Field label="BANK NAME" value={off.bank_name || ''} onChangeText={set('bank_name')} autoCapitalize="words" />
          </Card>
          <Card title="Cash">
            <Toggle label="Accept cash" value={!!off.cash_enabled} onChange={set('cash_enabled')} />
            <Field label="WHERE / HOW TO PAY" value={off.cash_instructions || ''} onChangeText={set('cash_instructions')} multiline placeholder="Pay at the audition desk or the Alee Club office" />
          </Card>
          <Card title="Message to users">
            <Field label="NOTE SHOWN WITH OFFLINE METHODS" value={off.offline_note || ''} onChangeText={set('offline_note')} multiline />
            <Btn title="Save offline methods" icon="save-outline" onPress={() => save('offline', { offline: off })} loading={saving === 'offline'} />
          </Card>
        </>
      ) : null}
    </AdminScreen>
  );
}
