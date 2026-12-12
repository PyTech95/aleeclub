import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Image } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '../../src/api';
import { theme, themed } from '../../src/theme';
import {
  AdminScreen, Card, Field, Btn, Pill, Empty, Sheet, Toggle, ImageField,
  notify, confirmAsk, errMsg, imgSrc, adminStyles as a,
} from '../../src/admin/ui';

const blank = { name: '', headline: '', achievement: '', photo_url: '', cover_url: '', body: '', video_url: '', instagram_url: '', featured: false, published: true, order: 0 };

/** Star stories: winners and alumni who made it. Shown in the app's Spotlight and on the website. */
export default function Stories() {
  const [items, setItems] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<any>(null);
  const load = async () => { try { setItems((await api.get('/admin/stories')).data); } catch (e) { notify('Could not load', errMsg(e)); setItems([]); } };
  useFocusEffect(useCallback(() => { load(); }, []));

  const importWof = async () => {
    try { const { data } = await api.post('/admin/stories/import-wall-of-fame'); notify('Imported', `${data.imported} star(s) added from the Wall of Fame. Add their stories and photos.`); load(); } catch (e) { notify('Not imported', errMsg(e)); }
  };

  return (
    <AdminScreen eyebrow="FANS" title="Star Stories" onRefresh={load} right={<Btn small icon="add" title="New story" onPress={() => setEdit({ ...blank })} />}>
      {items && items.length === 0 ? (
        <Card title="Start with your Wall of Fame" sub="Until you add stories, the app shows the past winners from Content & Videos. Import them to write a story for each.">
          <Btn kind="ghost" icon="download-outline" title="Import Wall of Fame" onPress={importWof} />
        </Card>
      ) : null}
      {items === null ? null : items.length === 0 ? <Empty icon="star-outline" text="No stories yet." /> : items.map((st) => (
        <Card key={st.id}>
          <View style={[a.row, { alignItems: 'flex-start' }]}>
            {st.photo_url ? <Image source={{ uri: imgSrc(st.photo_url) }} style={s.photo} /> : <View style={s.photo} />}
            <View style={{ flex: 1 }}>
              <Text style={a.strong}>{st.name}</Text>
              <Text style={[a.muted, { color: theme.gold }]}>{st.achievement}</Text>
              <Text style={[a.body, { marginTop: 4 }]} numberOfLines={2}>{st.headline}</Text>
              <View style={[a.row, { marginTop: 6 }]}>
                {st.featured ? <Pill text="featured" /> : null}
                {!st.published ? <Pill text="hidden" color={theme.textMuted} /> : null}
              </View>
            </View>
          </View>
          <View style={[a.row, { marginTop: 10 }]}>
            <Btn small kind="ghost" icon="create-outline" title="Edit" onPress={() => setEdit({ ...blank, ...st })} />
            <Btn small kind="danger" icon="trash-outline" title="Delete" onPress={async () => { if (await confirmAsk('Delete story?', st.name)) { await api.delete(`/admin/stories/${st.id}`); load(); } }} />
          </View>
        </Card>
      ))}
      <StorySheet value={edit} onClose={() => setEdit(null)} onSaved={load} />
    </AdminScreen>
  );
}

function StorySheet({ value, onClose, onSaved }: any) {
  const [st, setSt] = useState<any>(blank);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (value) setSt({ ...blank, ...value }); }, [value]);
  const set = (k: string) => (v: any) => setSt((x: any) => ({ ...x, [k]: v }));
  const save = async () => {
    if (!st.name.trim() || !st.headline.trim()) { notify('Add a name and a headline'); return; }
    setSaving(true);
    const body = { ...st, order: parseInt(String(st.order || 0), 10) || 0 };
    delete body.id; delete body.created_at; delete body.updated_at;
    try {
      if (st.id) await api.put(`/admin/stories/${st.id}`, body); else await api.post('/admin/stories', body);
      onSaved(); onClose();
    } catch (e) { notify('Not saved', errMsg(e)); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={!!value} onClose={onClose} title={st.id ? 'Edit story' : 'New story'}>
      <Field label="NAME" value={st.name} onChangeText={set('name')} autoCapitalize="words" />
      <Field label="ACHIEVEMENT" value={st.achievement} onChangeText={set('achievement')} autoCapitalize="words" placeholder="Miss Teen India 2024" />
      <Field label="HEADLINE" value={st.headline} onChangeText={set('headline')} autoCapitalize="sentences" placeholder="From a Delhi school stage to national TV" />
      <ImageField label="PORTRAIT PHOTO" value={st.photo_url} onChange={set('photo_url')} aspect={[4, 5]} />
      <ImageField label="WIDE COVER (OPTIONAL)" value={st.cover_url} onChange={set('cover_url')} aspect={[16, 9]} />
      <Field label="STORY" value={st.body} onChangeText={set('body')} multiline autoCapitalize="sentences" hint="Leave an empty line between paragraphs." />
      <Field label="VIDEO LINK (YOUTUBE / INSTAGRAM)" value={st.video_url} onChangeText={set('video_url')} placeholder="https://…" />
      <Field label="INSTAGRAM PROFILE" value={st.instagram_url} onChangeText={set('instagram_url')} placeholder="https://instagram.com/…" />
      <Field label="ORDER (SMALLER FIRST)" value={String(st.order ?? 0)} onChangeText={(t) => set('order')(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" />
      <Toggle label="Featured" hint="Featured stories come first in the app and on the website." value={!!st.featured} onChange={set('featured')} />
      <Toggle label="Published" value={!!st.published} onChange={set('published')} />
      <Btn title="Save story" icon="checkmark" onPress={save} loading={saving} />
    </Sheet>
  );
}

const s = themed(() => ({
  photo: { width: 64, height: 80, borderRadius: 10, backgroundColor: theme.raisedGold },
}));
