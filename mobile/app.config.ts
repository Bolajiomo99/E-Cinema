import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the settings; this adds the values that come from EAS environment variables:
//   EAS_PROJECT_ID        from `eas init` (also needed for phone alerts)
//   GOOGLE_SERVICES_JSON  Firebase file for Android phone alerts (an EAS "file" variable)
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
  extra: {
    ...config.extra,
    eas: { ...(config.extra?.eas ?? {}), ...(process.env.EAS_PROJECT_ID ? { projectId: process.env.EAS_PROJECT_ID } : {}) },
  },
  ...(process.env.EAS_PROJECT_ID ? { updates: { url: `https://u.expo.dev/${process.env.EAS_PROJECT_ID}` }, runtimeVersion: { policy: 'appVersion' } } : {}),
});
