import React from 'react';
import { View, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { gradients } from '../theme';

export default function ProgressBar({ percent, style, height = 6 }: { percent: number; style?: StyleProp<ViewStyle>; height?: number }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }, style]}>
      <LinearGradient colors={gradients.gold as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${p}%`, height: '100%', borderRadius: height }} />
    </View>
  );
}
