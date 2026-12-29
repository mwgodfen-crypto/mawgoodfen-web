import { bookingLabelText, choiceLabelText, eventLabelText, statusLabelText } from './labels';
import type { Preferences } from './preferences';
import { type Row, txt } from './row';

export type Phrases = Record<string, string>;

/** Same identifier the app uses, so wording changed from the Admin applies here too. */
export function phraseId(arabic: string, english: string): string {
  const text = `${arabic}\x1f${english}`;
  let h = 0;
  for (let i = 0; i < text.length; i++) h = Number((31n * BigInt(h) + BigInt(text.charCodeAt(i))) & 0x3fffffffn);
  return h.toString(16).padStart(8, '0');
}

/** Arabic without its marks: كمّل is shown as كمل. */
export const unmarked = (value: string) => value.replace(/[\u064b-\u0652\u0670]/g, '');

export const asciiDigits = (value: string) =>
  value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));

/** Reads an amount in pounds and returns piastres, or null when it is not a valid price. */
export function parseMinor(raw: string): number | null {
  const input = asciiDigits(raw).trim().replaceAll('٫', '.');
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(input)) return null;
  const [whole, part = ''] = input.split('.');
  const minor = Number(whole) * 100 + Number(part.padEnd(2, '0') || 0);
  return minor <= 1_000_000_000 ? minor : null;
}

export const decimalMoney = (minor: number) => (minor / 100).toFixed(minor % 100 === 0 ? 0 : 2);
export const groupedMoney = (minor: number) => {
  const [whole = '0', part] = decimalMoney(Math.abs(minor)).split('.');
  return `${minor < 0 ? '-' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${part ? `.${part}` : ''}`;
};

/** Turns 01xxxxxxxxx into +201xxxxxxxxx and leaves other numbers alone. */
export function normalizedPhone(raw: string): string {
  const digits = asciiDigits(raw).replace(/[\s()-]/g, '').replace(/^00/, '+');
  // An Egyptian number, however much of its beginning was typed: 0100…, 100…, 20100… or +20100…
  const own = /^(?:\+?20)?0?(1[0125]\d{8})$/.exec(digits);
  return own ? `+20${own[1]}` : digits;
}
export const validPhone = (value: string) => /^\+[1-9][0-9]{7,14}$/.test(value);

// Kept, because making one takes far longer than using it.
const egypt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'medium' });
/**
 * Now, with the day and the hour as they are in Egypt. What a page says about today is written on the server first and
 * again in the browser, and the two are often in different time zones.
 */
export const egyptNow = () => new Date(egypt.format(new Date()).replace(' ', 'T'));

export function createFormat(p: Preferences, phrases: Phrases) {
  const arabic = p.locale === 'ar';
  const changed = Object.keys(phrases).length > 0;
  // The phrases are written, and numbered, as the app has them; the website shows them without vowel marks or shadda.
  const t = (ar: string, en: string) => {
    const text = (changed ? phrases[phraseId(ar, en)] : undefined) ?? (arabic ? ar : en);
    return arabic ? unmarked(text) : text;
  };
  const n = (value: string | number) =>
    p.arabicDigits && arabic
      ? String(value).replace(/[0-9.,]/g, (c) => (c === '.' ? '٫' : c === ',' ? '٬' : '٠١٢٣٤٥٦٧٨٩'[Number(c)]!))
      : String(value);
  const intl = `${arabic ? 'ar-EG' : 'en-GB'}-u-nu-latn`;
  const money = (minor: number | null) => (minor === null ? '—' : `${n(groupedMoney(minor))} ${t('ج.م', 'EGP')}`);
  const date = (value: Date | null, long = false) => {
    if (!value) return '';
    if (p.isoDate) {
      const part = (v: number) => String(v).padStart(2, '0');
      return `\u2066${n(`${value.getFullYear()}-${part(value.getMonth() + 1)}-${part(value.getDate())}`)}\u2069`;
    }
    return n(new Intl.DateTimeFormat(intl, long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(value));
  };
  const time = (value: Date | null) =>
    value ? n(new Intl.DateTimeFormat(intl, { hour: 'numeric', minute: '2-digit', hour12: !p.time24 }).format(value)) : '';
  const distance = (km: number, { digits = 1, about = false, away = false } = {}) => {
    const label = `${n((p.miles ? km / 1.609344 : km).toFixed(digits))} ${p.miles ? t('ميل', 'mi') : t('كم', 'km')}`;
    if (about) return away ? t(`على بعد حوالي ${label}`, `About ${label} away`) : t(`حوالي ${label}`, `About ${label}`);
    return away ? t(`على بعد ${label}`, `${label} away`) : label;
  };
  /** Counts the way Egyptians say them; pass whole phrases for one and two. */
  const count = (value: number, ar: { one: string; two: string; few: string; many: string }, en: [string, string]) =>
    arabic
      ? value === 1 ? ar.one : value === 2 ? ar.two : `${n(value)} ${value >= 3 && value <= 10 ? ar.few : ar.many}`
      : `${value} ${value === 1 ? en[0] : en[1]}`;
  const pair = (table: Record<string, readonly [string, string]>, key: string, fallback = key) =>
    table[key] ? t(...(table[key] as [string, string])) : fallback;
  const area = (row: Row | null) => t(txt(row, 'area_ar', txt(row, 'name_ar')), txt(row, 'area_en', txt(row, 'name_en')));
  const city = (row: Row | null) => t(txt(row, 'city_ar'), txt(row, 'city_en'));
  const booking = (value: string) => pair(bookingLabelText, value);
  return {
    t, n, money, date, time, distance, count, area, city, arabic,
    locale: p.locale,
    dateTime: (value: Date | null) => (value ? `${date(value)} · ${time(value)}` : ''),
    destination: (row: Row | null) => [city(row), area(row)].filter(Boolean).join(' · '),
    status: (value: string) => pair(statusLabelText, value),
    choice: (value: string) => pair(choiceLabelText, value),
    booking,
    event: (value: string) => (!eventLabelText[value] && value.startsWith('reservation_') ? booking(value.slice(12)) : pair(eventLabelText, value, t('تحديث للسوق', 'Marketplace update'))),
  };
}
export type Format = ReturnType<typeof createFormat>;
