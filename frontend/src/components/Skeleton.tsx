import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle, Platform } from 'react-native';

import { fg } from '../theme';
/** Grey pulsing placeholder shown while content loads. */
export default function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.9, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(v, { toValue: 0.4, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ backgroundColor: fg(0.07), borderRadius: 16, opacity: v }, style]} />;
}
