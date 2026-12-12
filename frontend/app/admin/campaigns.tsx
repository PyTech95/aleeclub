import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Image } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed } from '../../src/theme';
import {
  AdminScreen, Card, Field, Chips, Btn, Pill, Empty, Sheet, Toggle, Check, ImageField, Kpi, KpiRow,
  notify, confirmAsk, errMsg, toIstInput, fromIstInput, fmtIst, imgSrc, useEvents, adminStyles as a,
} from '../../src/admin/ui';

const AUDIENCES = ['all', 'participants', 'no_application', 'unpaid', 'paid', 'shortlisted', 'selected', 'event'] as const;
const AUD_LABEL: Record<string, string> = {
  all: 'EVERYONE', participants: 'ALL PARTICIPANTS', no_application: "SIGNED UP, NOT APPLIED", unpaid: 'FEE PENDING',
  paid: 'PAID APPLICANTS', shortlisted: 'SHORTLISTED', selected: 'SELECTED', event: 'ONE EVENT',
};
const LINKS: [string, string][] = [['', 'No link'], ['/(tabs)/events', 'Auditions list'], ['/(tabs)/spotlight', 'Spotlight (vote, results)'], ['/(tabs)/dashboard', 'My Journey']];
const COLOR: Record<string, string> = { scheduled: '#F59E0B', sent: '#10B981', sending: '#F59E0B', draft: '#3B82F6', cancelled: '#6B7280', failed: '#EF4444' };
const blankC = { name: '', title: '', body: '', audience: 'all', event_id: '', link: '', channels: ['inapp', 'push'], kind: 'promotion', when: 'now', schedule_at: '' };
const blankP = { title: '', subtitle: '', image_url: '', cta: 'Know more', link: '', starts_at: '', ends_at: '', active: true, order: 0 };

