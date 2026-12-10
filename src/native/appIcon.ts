// Iconos de la tienda de leche (como los Launcher_* de Android): en iPhone son iconos alternativos de la app.
// Los genera scripts/ios-icon.mjs en el Assets.xcassets de Xcode (AppIcon = Clásico, AppIcon-<nombre> = el resto).
import { Capacitor } from '@capacitor/core'
import { AppIcon } from '@capacitor-community/app-icon'

export const ICON_IDS = ['icon_clasico', 'icon_lima', 'icon_chicle', 'icon_azul', 'icon_noche', 'icon_oro'] as const

/** Cambia el icono de la app. iOS avisa con un mensaje propio ("Has cambiado el icono…"). Devuelve false si no se puede. */
export async function setAppIcon(id: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const { value } = await AppIcon.isSupported()
    if (!value) return false
    if (id === 'icon_clasico') await AppIcon.reset({ suppressNotification: false })
    else await AppIcon.change({ name: `AppIcon-${id.replace(/^icon_/, '')}`, suppressNotification: false })
    return true
  } catch {
    return false
  }
}

/** En la web no hay iconos alternativos: la tienda puede decirlo. */
export const APP_ICONS_SUPPORTED = Capacitor.isNativePlatform()
