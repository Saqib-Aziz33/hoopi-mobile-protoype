# Google Sign-In setup

The mobile app uses the native Google account picker from
`@react-native-google-signin/google-signin` and exchanges the Google ID token
for a Hoopi mobile session through the backend API.

- Sign in: `POST /api/v1/auth/google/mobile` with `{ "id_token": "..." }`
- Refresh: `POST /api/v1/auth/mobile/refresh` with `{ "refresh_token": "..." }`
- Logout: `POST /api/v1/auth/mobile/logout` with `{ "refresh_token": "..." }`
- Profile: `GET /api/v1/auth/profile` with `Authorization: Bearer <access_token>`

The access token, refresh token, and access-token expiry are stored only in
`expo-secure-store` (Keychain on iOS, Keystore-backed storage on Android).
Refresh tokens are rotated on every refresh and refresh calls are serialized so
the same one-time refresh token is never sent twice.

## 1. Google Cloud / Google Auth Platform setup

Create (or reuse) an OAuth project in
[Google Cloud Console](https://console.cloud.google.com/apis/credentials) and
configure these OAuth 2.0 clients:

1. **Web client ID** (type Web application). This is `GOOGLE_WEB_CLIENT_ID`.
   It is used on Android as the server/client ID (`webClientId`) so the native
   SDK returns an `idToken`, and it is also required on iOS.
2. **iOS client ID** (type iOS, bundle ID
   `com.saqibvizzexpodevsteam.hoopimobile`). This is `GOOGLE_IOS_CLIENT_ID`.
   The reversed client ID (`com.googleusercontent.apps.<client-id-prefix>`) is
   the iOS URL scheme and is added to `Info.plist` by the config plugin.
3. **Android client ID** (type Android, package name
   `com.saqibvizzexpodevsteam.hoopimobile`). Add the SHA-1 fingerprint for
   every signing certificate you use:
   - local debug builds: run `npx expo prebuild --clean`, then
     `cd android && ./gradlew signingReport` (or use
     `npx @react-native-google-signin/config-doctor`);
   - EAS builds: copy the SHA-1 from the EAS credentials / build;
   - Play Store releases: add both the upload-key and Play App Signing SHA-1
     values from the Play Console.

Use SHA-1 (not SHA-256). Missing or wrong SHA-1 fingerprints cause
`DEVELOPER_ERROR` on Android.

## 2. Environment variables

Copy `.env.example` to `.env.local` (ignored by git) for local builds and fill
in the public client IDs, or set the same variables as EAS environment
variables:

```bash
GOOGLE_WEB_CLIENT_ID=1234567890-xxxxxxxxxxxxxxxx.apps.googleusercontent.com
GOOGLE_IOS_CLIENT_ID=1234567890-yyyyyyyyyyyyyyyy.apps.googleusercontent.com
# Optional: override the derived reversed iOS client ID URL scheme.
# GOOGLE_IOS_URL_SCHEME=com.googleusercontent.apps.1234567890-yyyyyyyyyyyyyyyy
```

`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` are
also accepted as fallbacks for local Metro builds.

`app.config.js` reads these variables and writes them into the Expo `extra`
config used by `GoogleSignin.configure({ webClientId, iosClientId })`, and sets
the config plugin's `iosUrlScheme`. When the variables are absent, the
placeholders in `app.json` are used:

- `REPLACE_WITH_GOOGLE_WEB_CLIENT_ID`
- `REPLACE_WITH_GOOGLE_IOS_CLIENT_ID`
- `com.googleusercontent.apps.REPLACE_WITH_IOS_CLIENT_ID`

The app treats `REPLACE_WITH_*` values as unconfigured and shows a clear error
instead of starting the Google flow.

**Never add a Google client secret to the app, `.env*` files bundled with the
app, or source control.** The mobile app only needs public client IDs. There is
no `GOOGLE_CLIENT_SECRET` variable in this project.

## 3. Optional Firebase config files

The default setup uses Google Cloud Console directly (no Firebase), so
`google-services.json` and `GoogleService-Info.plist` are **not required**.
The `@react-native-google-signin/google-signin` config plugin is configured
with `iosUrlScheme` in `app.config.js`.

If your project uses Firebase instead, you can switch to the Firebase-backed
setup:

1. Download `google-services.json` (Android) and `GoogleService-Info.plist`
   (iOS) from the Firebase console for the package/bundle IDs above.
2. Put them in the project root (do not commit them if your team treats them as
   private; otherwise they can be provided as EAS secret files).
3. Add them to the Expo config:
   ```json
   "android": { "googleServicesFile": "./google-services.json" },
   "ios": { "googleServicesFile": "./GoogleService-Info.plist" }
   ```
4. Remove the `iosUrlScheme` option from the plugin entry in `app.config.js`
   so the plugin reads the iOS URL scheme from `GoogleService-Info.plist`.

## 4. Build a development build

Native Google Sign-In does not work in Expo Go. Rebuild the native app after
installing the dependency or changing Google config:

```bash
npx expo prebuild --clean
npx expo run:android
npx expo run:ios
```

Or build with EAS (`eas build --profile development --platform android|ios`).
If you use EAS, configure the client ID variables in the matching EAS
environment so the config is available during the build. Never include a
Google client secret, access token, refresh token, or raw Google ID token in
EAS variables, logs, URLs, analytics, or commits.

## 5. Validation checklist

- Tap **Continue with Google** on the login screen and choose a Google account.
- Confirm the backend receives `POST /api/v1/auth/google/mobile` with the ID
  token and returns `access_token` + `refresh_token`.
- Confirm `GET /api/v1/auth/profile` succeeds with Bearer auth and the user
  lands in the authenticated tabs.
- Wait for the access token to expire (or return a 401 from a test endpoint),
  confirm one `POST /api/v1/auth/mobile/refresh` call rotates both tokens, and
  the failed request retries once.
- If refresh fails, confirm local tokens are cleared and the login screen is
  shown.
- Tap **Sign out**, confirm `POST /api/v1/auth/mobile/logout` is called with
  the stored refresh token, local tokens are cleared, and the Google account is
  signed out.

Automated tests mock the native Google module and `fetch`:

```bash
node --test scripts/*.test.cjs
```
