import { Platform, StyleSheet } from 'react-native';

export type ThemeMode = 'light' | 'dark';

const DARK = {
  bg: '#050505',
  bgPaper: '#0A0A0A',
  glass: 'rgba(20, 20, 20, 0.6)',
  gold: '#D4AF37',
  goldLight: '#F3E5AB',
  goldDark: '#996515',
  /** Main text colour (white in dark mode, near-black in light mode). */
  white: '#FFFFFF',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  border: 'rgba(255, 255, 255, 0.08)',
  borderGold: 'rgba(212, 175, 55, 0.35)',
  danger: '#EF4444',
  success: '#10B981',
  cardBg: '#0F0F10',
  /** Slightly raised card / tile background. */
  raised: '#111111',
  /** Warm gold-tinted card background. */
  raisedGold: '#100E08',
  /** Colour for text and icons that sit on a photo or dark banner. Always white. */
  onImage: '#FFFFFF',
  /** Gold for use on photos and dark banners. Same in both themes. */
  goldOnImage: '#D4AF37',
  /** Text on a gold button. Always black. */
  onGold: '#000000',
  tabBar: 'rgba(5,5,5,0.92)',
  statusBar: 'light' as 'light' | 'dark',
};

const LIGHT: typeof DARK = {
  bg: '#FAF7F0',
  bgPaper: '#FFFFFF',
  glass: 'rgba(255, 255, 255, 0.7)',
  gold: '#A67C12',
  goldLight: '#7A5A0C',
  goldDark: '#6B4E0A',
  white: '#1A1712',
  textSecondary: '#57534E',
  textMuted: '#8A847A',
  border: 'rgba(0, 0, 0, 0.09)',
  borderGold: 'rgba(166, 124, 18, 0.35)',
  danger: '#DC2626',
  success: '#059669',
  cardBg: '#FFFFFF',
  raised: '#FFFFFF',
  raisedGold: '#FFF8E6',
  onImage: '#FFFFFF',
  goldOnImage: '#D4AF37',
  onGold: '#000000',
  tabBar: 'rgba(255,255,255,0.96)',
  statusBar: 'dark',
};

/**
 * Current colours. This object is updated in place when the user switches theme (see setThemeMode),
 * so always read `theme.x` at render time or inside a `themed(() => ...)` style sheet.
 */
export const theme = { ...DARK };

let currentMode: ThemeMode = 'dark';
export function getThemeMode(): ThemeMode {
  return currentMode;
}

/** Foreground tint: white in dark mode, black in light mode, at the given opacity. For subtle fills and lines. */
export function fg(alpha: number): string {
  return currentMode === 'dark' ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 0.8})`;
}

/** Page background colour at the given opacity (for fades over content). */
export function bgA(alpha: number): string {
  return currentMode === 'dark' ? `rgba(5,5,5,${alpha})` : `rgba(250,247,240,${alpha})`;
}

type Sheet = { build: () => Record<string, any>; obj: Record<string, any> };
const sheets: Sheet[] = [];

/**
 * Like StyleSheet.create, but rebuilt when the theme changes.
 * Write styles as `const styles = themed(() => ({ ... }))` and read colours from `theme` inside.
 */
export function themed<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(build: () => T & StyleSheet.NamedStyles<any>): T {
  const obj = build() as Record<string, any>;
  sheets.push({ build, obj });
  return obj as T;
}

/** Switch every colour and style sheet to the given mode. Screens must re-render afterwards. */
export function setThemeMode(mode: ThemeMode) {
  currentMode = mode;
  Object.assign(theme, mode === 'dark' ? DARK : LIGHT);
  for (const s of sheets) {
    const next = s.build();
    for (const k of Object.keys(next)) s.obj[k] = next[k];
  }
  if (Platform.OS === 'web') {
    try {
      const d = (globalThis as any).document;
      if (d?.body) d.body.style.backgroundColor = theme.bg;
      d?.documentElement && (d.documentElement.style.colorScheme = mode);
    } catch {}
  }
}

export const font = {
  heading: 'PlayfairDisplay_600SemiBold',
  body: 'System',
};

export const shadow = {
  gold: {
    shadowColor: '#D4AF37',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 15,
    elevation: 8,
  },
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 6,
  },
};

// Display font (loaded in app/_layout.tsx). Falls back to the system serif until loaded.
export const fonts = {
  display: 'PlayfairDisplay_700Bold',
  displaySemi: 'PlayfairDisplay_600SemiBold',
  displayItalic: 'PlayfairDisplay_700Bold_Italic',
};

export const gradients: { gold: readonly string[]; card: readonly string[]; fade: readonly string[] } = {
  gold: ['#F3E5AB', '#D4AF37', '#996515'] as const,
  card: ['#17150F', '#0C0C0C'] as const,
  /** Dark fade over photos so white text stays readable (same in both themes). */
  fade: ['transparent', 'rgba(5,5,5,0.55)', 'rgba(5,5,5,0.97)'] as readonly string[],
};

/** Look and label for each event category. Used when an event has no banner photo. */
export const CATEGORY_META: Record<string, { label: string; icon: string; colors: readonly [string, string, string] }> = {
  'miss-teen': { label: 'Miss Teen', icon: 'diamond', colors: ['#5B1A3A', '#2A0E1E', '#0B0507'] },
  'mr-teen': { label: 'Mr Teen', icon: 'shield', colors: ['#14305A', '#0B1A33', '#05070B'] },
  'mr-india': { label: 'Mr India', icon: 'medal', colors: ['#1E3D36', '#0E1F1B', '#050807'] },
  kids: { label: 'Kids', icon: 'happy', colors: ['#5A3A10', '#2E1D08', '#0B0703'] },
  mrs: { label: 'Mrs', icon: 'rose', colors: ['#47205A', '#221030', '#08050B'] },
};

export function categoryMeta(cat?: string) {
  return CATEGORY_META[cat || ''] || { label: (cat || 'Event').replace(/-/g, ' '), icon: 'star', colors: ['#3A2F12', '#1A150A', '#070604'] as const };
}
