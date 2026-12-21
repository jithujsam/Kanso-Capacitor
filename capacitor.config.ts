import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kanso.player',
  appName: 'Kanso',
  webDir: 'dist',
  backgroundColor: '#0A0A0C',
  android: {
    allowMixedContent: false,
    backgroundColor: '#0A0A0C',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#00000000',
    },
    SplashScreen: {
      launchShowDuration: 600,
      backgroundColor: '#0A0A0C',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
  },
};

export default config;
