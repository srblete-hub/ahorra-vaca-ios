// Guardado nativo en el iPhone: un archivo en Application Support de la app (entra en la copia de iCloud
// y iOS no lo borra por falta de espacio, a diferencia del localStorage del navegador interno).
// localStorage se sigue escribiendo como respaldo y para la versión web.
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'

const FILE = 'ahorra-vaca.json'
const TMP = 'ahorra-vaca.tmp.json'

export const NATIVE_STORAGE = Capacitor.isNativePlatform()

/** Lee el archivo guardado; null si no existe o no se puede leer. */
export async function nativeLoad(): Promise<string | null> {
  if (!NATIVE_STORAGE) return null
  try {
    const r = await Filesystem.readFile({ path: FILE, directory: Directory.Data, encoding: Encoding.UTF8 })
    return typeof r.data === 'string' && r.data.length > 0 ? r.data : null
  } catch {
    return null
  }
}

let writing: Promise<void> = Promise.resolve()

/** Guarda sin riesgo de dejar el archivo a medias: escribe uno temporal y lo renombra. Las escrituras van en fila. */
export function nativeSave(json: string): Promise<void> {
  if (!NATIVE_STORAGE) return Promise.resolve()
  writing = writing.then(async () => {
    try {
      await Filesystem.writeFile({ path: TMP, directory: Directory.Data, data: json, encoding: Encoding.UTF8, recursive: true })
      await Filesystem.rename({ from: TMP, to: FILE, directory: Directory.Data, toDirectory: Directory.Data })
    } catch {
      // Si renombrar falla (p. ej. iOS no sobrescribe), se escribe directamente.
      try { await Filesystem.writeFile({ path: FILE, directory: Directory.Data, data: json, encoding: Encoding.UTF8, recursive: true }) } catch { /* sin espacio */ }
    }
  })
  return writing
}
