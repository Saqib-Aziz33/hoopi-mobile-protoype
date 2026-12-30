import Constants, { AppOwnership } from 'expo-constants';
import { Platform, TurboModuleRegistry } from 'react-native';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

type GoogleConfigExtra = {
  googleWebClientId?: string | null;
  googleIosClientId?: string | null;
};

export class GoogleSignInError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleSignInError';
  }
}

let googleSigninModule: GoogleSigninModule | null = null;

function isExpoGo(): boolean {
  return Constants.appOwnership === AppOwnership.Expo;
}

function hasNativeGoogleSigninModule(): boolean {
  try {
    return TurboModuleRegistry.get('RNGoogleSignin') != null;
  } catch {
    return false;
  }
}

function unavailableMessage(): string {
  return isExpoGo()
    ? 'Google Sign-In is not available in Expo Go. Use a development build to sign in with Google.'
    : 'Google Sign-In is unavailable in this build. Rebuild the app as a development build to enable native Google Sign-In.';
}

function loadGoogleSigninModule(): GoogleSigninModule {
  if (googleSigninModule) return googleSigninModule;
  if (!hasNativeGoogleSigninModule()) {
    throw new GoogleSignInError(unavailableMessage());
  }
  try {
    // Lazy-load so the app can still start in builds that lack the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    googleSigninModule = require('@react-native-google-signin/google-signin') as GoogleSigninModule;
    return googleSigninModule;
  } catch {
    throw new GoogleSignInError(unavailableMessage());
  }
}

function configuredValue(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed || trimmed.startsWith('REPLACE_WITH_')) return '';
  return trimmed;
}

export function getGoogleClientIds() {
  const extra = (Constants.expoConfig?.extra ?? {}) as GoogleConfigExtra;
  const webClientId = configuredValue(
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || extra.googleWebClientId,
  );
  const iosClientId = configuredValue(
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || extra.googleIosClientId,
  );
  return { webClientId, iosClientId };
}

let isConfigured = false;

export function configureGoogleSignIn(): void {
  if (isConfigured) return;
  const { webClientId, iosClientId } = getGoogleClientIds();
  if (!webClientId) {
    throw new GoogleSignInError(
      'Google Sign-In is not configured. Set GOOGLE_WEB_CLIENT_ID before building the app.',
    );
  }
  const { GoogleSignin } = loadGoogleSigninModule();
  GoogleSignin.configure({
    webClientId,
    ...(iosClientId ? { iosClientId } : {}),
  });
  isConfigured = true;
}

export async function getGoogleIdToken(): Promise<string> {
  if (Platform.OS === 'web') {
    throw new GoogleSignInError(
      'Google sign-in is available in the Hoopi mobile app.',
    );
  }
  configureGoogleSignIn();
  const google = loadGoogleSigninModule();
  try {
    if (Platform.OS === 'android') {
      await google.GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });
    }
    const response = await google.GoogleSignin.signIn();
    if (google.isCancelledResponse(response)) {
      throw new GoogleSignInError('Google sign-in was cancelled.');
    }
    if (!google.isSuccessResponse(response)) {
      throw new GoogleSignInError(
        'Google sign-in could not be completed. Please try again.',
      );
    }
    const idToken = response.data.idToken?.trim();
    if (!idToken) {
      throw new GoogleSignInError(
        'Google sign-in did not return an ID token. Please try again.',
      );
    }
    return idToken;
  } catch (error) {
    if (error instanceof GoogleSignInError) throw error;
    if (google.isErrorWithCode(error)) {
      if (error.code === google.statusCodes.SIGN_IN_CANCELLED) {
        throw new GoogleSignInError('Google sign-in was cancelled.');
      }
      if (error.code === google.statusCodes.IN_PROGRESS) {
        throw new GoogleSignInError(
          'Google sign-in is already in progress. Please try again.',
        );
      }
      if (error.code === google.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new GoogleSignInError(
          'Google Play Services is unavailable or outdated on this device.',
        );
      }
    }
    throw new GoogleSignInError(
      'Could not sign in with Google. Please try again.',
    );
  }
}

export async function signOutGoogle(): Promise<void> {
  if (!hasNativeGoogleSigninModule()) return;
  try {
    const { GoogleSignin } = loadGoogleSigninModule();
    await GoogleSignin.signOut();
  } catch {
    // Local sign-out remains best-effort even if the native module is unavailable.
  }
}
