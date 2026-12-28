import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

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
  try {
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });
    }
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) {
      throw new GoogleSignInError('Google sign-in was cancelled.');
    }
    if (!isSuccessResponse(response)) {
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
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        throw new GoogleSignInError('Google sign-in was cancelled.');
      }
      if (error.code === statusCodes.IN_PROGRESS) {
        throw new GoogleSignInError(
          'Google sign-in is already in progress. Please try again.',
        );
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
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
  try {
    await GoogleSignin.signOut();
  } catch {
    // Local sign-out remains best-effort even if the native module is unavailable.
  }
}
