'use client';
import { MutationCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DialogHost } from '@/components/dialogs';
import { ToastHost } from '@/components/toast';
import * as account from '@/lib/account';
import { releaseEarlyFields, releaseEarlyPress } from '@/lib/early';
import { createFormat, type Format, type Phrases } from '@/lib/format';
import { appConfig, appContent } from '@/lib/interaction';
import { applyTheme, htmlAttributes, type Preferences, preferencesCookie, systemLocale } from '@/lib/preferences';
import { type Row, txt } from '@/lib/row';
import { configured, supabase } from '@/lib/supabase';

type PreferencesValue = Preferences & { set: (change: Partial<Preferences>) => void };
const PreferencesContext = createContext<PreferencesValue | null>(null);
const FormatContext = createContext<Format | null>(null);

export type Session = {
  /** False until the stored session has been read. */
  ready: boolean;
  user: account.Identity | null;
  /** The person opened a password-reset link and has to choose a new password first. */
  recovery: boolean;
  /** The password step passed and the authenticator code is still missing. */
  secondFactor: boolean;
  /** A signed-in account with every sign-in step finished. */
  active: account.Identity | null;
  /** The key that on-device choices are kept under. */
  owner: string;
  refresh: () => Promise<void>;
  endRecovery: () => void;
};
const SessionContext = createContext<Session | null>(null);

function must<T>(value: T | null): T {
  if (value === null) throw new Error('Missing provider');
  return value;
}
export const usePreferences = () => must(use(PreferencesContext));
export const useFormat = () => must(use(FormatContext));
export const useSession = () => must(use(SessionContext));

const recoveryKey = 'fen.recovery';

