import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme, themed, fg } from '../theme';
import { useThemeMode } from '../context/ThemeContext';
import { tap } from '../utils/haptics';

/** "Appearance: Light | Dark" switch. The choice is saved on this device. */
export default function ThemeToggle() {
  const { mode, setMode } = useThemeMode();
  return (
    <View style={styles.row} testID="theme-toggle">
      <Ionicons name={mode === 'dark' ? 'moon-outline' : 'sunny-outline'} size={18} color={theme.gold} />
      <Text style={styles.label}>Appearance</Text>
      <View style={styles.seg}>
        {(['light', 'dark'] as const).map((m) => {
          const active = mode === m;
          return (
            <TouchableOpacity
              key={m}
              onPress={() => { if (!active) { tap(); setMode(m); } }}
              style={[styles.opt, active && styles.optActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              testID={`theme-${m}`}
            >
              <Ionicons name={m === 'dark' ? 'moon' : 'sunny'} size={12} color={active ? theme.onGold : theme.textSecondary} />
              <Text style={[styles.optTxt, active && styles.optTxtActive]}>{m === 'dark' ? 'Dark' : 'Light'}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/** Small round sun / moon button, for headers. */
export function ThemeIconButton({ style }: { style?: any }) {
  const { mode, toggle } = useThemeMode();
  return (
    <TouchableOpacity
      onPress={() => { tap(); toggle(); }}
      style={[styles.iconBtn, style]}
      accessibilityLabel={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      testID="theme-icon-btn"
    >
      <Ionicons name={mode === 'dark' ? 'sunny-outline' : 'moon-outline'} size={18} color={theme.gold} />
    </TouchableOpacity>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  label: { color: theme.white, fontSize: 14, fontWeight: '600', flex: 1 },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: fg(0.06), borderWidth: 1, borderColor: theme.border },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  optActive: { backgroundColor: theme.gold },
  optTxt: { color: theme.textSecondary, fontSize: 12, fontWeight: '600' },
  optTxtActive: { color: theme.onGold, fontWeight: '800' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border, backgroundColor: fg(0.04) },
}));
