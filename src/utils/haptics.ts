import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

/**
 * Subtle tactile feedback for micro-gestures (safe no-op on web/unsupported devices).
 */
export async function hapticTick(style: ImpactStyle = ImpactStyle.Light): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style });
  } catch {
    // Ignore devices without haptic motor support
  }
}
