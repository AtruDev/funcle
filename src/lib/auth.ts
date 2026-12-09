import type { User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { supabase } from './supabase.ts';

export type Profile = { id: string; username: string | null };

type AuthState = {
  ready: boolean;
  user: User | null;
  profile: Profile | null;
  /** Garante uma sessão: entra como anônimo na primeira visita. */
  init(): Promise<void>;
  /** Vincula a conta anônima ao Google: mesmo user_id, rodadas preservadas. */
  linkGoogle(): Promise<void>;
  /** Salva o username. Devolve um código de erro ou null. */
  saveUsername(username: string): Promise<'invalid' | 'taken' | 'anonymous' | 'error' | null>;
  signOut(): Promise<void>;
};

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

async function loadProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data } = await supabase
    .from('profiles')
    .select('id, username')
    .eq('id', userId)
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

let initPromise: Promise<void> | null = null;
let subscribed = false;

export const useAuth = create<AuthState>((set, get) => ({
  ready: false,
  user: null,
  profile: null,

  init() {
    // StrictMode chama efeitos duas vezes: um login anônimo só
    initPromise ??= (async () => {
      if (!supabase) {
        set({ ready: true });
        return;
      }
      if (!subscribed) {
        subscribed = true;
        supabase.auth.onAuthStateChange((_event, session) => {
          const user = session?.user ?? null;
          set({ user });
          // chamar o Supabase dentro do callback pode travar o auth: adia para depois
          if (user)
            setTimeout(() => void loadProfile(user.id).then((profile) => set({ profile })), 0);
          else set({ profile: null });
        });
      }

      const { data } = await supabase.auth.getSession();
      let user = data.session?.user ?? null;
      if (!user) {
        const { data: anon, error } = await supabase.auth.signInAnonymously();
        if (error) console.error('login anônimo falhou', error);
        user = anon.user ?? null;
      }
      set({ user, ready: true, profile: user ? await loadProfile(user.id) : null });
    })();
    return initPromise;
  },

  async linkGoogle() {
    if (!supabase) return;
    const { error } = await supabase.auth.linkIdentity({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/#perfil` },
    });
    if (error) throw error;
  },

  async saveUsername(username) {
    const { user } = get();
    if (!supabase || !user) return 'error';
    if (user.is_anonymous) return 'anonymous';
    if (!USERNAME_PATTERN.test(username)) return 'invalid';
    const { data, error } = await supabase
      .from('profiles')
      .update({ username })
      .eq('id', user.id)
      .select('id, username')
      .maybeSingle();
    if (error) return error.code === '23505' ? 'taken' : 'error';
    if (!data) return 'error';
    set({ profile: data as Profile });
    return null;
  },

  async signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    // volta a jogar como anônimo
    initPromise = null;
    set({ user: null, profile: null, ready: false });
    await get().init();
  },
}));
