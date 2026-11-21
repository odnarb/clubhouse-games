import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.table121.cribbage',
  appName: 'Table121',
  webDir: 'dist',
  android: {
    backgroundColor: '#0e0d0c',
  },
  server: {
    hostname: 'localhost',
    androidScheme: 'https',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
  },
}

export default config
