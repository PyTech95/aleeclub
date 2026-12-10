import React from 'react';
import { View, Image, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { categoryMeta, gradients, themed } from '../theme';

/**
 * Event banner photo with a dark fade for text on top.
 * When the admin has not uploaded a banner, shows a category-coloured design instead of a black box.
 */
export default function EventBanner({ event, style, fade = true, iconSize = 120 }: { event: any; style?: StyleProp<ViewStyle>; fade?: boolean; iconSize?: number }) {
  const meta = categoryMeta(event?.category);
  const hasImg = !!event?.banner_image;
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {hasImg ? (
        <Image source={{ uri: event.banner_image }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <>
          <LinearGradient colors={meta.colors as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={[styles.ring, { width: iconSize * 2.2, height: iconSize * 2.2, borderRadius: iconSize * 1.1, top: -iconSize * 0.5, right: -iconSize * 0.6 }]} />
          <View style={[styles.ring, { width: iconSize * 1.4, height: iconSize * 1.4, borderRadius: iconSize * 0.7, top: -iconSize * 0.1, right: -iconSize * 0.2 }]} />
          <Ionicons name={meta.icon as any} size={iconSize} color="rgba(212,175,55,0.22)" style={{ position: 'absolute', top: iconSize * 0.15, right: iconSize * 0.15 }} />
        </>
      )}
      {fade && <LinearGradient colors={gradients.fade as any} locations={[0.25, 0.6, 1]} style={StyleSheet.absoluteFill} />}
    </View>
  );
}

const styles = themed(() => ({
  ring: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(212,175,55,0.14)' },
}));
