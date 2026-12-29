/** Display preferences. They live in one cookie so the server can render the right language and theme at once. */
export const accents = ['indigo', 'ocean', 'violet', 'emerald', 'sunset'] as const;
export type Accent = (typeof accents)[number];
export type Theme = 'system' | 'light' | 'dark';
export type TextSize = 'system' | 'large' | 'extraLarge';

export type Preferences = {
  locale: 'ar' | 'en';
  systemLocale: boolean;
  theme: Theme;
  schedule: boolean;
  darkStart: number;
  darkEnd: number;
  accent: Accent;
  textSize: TextSize;
  reduceMotion: boolean;
  highContrast: boolean;
  compact: boolean;
  reducedEffects: boolean;
  dataSaver: boolean;
  miles: boolean;
  isoDate: boolean;
  time24: boolean;
  arabicDigits: boolean;
  onboarded: boolean;
  role: 'buyer' | 'seller' | null;
};

export const defaultPreferences: Preferences = {
  locale: 'ar',
  systemLocale: false,
  theme: 'system',
  schedule: false,
  darkStart: 1320,
  darkEnd: 420,
  accent: 'indigo',
  textSize: 'system',
  reduceMotion: false,
  highContrast: false,
  compact: false,
  reducedEffects: false,
  dataSaver: false,
  miles: false,
  isoDate: false,
  time24: false,
  arabicDigits: false,
  onboarded: false,
  role: null,
};

export const preferencesCookie = 'fen-preferences';

export function parsePreferences(raw: string | undefined, languages = ''): Preferences {
  let saved: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(decodeURIComponent(raw ?? '{}'));
    if (value && typeof value === 'object') saved = value as Record<string, unknown>;
  } catch {
    // An unreadable cookie falls back to the defaults.
  }
  const result = { ...defaultPreferences };
  for (const key of Object.keys(result) as (keyof Preferences)[]) {
    if (key !== 'role' && typeof saved[key] === typeof result[key]) Object.assign(result, { [key]: saved[key] });
  }
  if (saved.role === 'buyer' || saved.role === 'seller') result.role = saved.role;
  if (result.systemLocale) result.locale = systemLocale(languages);
  if (result.locale !== 'en') result.locale = 'ar';
  if (!accents.includes(result.accent)) result.accent = 'indigo';
  if (!['system', 'light', 'dark'].includes(result.theme)) result.theme = 'system';
  if (!['system', 'large', 'extraLarge'].includes(result.textSize)) result.textSize = 'system';
  const minute = (value: number) => Number.isInteger(value) && value >= 0 && value < 1440;
  if (!minute(result.darkStart) || !minute(result.darkEnd) || result.darkStart === result.darkEnd) {
    result.darkStart = defaultPreferences.darkStart;
    result.darkEnd = defaultPreferences.darkEnd;
  }
  return result;
}

export function systemLocale(languages: string): 'ar' | 'en' {
  for (const part of languages.toLowerCase().split(',')) {
    if (part.trim().startsWith('ar')) return 'ar';
    if (part.trim().startsWith('en')) return 'en';
  }
  return 'ar';
}

/** Runs before the first paint as well as in React, so it must not depend on anything outside itself. */
export function applyTheme(p: Pick<Preferences, 'theme' | 'schedule' | 'darkStart' | 'darkEnd' | 'reduceMotion'>) {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const scheduled =
    p.darkStart <= p.darkEnd ? minutes >= p.darkStart && minutes < p.darkEnd : minutes >= p.darkStart || minutes < p.darkEnd;
  const system = matchMedia('(prefers-color-scheme: dark)').matches;
  const root = document.documentElement;
  root.classList.toggle('dark', p.schedule ? scheduled : p.theme === 'system' ? system : p.theme === 'dark');
  root.classList.toggle('still', p.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export const htmlAttributes = (p: Preferences) => ({
  lang: p.locale,
  dir: p.locale === 'ar' ? 'rtl' : 'ltr',
  'data-accent': p.accent,
  className: [p.highContrast && 'contrast', p.compact && 'compact', p.reducedEffects && 'calm'].filter(Boolean).join(' '),
  style: { '--text-scale': p.textSize === 'large' ? 1.15 : p.textSize === 'extraLarge' ? 1.3 : 1 } as React.CSSProperties,
});
