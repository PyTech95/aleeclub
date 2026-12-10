// How complete the participant's profile is. Shown on Home and Profile as a meter with the missing items.

const FIELDS: { key: string; label: string; check: (u: any) => boolean }[] = [
  { key: 'profile_photo', label: 'Profile photo', check: (u) => !!u?.profile_photo },
  { key: 'phone', label: 'Phone number', check: (u) => !!u?.phone },
  { key: 'age', label: 'Age', check: (u) => !!u?.age },
  { key: 'city', label: 'City', check: (u) => !!u?.city },
  { key: 'height_cm', label: 'Height', check: (u) => !!u?.height_cm },
  { key: 'bio', label: 'About you', check: (u) => !!(u?.bio || '').trim() },
  { key: 'achievements', label: 'Achievements', check: (u) => !!(u?.achievements || '').trim() },
  { key: 'portfolio', label: 'Portfolio photos', check: (u) => (u?.portfolio_photos || []).length > 0 },
];

export function profileProgress(user: any): { percent: number; missing: string[] } {
  if (!user) return { percent: 0, missing: [] };
  const missing = FIELDS.filter((f) => !f.check(user)).map((f) => f.label);
  const percent = Math.round(((FIELDS.length - missing.length) / FIELDS.length) * 100);
  return { percent, missing };
}
