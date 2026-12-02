import { createRoot } from 'react-dom/client'
import App from './App'
import './ui/theme.css'
import { setupNative } from './native'
import { hydrateNative } from './data/store'

// En el iPhone se cargan primero los datos del archivo nativo; si fallara, se sigue con lo de localStorage.
hydrateNative().catch(() => 'web').finally(() => {
  setupNative()
  createRoot(document.getElementById('root')!).render(<App />)
})

// Funciona sin conexión y se puede "instalar" en la pantalla de inicio.
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}) })
}
