// Extends app.json with values that come from environment variables at build time.
// Set them in EAS (Project → Environment variables) or in eas.json, never commit secrets.
//
// EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID   e.g. 1234-abcd.apps.googleusercontent.com (iOS OAuth client)
//   → its reversed form is registered as the URL scheme Google Sign-In needs on iOS.
module.exports = ({ config }) => {
  const plugins = [...(config.plugins || [])];
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';
  if (iosClientId) {
    const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace('.apps.googleusercontent.com', '')}`;
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  } else if (process.env.EAS_BUILD_PLATFORM === 'ios') {
    // eslint-disable-next-line no-console
    console.warn('EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is not set: "Continue with Google" will be hidden on iOS.');
  }
  // Push notifications (audition updates, results, campaigns).
  // Android needs Firebase: put google-services.json in frontend/ (or set GOOGLE_SERVICES_JSON to its path).
  plugins.push(['expo-notifications', { color: '#D4AF37' }]);
  const android = { ...(config.android || {}) };
  const fs = require('fs');
  const gsPath = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
  if (fs.existsSync(gsPath)) android.googleServicesFile = gsPath;
  // Local/CI native builds (no EAS): team and build number come from the environment.
  const ios = { ...(config.ios || {}) };
  if (process.env.APPLE_TEAM_ID) ios.appleTeamId = process.env.APPLE_TEAM_ID;
  if (process.env.IOS_BUILD_NUMBER) ios.buildNumber = String(process.env.IOS_BUILD_NUMBER);
  return { ...config, ios, android, plugins };
};