function SessionProvider({ children }: { children: React.ReactNode }) {
  const queries = useQueryClient();
  const [state, setState] = useState<Pick<Session, 'ready' | 'user' | 'recovery' | 'secondFactor'>>({
    ready: !configured, user: null, recovery: false, secondFactor: false,
  });
  const lastUser = useRef<string | null | undefined>(undefined);

  const read = useCallback(async () => {
    const { data } = await supabase().auth.getSession();
    const user = data.session?.user ?? null;
    if (!user) sessionStorage.removeItem(recoveryKey);
    const pending = user ? await account.secondFactorPending() : false;
    // Nothing from one account may stay on screen for the next one.
    if (lastUser.current !== undefined && lastUser.current !== (user?.id ?? null)) queries.clear();
    lastUser.current = user?.id ?? null;
    setState({
      ready: true,
      user: user ? account.toIdentity(user) : null,
      recovery: Boolean(user) && sessionStorage.getItem(recoveryKey) === user?.id,
      secondFactor: pending,
    });
  }, [queries]);

  useEffect(() => {
    if (!configured) return;
    const { data } = supabase().auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) sessionStorage.setItem(recoveryKey, session.user.id);
      if (event === 'USER_UPDATED') sessionStorage.removeItem(recoveryKey);
      // Supabase holds a lock while this runs, so read the session just after it.
      setTimeout(() => void read(), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [read]);

  useEffect(() => {
    // Many buttons do something else for a guest, so an early press waits for the session, but never for long.
    if (state.ready) return releaseEarlyPress();
    const wait = setTimeout(releaseEarlyPress, 4000);
    return () => clearTimeout(wait);
  }, [state.ready]);

  const value = useMemo<Session>(() => {
    const active = state.user && !state.recovery && !state.secondFactor ? state.user : null;
    return {
      ...state,
      active,
      owner: active?.id ?? 'guest',
      refresh: read,
      endRecovery: () => {
        sessionStorage.removeItem(recoveryKey);
        void read();
      },
    };
  }, [state, read]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export const profileKey = (user: string | undefined) => ['profile', user] as const;
export function useProfile() {
  const { active } = useSession();
  return useQuery({ queryKey: profileKey(active?.id), queryFn: account.getProfile, enabled: Boolean(active), staleTime: 5 * 60_000 });
}

export type AppConfig = {
  maintenance: boolean; maintenanceText: readonly [string, string]; registration: boolean; requests: boolean; productListing: boolean;
  store: boolean; loginMethods: string[]; homeSections: string[];
};
const sections = ['search', 'radar', 'products', 'requests'];
function toConfig(row: Row | null | undefined): AppConfig {
  const on = (key: string, fallback = true) => (typeof row?.[key] === 'boolean' ? (row[key] as boolean) : fallback);
  const pick = (key: string, allowed: string[]) => {
    const value = Array.isArray(row?.[key]) ? [...new Set((row[key] as string[]).filter((v) => allowed.includes(v)))] : [];
    return value.length ? value : allowed;
  };
  return {
    maintenance: on('maintenance_mode', false),
    maintenanceText: [
      txt(row, 'maintenance_message_ar') || 'بنحسّن موجود فين؟ جرّب تاني كمان شوية.',
      txt(row, 'maintenance_message_en') || 'We are improving Mawgood Fen. Please try again shortly.',
    ],
    registration: on('registration_enabled'),
    requests: on('request_submission_enabled'),
    productListing: on('product_listing_enabled'),
    store: on('module_store_enabled'),
    loginMethods: pick('login_methods', ['email', 'phone', 'google']),
    homeSections: pick('home_sections', sections),
  };
}
const configQuery = { queryKey: ['app-config'], queryFn: appConfig, enabled: configured, staleTime: 5 * 60_000 };
export function useConfig(): AppConfig & { loaded: boolean; error: unknown; retry: () => void } {
  const query = useQuery(configQuery);
  return useMemo(
    () => ({ ...toConfig(query.data), loaded: !configured || !query.isPending, error: query.error, retry: () => void query.refetch() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch is stable
    [query.data, query.isPending, query.error],
  );
}

function FormatProvider({ children }: { children: React.ReactNode }) {
  const preferences = usePreferences();
  const { data } = useQuery({
    queryKey: ['ui-copy', preferences.locale],
    queryFn: () => appContent('ui.copy', preferences.locale),
    enabled: configured,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const phrases = useMemo(() => {
    const result: Phrases = {};
    for (const row of data ?? []) {
      if (txt(row, 'kind') !== 'section') continue;
      try {
        const body = typeof row.body === 'string' ? (JSON.parse(row.body) as unknown) : row.body;
        for (const [id, text] of Object.entries((body ?? {}) as Record<string, unknown>)) {
          if (/^[0-9a-f]{8}$/.test(id) && typeof text === 'string' && text.trim() && text.length <= 800) result[id] = text;
        }
      } catch {
        // Wording that cannot be read leaves the built-in text in place.
      }
    }
    return result;
  }, [data]);
  const format = useMemo(() => createFormat(preferences, phrases), [preferences, phrases]);
  return <FormatContext value={format}>{children}</FormatContext>;
}

function PreferencesProvider({ initial, children }: { initial: Preferences; children: React.ReactNode }) {
  const [preferences, setPreferences] = useState(initial);
  const router = useRouter();
  useEffect(() => {
    const root = document.documentElement;
    const { className, style, ...attributes } = htmlAttributes(preferences);
    for (const [name, value] of Object.entries(attributes)) root.setAttribute(name, value);
    for (const name of ['contrast', 'compact', 'calm']) root.classList.toggle(name, className.split(' ').includes(name));
    root.style.setProperty('--text-scale', String((style as Record<string, unknown>)['--text-scale']));
    const apply = () => applyTheme(preferences);
    apply();
    const queries = ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)'].map((q) => matchMedia(q));
    queries.forEach((q) => q.addEventListener('change', apply));
    document.addEventListener('visibilitychange', apply);
    const timer = preferences.schedule ? setInterval(apply, 30_000) : undefined;
    return () => {
      queries.forEach((q) => q.removeEventListener('change', apply));
      document.removeEventListener('visibilitychange', apply);
      clearInterval(timer);
    };
  }, [preferences]);
  const value = useMemo<PreferencesValue>(
    () => ({
      ...preferences,
      set: (change) => {
        const next = { ...preferences, ...change };
        if (next.systemLocale) next.locale = systemLocale(navigator.languages.join(','));
        document.cookie = `${preferencesCookie}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
        setPreferences(next);
        // Titles come from the server, so ask for them again in the new language.
        if (next.locale !== preferences.locale) router.refresh();
      },
    }),
    [preferences, router],
  );
  return <PreferencesContext value={value}>{children}</PreferencesContext>;
}

function ScrollToTop() {
  const path = usePathname();
  useEffect(() => {
    document.getElementById('page')?.focus({ preventScroll: true });
  }, [path]);
  return null;
}

/** One timing for everything that moves. The "reduce motion" choice counts as much as the one made on the device. */
function Motion({ children }: { children: React.ReactNode }) {
  const { reduceMotion } = usePreferences();
  return <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>{children}</MotionConfig>;
}

export function Providers({ preferences, children }: { preferences: Preferences; children: React.ReactNode }) {
  const [queries] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 15_000, refetchOnWindowFocus: true } },
        mutationCache: new MutationCache(),
      }),
  );
  useEffect(releaseEarlyFields, []);
  return (
    <QueryClientProvider client={queries}>
      <PreferencesProvider initial={preferences}>
        <SessionProvider>
          <FormatProvider>
            <Motion>
              <ScrollToTop />
              {children}
              <DialogHost />
              <ToastHost />
            </Motion>
          </FormatProvider>
        </SessionProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
