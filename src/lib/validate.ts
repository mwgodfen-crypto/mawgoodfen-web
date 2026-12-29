import { asciiDigits } from './format';

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 254;
export const characters = (value: string) => [...value].length;
export const minimumPassword = 10;
/** What Supabase emails (MAILER_OTP_LENGTH). The admin site needs the same number, so change it in both or in neither. */
export const emailCodeLength = 8;

/** A typed coordinate, or null when it is not a number within the bound. */
export const degrees = (raw: string, bound: number) => {
  const text = asciiDigits(raw.trim()).replaceAll('٫', '.');
  const value = /^[+-]?\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
  return Number.isFinite(value) && Math.abs(value) <= bound ? value : null;
};

/** Where an address is read on the web, when that is known. */
export const inboxOf = (value: string): [name: string, url: string] | null => {
  const service = value.slice(value.lastIndexOf('@') + 1).toLowerCase();
  if (service === 'gmail.com') return ['Gmail', 'https://mail.google.com/mail/u/0/#inbox'];
  if (/^(outlook|hotmail|live)\.com$/.test(service)) return ['Outlook', 'https://outlook.live.com/mail/0/'];
  if (service === 'yahoo.com') return ['Yahoo', 'https://mail.yahoo.com/'];
  return null;
};
const mailServices = ['gmail.com', 'hotmail.com', 'yahoo.com', 'outlook.com', 'icloud.com', 'live.com'];
/** Real services whose names happen to be a letter away from those. */
const otherServices = ['mail.com', 'ymail.com', 'gmx.com', 'email.com'];
/** One letter missing, added, wrong, or two swapped. */
const oneSlip = (a: string, b: string) => {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
};
/** The address that was probably meant when the name of a well-known service has one slip in it. */
export const nearEmail = (value: string) => {
  const at = value.lastIndexOf('@');
  const service = value.slice(at + 1).toLowerCase();
  if (at < 1 || !isEmail(value) || mailServices.includes(service) || otherServices.includes(service)) return null;
  const meant = mailServices.find((known) => oneSlip(service, known));
  return meant ? `${value.slice(0, at)}@${meant}` : null;
};
