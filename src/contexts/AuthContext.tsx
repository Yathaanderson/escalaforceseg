import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';

export type AppRole = 'admin' | 'funcionario';

export interface AppUser {
  id: string;
  nome: string;
  role: AppRole;
  email: string;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  isAdmin: boolean;
}

export const CONNECTION_ERROR = 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.';

const AuthContext = createContext<AuthContextType | null>(null);

async function fetchAppUser(supaUser: SupabaseUser): Promise<AppUser | null> {
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from('profiles').select('nome, ativo').eq('id', supaUser.id).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', supaUser.id),
  ]);

  const role: AppRole = roles?.some(r => r.role === 'admin') ? 'admin' : 'funcionario';

  // Funcionário desativado pelo admin não entra no sistema
  if (role !== 'admin' && profile && profile.ativo === false) {
    await supabase.auth.signOut();
    return null;
  }

  return {
    id: supaUser.id,
    nome: profile?.nome || supaUser.email || 'Usuário',
    role,
    email: supaUser.email || '',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let loadedFor: string | null = null;

    // onAuthStateChange dispara INITIAL_SESSION na carga, então cobre também a sessão salva
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const supaUser = session?.user;
      if (!supaUser) {
        loadedFor = null;
        setUser(null);
        setLoading(false);
        return;
      }
      // Renovação de token etc.: não precisa recarregar perfil
      if (loadedFor === supaUser.id) return;
      loadedFor = supaUser.id;
      // setTimeout evita deadlock ao chamar o Supabase de dentro do callback de auth
      setTimeout(async () => {
        try {
          const appUser = await fetchAppUser(supaUser);
          if (active) setUser(appUser);
        } catch {
          loadedFor = null;
          if (active) setUser(null);
        } finally {
          if (active) setLoading(false);
        }
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string): Promise<string | null> => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return null;
    if (error.name === 'AuthRetryableFetchError' || /fetch|network/i.test(error.message)) return CONNECTION_ERROR;
    return 'Usuário ou senha incorretos';
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
