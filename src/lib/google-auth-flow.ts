import { authApi, type User } from './api';
import { getGoogleIdToken } from './google-signin';

export async function signInWithGoogle(): Promise<User> {
  const idToken = await getGoogleIdToken();
  return authApi.signInWithGoogle(idToken);
}
