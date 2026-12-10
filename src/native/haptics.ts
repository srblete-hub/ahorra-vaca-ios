// Vibración corta (como el "tick" háptico de Android): en iPhone con el motor Taptic, en Android web con vibrate.
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

export function tick(strong = false) {
  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({ style: strong ? ImpactStyle.Medium : ImpactStyle.Light }).catch(() => {})
    return
  }
  try { navigator.vibrate?.(strong ? 15 : 10) } catch { /* sin vibración */ }
}
