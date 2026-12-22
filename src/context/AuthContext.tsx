import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  authFetch,
  signInWithEmailPassword,
  signOutSupabase,
  supabase,
} from '../lib/supabase.ts';
import type { AdminProfile } from '../lib/types.ts';

interface AuthContextValue {
  user: User | null;
  profile: AdminProfile | null;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setAuthError(null);
      setLoading(false);
      return;
    }

    try {
      const res = await authFetch('/api/admin/me');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProfile(null);
        setAuthError(
          data.error || "Ce compte n'est pas autorisé à accéder à l'espace d'administration.",
        );
      } else {
        setProfile(data.profile);
        setAuthError(null);
      }
    } catch {
      setProfile(null);
      setAuthError("Impossible de vérifier vos droits d'accès. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthError('La configuration Supabase est manquante dans le fichier .env.');
      setLoading(false);
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      setLoading(true);
      window.setTimeout(() => void loadProfile(currentUser), 0);
    });
    return () => subscription.unsubscribe();
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    setLoading(true);
    try {
      const signedInUser = await signInWithEmailPassword(email.trim(), password);
      await loadProfile(signedInUser);
    } catch (error: unknown) {
      const code =
        error &&
        typeof error === 'object' &&
        'code' in error &&
        typeof error.code === 'string'
          ? error.code
          : 'unknown';
      const message = error instanceof Error ? error.message : '';
      console.error('Supabase email/password sign-in failed:', code);

      const messages: Record<string, string> = {
        invalid_credentials: 'Adresse e-mail ou mot de passe incorrect.',
        email_not_confirmed: 'Confirmez votre adresse e-mail avant de vous connecter.',
      };
      const invalidCredentials = message.toLowerCase().includes('invalid login credentials');
      setAuthError(
        messages[code] ||
          (invalidCredentials
            ? 'Adresse e-mail ou mot de passe incorrect.'
            : 'Échec de la connexion. Vérifiez votre compte Supabase et réessayez.'),
      );
      setLoading(false);
    }
  }, [loadProfile]);

  const handleSignOut = useCallback(async () => {
    await signOutSupabase();
    setProfile(null);
    setAuthError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    await loadProfile(data.user);
  }, [loadProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authError,
        signIn,
        signOut: handleSignOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
