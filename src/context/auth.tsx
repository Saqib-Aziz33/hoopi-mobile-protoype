import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError, authApi, setSessionExpiredHandler, tokenStore, type User } from '@/lib/api';
import { signInWithGoogle as signInWithGoogleSession } from '@/lib/google-auth-flow';
import { signOutGoogle } from '@/lib/google-signin';

type AuthValue = {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    const [token, refreshToken] = await Promise.all([
      tokenStore.getAccessToken(),
      tokenStore.getRefreshToken(),
    ]);
    if (!token && !refreshToken) { setUser(null); return; }
    try { setUser(await authApi.profile()); } catch { await tokenStore.clear(); setUser(null); }
  }, []);
  useEffect(() => {
    setSessionExpiredHandler(() => { setUser(null); void signOutGoogle(); });
    let active = true;
    void (async () => {
      const [token, refreshToken] = await Promise.all([
        tokenStore.getAccessToken(),
        tokenStore.getRefreshToken(),
      ]);
      let profile: User | null = null;
      if (token || refreshToken) {
        try { profile = await authApi.profile(); }
        catch { await tokenStore.clear(); }
      }
      if (active) { setUser(profile); setLoading(false); }
    })();
    return () => { active = false; setSessionExpiredHandler(null); };
  }, []);
  const signIn = useCallback(async (email: string, password: string) => { setUser(await authApi.login(email, password)); }, []);
  const signInWithGoogle = useCallback(async () => {
    try {
      setUser(await signInWithGoogleSession());
    } catch (error) {
      if (error instanceof ApiError) {
        throw new Error(error.status === 401 || error.status === 400
          ? 'Google sign-in could not be verified. Please try again.'
          : 'Could not sign in with Google. Please try again.');
      }
      throw error instanceof Error ? error : new Error('Could not sign in with Google. Please try again.');
    }
  }, []);
  const signOut = useCallback(async () => {
    try { await authApi.logout(); }
    finally {
      setUser(null);
      await signOutGoogle();
    }
  }, []);
  const value = useMemo(() => ({ user, loading, signIn, signInWithGoogle, signOut, refresh }), [user, loading, signIn, signInWithGoogle, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used within AuthProvider'); return value; }
