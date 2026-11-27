import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.swapsnokutheir.app',
  appName: 'Swapno Kutheir | স্বপ্নকুঠির',
  webDir: 'dist',
  backgroundColor: '#070708',
  server: {
    url: 'https://swapsnokutheir.com',
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: ['swapsnokutheir.com', 'www.swapsnokutheir.com'],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
