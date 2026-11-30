import type { CapacitorConfig } from '@capacitor/cli'

// App de iPhone: la misma web, empaquetada. CapacitorHttp hace que las consultas salgan por iOS (sin CORS ni proxies).
const config: CapacitorConfig = {
  appId: 'com.ahorravaca.app',
  appName: 'Ahorra, vaca',
  webDir: 'dist',
  backgroundColor: '#F3F1E8',
  ios: { contentInset: 'never' },
  plugins: { CapacitorHttp: { enabled: true } },
}

export default config
