import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme, fonts, themed } from '../theme';

export default function SectionHeader({ eyebrow, title, action, onAction }: { eyebrow?: string; title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title}>{title}</Text>
      </View>
      {action && onAction ? (
        <TouchableOpacity onPress={onAction} style={styles.action} hitSlop={10}>
          <Text style={styles.actionTxt}>{action}</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.gold} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 14 },
  eyebrow: { color: theme.gold, fontSize: 10, letterSpacing: 3, fontWeight: '700', marginBottom: 4 },
  title: { color: theme.white, fontSize: 22, fontFamily: fonts.display },
  action: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingBottom: 4 },
  actionTxt: { color: theme.gold, fontSize: 12, fontWeight: '600' },
}));
