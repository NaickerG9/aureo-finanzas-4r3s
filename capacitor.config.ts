import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aureo.finance',
  appName: 'Áureo',
  webDir: 'dist',
  backgroundColor: '#F3EEE5',
  android: {
    backgroundColor: '#F3EEE5',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DEFAULT',
      backgroundColor: '#F3EEE5',
    },
  },
};

export default config;
