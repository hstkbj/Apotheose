import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import type { AdminProfile } from '../lib/types.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: AdminProfile | null;
  loading: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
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
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setLoading(true);
      void loadProfile(user);
    });
    return () => unsubscribe();
  }, [loadProfile]);

  const signIn = useCallback(async () => {
    setAuthError(null);
    setLoading(true);
    try {
      const result = await signInWithGoogle();
      await loadProfile(result.user);
    } catch (error: unknown) {
      const err = error as { code?: string };
      if (err.code === 'auth/popup-closed-by-user') {
        setAuthError('Connexion annulée.');
      } else {
        setAuthError('Échec de la connexion. Veuillez réessayer.');
      }
      setLoading(false);
    }
  }, [loadProfile]);

  const handleSignOut = useCallback(async () => {
    await logOut();
    setProfile(null);
    setAuthError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfile(auth.currentUser);
  }, [loadProfile]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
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
