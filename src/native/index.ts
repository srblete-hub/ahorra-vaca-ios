// Arranque de la app nativa de iPhone: enlaces ahorravaca:// (pagos de Apple Pay desde Atajos).
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { handleWalletUrl } from './wallet'

export function setupNative() {
  if (!Capacitor.isNativePlatform()) return
  // Con la app cerrada: el enlace con el que se abrió. Con la app abierta o en segundo plano: el evento.
  App.getLaunchUrl().then((r) => { if (r?.url) handleWalletUrl(r.url) }).catch(() => {})
  App.addListener('appUrlOpen', (e) => handleWalletUrl(e.url))
}
