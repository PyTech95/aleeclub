import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/** Light tap feedback on phones. Does nothing on the web. */
export function tap() {
  if (Platform.OS === 'web') return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