/** Scheduled campaigns (in-app, push, email) and home-screen banners. */
export default function Campaigns() {
  const events = useEvents();
  const [stats, setStats] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [promos, setPromos] = useState<any[]>([]);
  const [c, setC] = useState<any>({ ...blankC });
  const [preview, setPreview] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [promo, setPromo] = useState<any>(null);

  const load = async () => {
    try {
      const [st, cs, ps] = await Promise.all([api.get('/admin/engagement'), api.get('/admin/campaigns'), api.get('/admin/promos')]);
      setStats(st.data); setItems(cs.data || []); setPromos(ps.data || []);
    } catch (e) { notify('Could not load', errMsg(e)); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const body = () => ({
    name: c.name, title: c.title.trim(), body: c.body.trim(), audience: c.audience, event_id: c.event_id || null, link: c.link,
    channels: c.channels, kind: c.kind, status: 'scheduled', schedule_at: c.when === 'later' ? fromIstInput(c.schedule_at) : '',
  });
  useEffect(() => {
    if (c.audience === 'event' && !c.event_id) { setPreview(null); return; }
    const t = setTimeout(() => {
      api.post('/admin/campaigns/preview', { ...body(), title: c.title || 'x', body: c.body || 'x' }).then((r) => setPreview(r.data)).catch(() => setPreview(null));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.audience, c.event_id, c.kind]);

  const toggleCh = (ch: string) => setC((x: any) => ({ ...x, channels: x.channels.includes(ch) ? x.channels.filter((y: string) => y !== ch) : [...x.channels, ch] }));

  const submit = async () => {
    if (!c.title.trim() || !c.body.trim()) { notify('Write a title and message'); return; }
    if (!c.channels.length) { notify('Pick at least one channel'); return; }
    if (c.when === 'later' && !c.schedule_at.trim()) { notify('Pick the date and time'); return; }
    const who = preview ? `${preview.recipients} people` : 'the selected people';
    if (!(await confirmAsk(c.when === 'later' ? 'Schedule campaign?' : 'Send now?', `“${c.title.trim()}” goes to ${who}${c.when === 'later' ? ` on ${c.schedule_at} IST` : ''}.`))) return;
    setSaving(true);
    try {
      const { data } = await api.post('/admin/campaigns', body());
      notify(data.status === 'sent' ? 'Sent' : 'Scheduled', data.status === 'sent'
        ? `In-app: ${data.stats?.inapp ?? 0} · Push: ${data.stats?.push ?? 0} devices · Email: ${data.stats?.email ?? 0}`
        : `It will go out at ${fmtIst(data.schedule_at)}.`);
      setC({ ...blankC }); load();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };

  return (
    <AdminScreen eyebrow="ENGAGEMENT" title="Campaigns" onRefresh={load}>
      {stats ? (
        <KpiRow>
          <Kpi label="Phones with push" value={stats.devices} icon="phone-portrait" hint={stats.push.android || stats.push.ios ? `Push on: ${[stats.push.android && 'Android', stats.push.ios && 'iPhone'].filter(Boolean).join(' + ')}` : 'Push not set up on the server yet'} />
          <Kpi label="Scheduled" value={stats.scheduled_campaigns} icon="time" />
          <Kpi label="Live polls" value={stats.live_polls} icon="heart" tone="gold" />
          <Kpi label="Email" value={stats.email ? 'On' : 'Off'} icon="mail" hint={stats.email ? undefined : 'Add SMTP settings to send email'} />
        </KpiRow>
      ) : null}

      <Card title="New campaign" sub="Send now or schedule it. Promotions respect people who switched off offers; audition updates always go.">
        <Field label="INTERNAL NAME (OPTIONAL)" value={c.name} onChangeText={(t) => setC({ ...c, name: t })} placeholder="Delhi early-bird reminder" autoCapitalize="sentences" />
        <Text style={s.lbl}>TYPE</Text>
        <View style={{ marginBottom: 12 }}>
          <Chips options={['promotion', 'update'] as const} value={c.kind} onChange={(v) => setC({ ...c, kind: v })} labels={{ promotion: 'PROMOTION / OFFER', update: 'IMPORTANT UPDATE' }} />
        </View>
        <Text style={s.lbl}>SEND TO</Text>
        <View style={{ marginBottom: 12 }}><Chips options={AUDIENCES} value={c.audience} onChange={(v) => setC({ ...c, audience: v })} labels={AUD_LABEL} /></View>
        {c.audience === 'event' ? (
          <View style={{ marginBottom: 12 }}>
            <Chips options={events.map((e) => e.id)} value={c.event_id} onChange={(v) => setC({ ...c, event_id: v })} labels={Object.fromEntries(events.map((e) => [e.id, e.title]))} />
          </View>
        ) : null}
        <Text style={[a.muted, { marginBottom: 12 }]}>{preview ? `${preview.recipients} people · ${preview.devices} phone(s) with push turned on` : ' '}</Text>
        <Field label="TITLE" value={c.title} onChangeText={(t) => setC({ ...c, title: t })} maxLength={120} autoCapitalize="sentences" placeholder="Last 3 days for early-bird fee!" />
        <Field label="MESSAGE" value={c.body} onChangeText={(t) => setC({ ...c, body: t })} maxLength={2000} multiline autoCapitalize="sentences" />
        <Text style={s.lbl}>OPENS (WHEN TAPPED)</Text>
        <View style={{ marginBottom: 12 }}>
          <Chips options={['', ...LINKS.slice(1).map((l) => l[0]), ...events.map((e) => `/event/${e.id}`)] as any} value={c.link} onChange={(v: any) => setC({ ...c, link: v })}
            labels={{ ...Object.fromEntries(LINKS.map(([k, l]) => [k, l.toUpperCase()])), ...Object.fromEntries(events.map((e) => [`/event/${e.id}`, `EVENT: ${e.title}`])) } as any} />
        </View>
        <Text style={s.lbl}>CHANNELS</Text>
        <Check on={c.channels.includes('inapp')} onPress={() => toggleCh('inapp')} label="In-app notification" sub="Bell icon in the app and web app" />
        <Check on={c.channels.includes('push')} onPress={() => toggleCh('push')} label="Phone push notification" sub={stats && !(stats.push.android || stats.push.ios) ? 'Not set up on the server yet — nothing will be pushed' : 'Shows on the lock screen'} />
        <Check on={c.channels.includes('email')} onPress={() => toggleCh('email')} label="Email" sub={stats && !stats.email ? 'SMTP is not set up — email will be skipped' : 'Plain email to each person'} />
        <Text style={[s.lbl, { marginTop: 10 }]}>WHEN</Text>
        <View style={{ marginBottom: 12 }}><Chips options={['now', 'later'] as const} value={c.when} onChange={(v) => setC({ ...c, when: v })} labels={{ now: 'SEND NOW', later: 'SCHEDULE' }} /></View>
        {c.when === 'later' ? <Field label="SEND AT (IST)" value={c.schedule_at} onChangeText={(t) => setC({ ...c, schedule_at: t })} placeholder="2027-01-15 18:30" /> : null}
        <Btn title={c.when === 'later' ? 'Schedule campaign' : 'Send now'} icon={c.when === 'later' ? 'time' : 'send'} onPress={submit} loading={saving} disabled={!preview?.recipients} />
      </Card>

      <Text style={a.sec}>Campaigns</Text>
      {items.length === 0 ? <Empty icon="megaphone-outline" text="No campaigns yet." /> : items.map((x) => (
        <Card key={x.id}>
          <View style={[a.row, { justifyContent: 'space-between' }]}>
            <Text style={[a.strong, { flex: 1 }]} numberOfLines={1}>{x.title}</Text>
            <Pill text={x.status} color={COLOR[x.status] || theme.gold} />
          </View>
          <Text style={[a.body, { marginTop: 4 }]} numberOfLines={2}>{x.body}</Text>
          <Text style={[a.muted, { marginTop: 6 }]}>
            {AUD_LABEL[x.audience] || x.audience} · {(x.channels || []).join(', ')} · {x.status === 'sent' ? `sent ${fmtIst(x.sent_at)} · ${x.stats?.recipients ?? 0} people, ${x.stats?.push ?? 0} pushes` : x.schedule_at ? `for ${fmtIst(x.schedule_at)}` : ''}
          </Text>
          {x.status === 'scheduled' ? (
            <View style={[a.row, { marginTop: 10 }]}>
              <Btn small kind="danger" icon="close" title="Cancel" onPress={async () => { if (await confirmAsk('Cancel campaign?', x.title)) { await api.post(`/admin/campaigns/${x.id}/cancel`); load(); } }} />
            </View>
          ) : null}
        </Card>
      ))}

      <Text style={a.sec}>Home banners</Text>
      <Card sub="Boost a campaign: banners appear at the top of the app's Home screen and on the website, between the dates you choose."
        right={<Btn small icon="add" title="New banner" onPress={() => setPromo({ ...blankP })} />}>
        {promos.length === 0 ? <Text style={a.muted}>No banners yet.</Text> : promos.map((p) => (
          <View key={p.id} style={[a.row, { paddingVertical: 8 }]}>
            {p.image_url ? <Image source={{ uri: imgSrc(p.image_url) }} style={s.thumb} /> : <View style={s.thumb} />}
            <View style={{ flex: 1 }}>
              <Text style={a.strong} numberOfLines={1}>{p.title}</Text>
              <Text style={a.muted}>{p.active ? 'Active' : 'Off'}{p.starts_at ? ` · from ${fmtIst(p.starts_at)}` : ''}{p.ends_at ? ` · until ${fmtIst(p.ends_at)}` : ''}</Text>
            </View>
            <Btn small kind="ghost" title="Edit" onPress={() => setPromo({ ...blankP, ...p, starts_at: toIstInput(p.starts_at), ends_at: toIstInput(p.ends_at) })} />
          </View>
        ))}
      </Card>
      <PromoSheet value={promo} events={events} onClose={() => setPromo(null)} onSaved={load} />
    </AdminScreen>
  );
}

function PromoSheet({ value, events, onClose, onSaved }: any) {
  const [p, setP] = useState<any>(blankP);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) setP({ ...blankP, ...value }); }, [value]);
  const set = (k: string) => (v: any) => setP((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    if (!p.title.trim()) { notify('Add a title'); return; }
    setSaving(true);
    const body = { title: p.title, subtitle: p.subtitle, image_url: p.image_url, cta: p.cta, link: p.link, active: p.active, order: parseInt(String(p.order || 0), 10) || 0,
      starts_at: fromIstInput(p.starts_at), ends_at: fromIstInput(p.ends_at) };
    try {
      if (p.id) await api.put(`/admin/promos/${p.id}`, body); else await api.post('/admin/promos', body);
      onSaved(); onClose();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={!!value} onClose={onClose} title={p.id ? 'Edit banner' : 'New banner'}>
      <Field label="TITLE" value={p.title} onChangeText={set('title')} autoCapitalize="sentences" placeholder="Mumbai auditions — register now" maxLength={100} />
      <Field label="SUBTITLE" value={p.subtitle} onChangeText={set('subtitle')} autoCapitalize="sentences" maxLength={200} />
      <ImageField label="IMAGE (WIDE)" value={p.image_url} onChange={set('image_url')} aspect={[16, 9]} />
      <Field label="BUTTON TEXT" value={p.cta} onChangeText={set('cta')} maxLength={30} autoCapitalize="words" />
      <Text style={s.lbl}>LINK</Text>
      <View style={{ marginBottom: 8 }}>
        <Chips options={['', ...LINKS.slice(1).map((l) => l[0]), ...events.map((e: any) => `/event/${e.id}`)] as any} value={p.link} onChange={(v: any) => set('link')(v)}
          labels={{ ...Object.fromEntries(LINKS.map(([k, l]) => [k, l.toUpperCase()])), ...Object.fromEntries(events.map((e: any) => [`/event/${e.id}`, `EVENT: ${e.title}`])) } as any} />
      </View>
      <Field label="OR A WEBSITE LINK" value={p.link?.startsWith('https://') ? p.link : ''} onChangeText={set('link')} placeholder="https://…" />
      <Field label="SHOW FROM (IST, OPTIONAL)" value={p.starts_at} onChangeText={set('starts_at')} placeholder="2027-01-10 00:00" />
      <Field label="SHOW UNTIL (IST, OPTIONAL)" value={p.ends_at} onChangeText={set('ends_at')} placeholder="2027-01-31 23:59" />
      <Field label="ORDER" value={String(p.order ?? 0)} onChangeText={(t) => set('order')(t.replace(/\D/g, ''))} keyboardType="number-pad" />
      <Toggle label="Active" value={!!p.active} onChange={set('active')} />
      <View style={[a.row, { marginTop: 6 }]}>
        <View style={{ flex: 1 }}><Btn title="Save banner" icon="checkmark" onPress={save} loading={saving} /></View>
        {p.id ? <Btn kind="danger" icon="trash-outline" title="Delete" onPress={async () => { if (await confirmAsk('Delete banner?', p.title)) { await api.delete(`/admin/promos/${p.id}`); onSaved(); onClose(); } }} /> : null}
      </View>
    </Sheet>
  );
}

const s = themed(() => ({
  lbl: { color: theme.textSecondary, fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 6 },
  thumb: { width: 72, height: 42, borderRadius: 8, backgroundColor: theme.raisedGold },
}));
