export const theme = {
  bg: '#050505',
  bgPaper: '#0A0A0A',
  glass: 'rgba(20, 20, 20, 0.6)',
  gold: '#D4AF37',
  goldLight: '#F3E5AB',
  goldDark: '#996515',
  white: '#FFFFFF',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  border: 'rgba(255, 255, 255, 0.08)',
  borderGold: 'rgba(212, 175, 55, 0.35)',
  danger: '#EF4444',
  success: '#10B981',
  cardBg: '#0F0F10',
};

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

export const gradients = {
  gold: ['#F3E5AB', '#D4AF37', '#996515'] as const,
  card: ['#17150F', '#0C0C0C'] as const,
  fade: ['transparent', 'rgba(5,5,5,0.55)', 'rgba(5,5,5,0.97)'] as const,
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
