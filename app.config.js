const { expo } = require('./app.json');

const WEB_CLIENT_ID_PLACEHOLDER = 'REPLACE_WITH_GOOGLE_WEB_CLIENT_ID';
const IOS_CLIENT_ID_PLACEHOLDER = 'REPLACE_WITH_GOOGLE_IOS_CLIENT_ID';
const IOS_URL_SCHEME_PLACEHOLDER =
  'com.googleusercontent.apps.REPLACE_WITH_IOS_CLIENT_ID';

function envValue(...names) {
  for (const name of names) {
    const value = (process.env[name] || '').trim();
    if (value) return value;
  }
  return '';
}

function reverseIosClientId(clientId) {
  if (!clientId || clientId.startsWith('REPLACE_WITH_')) {
    return IOS_URL_SCHEME_PLACEHOLDER;
  }
  const suffix = '.apps.googleusercontent.com';
  if (!clientId.endsWith(suffix)) return IOS_URL_SCHEME_PLACEHOLDER;
  return `com.googleusercontent.apps.${clientId.slice(0, -suffix.length)}`;
}

const webClientId =
  envValue('GOOGLE_WEB_CLIENT_ID', 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID') ||
  expo.extra?.googleWebClientId ||
  WEB_CLIENT_ID_PLACEHOLDER;
const iosClientId =
  envValue('GOOGLE_IOS_CLIENT_ID', 'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID') ||
  expo.extra?.googleIosClientId ||
  IOS_CLIENT_ID_PLACEHOLDER;
const iosUrlScheme =
  envValue('GOOGLE_IOS_URL_SCHEME') || reverseIosClientId(iosClientId);

const plugins = (expo.plugins ?? []).filter((plugin) => {
  const name = Array.isArray(plugin) ? plugin[0] : plugin;
  return name !== '@react-native-google-signin/google-signin';
});
plugins.push([
  '@react-native-google-signin/google-signin',
  { iosUrlScheme },
]);

module.exports = {
  ...expo,
  plugins,
  extra: {
    ...expo.extra,
    googleWebClientId: webClientId,
    googleIosClientId: iosClientId,
  },
};
