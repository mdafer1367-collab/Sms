import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.khatresan.sms',
  appName: 'خط‌رسان',
  webDir: 'dist',
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
  android: {
    backgroundColor: '#0e0c0a',
    allowMixedContent: true,
  },
};

export default config;
