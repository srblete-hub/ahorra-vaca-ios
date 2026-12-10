// Iconos de la app de iPhone a partir de public/icon.svg (sin transparencia, como pide iOS).
// - Sin argumentos: genera los PNG de la web (public/apple-touch-icon.png, icon-192.png, icon-512.png).
// - Con la carpeta Assets.xcassets de Xcode: el icono principal (Clásico) y los iconos alternativos de la tienda,
//   igual que los Launcher_* de Android (mismo dibujo, otro fondo). Xcode los registra solos con
//   ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS=YES.
import sharp from 'sharp'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** id de la tienda (Shop en VacaLife.kt) → color de fondo (icon_bg_*.xml). Debe coincidir con native/appIcon.ts. */
export const ICONS = {
  icon_clasico: '#0B2E1D',
  icon_lima: '#A8F06A',
  icon_chicle: '#FF7FC4',
  icon_azul: '#1D63E0',
  icon_noche: '#141414',
  icon_oro: '#F2B705',
}
const svg = readFileSync('public/icon.svg', 'utf8')
const withBg = (color) => Buffer.from(svg.replace(/<rect width="108" height="108" fill="#[0-9A-Fa-f]{6}"\/>/, `<rect width="108" height="108" fill="${color}"/>`))
const png = (color, size) => sharp(withBg(color), { density: 1024 }).resize(size, size).flatten({ background: color }).png().toBuffer()

const assets = process.argv[2]
if (!assets) {
  for (const [file, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
    writeFileSync(join('public', file), await png(ICONS.icon_clasico, size))
  }
  console.log('iconos web generados')
} else {
  for (const [id, color] of Object.entries(ICONS)) {
    const set = id === 'icon_clasico' ? 'AppIcon' : `AppIcon-${id.slice(5)}`
    const dir = join(assets, `${set}.appiconset`)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'AppIcon-512@2x.png'), await png(color, 1024))
    writeFileSync(join(dir, 'Contents.json'), JSON.stringify({
      images: [{ filename: 'AppIcon-512@2x.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
      info: { author: 'xcode', version: 1 },
    }, null, 2))
    console.log('icono', set)
  }
}
