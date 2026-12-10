import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  birthday: string | null;
  role: 'admin' | 'user';
}

export interface SignupData {
  firstName: string;
  lastName: string;
  birthday?: string;
  email: string;
  password: string;
}

interface AuthResult {
  error: string | null;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  passwordRecovery: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  signup: (data: SignupData) => Promise<AuthResult>;
  resendConfirmation: (email: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  clearPasswordRecovery: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const confirmationRedirect = () => new URL('/?confirm-email=1', window.location.origin).href;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  useEffect(() => {
    let active = true;
    let sessionVersion = 0;

    const applySession = async (session: Session | null, version: number) => {
      if (!active || version !== sessionVersion) return;

      if (!session?.user.email_confirmed_at) {
        setUser(null);
        setLoading(false);
        return;
      }

      setUser((previous) => previous?.id === session.user.id ? previous : null);
      const { data: profile } = await supabase
        .from('profiles')
        .select('first_name, last_name, birthday, role')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!active || version !== sessionVersion) return;

      setUser({
        id: session.user.id,
        email: session.user.email ?? '',
        firstName: profile?.first_name ?? '',
        lastName: profile?.last_name ?? '',
        birthday: profile?.birthday ?? null,
        role: profile?.role === 'admin' ? 'admin' : 'user',
      });
      setLoading(false);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      const version = ++sessionVersion;
      // Defer: calling other supabase methods directly inside this callback
      // can deadlock the internal auth lock.
      setTimeout(() => applySession(session, version), 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (!error && !data.user?.email_confirmed_at) {
      await supabase.auth.signOut({ scope: 'local' });
      return { error: 'Email not confirmed' };
    }
    return { error: error?.message ?? null };
  };

  const signup = async ({
    firstName,
    lastName,
    birthday,
    email,
    password,
  }: SignupData): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: confirmationRedirect(),
        // These become the user's metadata, which the DB trigger reads to
        // build the profiles row. Keys MUST match the trigger: first_name, last_name, birthday.
        data: { first_name: firstName, last_name: lastName, birthday: birthday ?? '' },
      },
    });
    if (error) return { error: error.message };
    if (data.session) {
      await supabase.auth.signOut({ scope: 'local' });
      return { error: 'Email confirmation is not configured' };
    }
    return { error: null };
  };

  const resendConfirmation = async (email: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: confirmationRedirect() },
    });
    return { error: error?.message ?? null };
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setPasswordRecovery(false);
  };

  const sendPasswordReset = async (email: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    return { error: error?.message ?? null };
  };

  const updatePassword = async (newPassword: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (!error) setPasswordRecovery(false);
    return { error: error?.message ?? null };
  };

  const clearPasswordRecovery = () => setPasswordRecovery(false);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        isAdmin: user?.role === 'admin',
        passwordRecovery,
        login,
        signup,
        resendConfirmation,
        logout,
        sendPasswordReset,
        updatePassword,
        clearPasswordRecovery,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
