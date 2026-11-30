// Genera el icono de 1024 px de la app de iPhone a partir de public/icon.svg (sin transparencia, como pide iOS).
import sharp from 'sharp'
const [, , out = 'AppIcon-512@2x.png'] = process.argv
await sharp('public/icon.svg', { density: 1024 }).resize(1024, 1024).flatten({ background: '#2E6B3F' }).png().toFile(out)
console.log('icono', out)
