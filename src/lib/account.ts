'use client';
import type { User } from '@supabase/supabase-js';
import { env } from './env';
import { FenError } from './errors';
import { validPhone } from './format';
import type { Row } from './row';
import { removeFiles, rpc, supabase, upload } from './supabase';

const consentVersion = 'phase2-v1';

export type Identity = {
  id: string;
  email: string | null;
  phone: string | null;
  contactMobile: string | null;
  providers: string[];
  suggestedName: string | null;
  providerPhoto: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
};
export type Store = { id: string; name: string };
export type Profile = { name: string | null; stores: Store[]; deleting: boolean; avatarUrl: string | null };

const phoneOrNull = (value: unknown) => (typeof value === 'string' && validPhone(value) ? value : null);

export function toIdentity(user: User): Identity {
  const meta = user.user_metadata ?? {};
  const name = [meta.full_name, meta.name].find((v): v is string => typeof v === 'string' && v.trim().length >= 2);
  const photo = [meta.avatar_url, meta.picture].find((v): v is string => {
    try {
      const url = new URL(String(v));
      return url.protocol === 'https:' && /(^|\.)googleusercontent\.com$/.test(url.hostname);
    } catch {
      return false;
    }
  });
  const phone = user.phone ? (user.phone.startsWith('+') ? user.phone : `+${user.phone}`) : null;
  return {
    id: user.id,
    email: user.email || null,
    phone: phoneOrNull(phone),
    contactMobile: phoneOrNull(meta.contact_mobile) ?? phoneOrNull(phone),
    providers: [...new Set(user.identities?.map((i) => i.provider) ?? (user.app_metadata.providers as string[] | undefined) ?? [])],
    suggestedName: name?.trim().slice(0, 80).trim() ?? null,
    providerPhoto: photo ?? null,
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
    emailVerified: Boolean(user.email_confirmed_at),
    phoneVerified: Boolean(user.phone_confirmed_at),
  };
}

export const needsGoogleDetails = (user: Identity, profile: Profile | null | undefined) =>
  user.providers.includes('google') && (!profile?.name || !user.contactMobile);

/** Where email links and Google return to. The page itself is chosen after the session is ready. */
export const callbackUrl = (next = '') =>
  `${env.siteUrl || window.location.origin}/account/callback${next ? `?next=${encodeURIComponent(next)}` : ''}`;

const auth = () => supabase().auth;
async function must<T extends { error: unknown }>(result: Promise<T>): Promise<T> {
  const value = await result;
  if (value.error) throw value.error;
  return value;
}

export async function currentUser(): Promise<User> {
  const { data } = await auth().getSession();
  if (!data.session) throw new FenError('AUTH_REQUIRED');
  return data.session.user;
}

/** Checks the password, then emails a six-digit code. The person is signed in only once the code is entered. */
export async function signIn(email: string, password: string) {
  const { error } = await auth().signInWithPassword({ email, password });
  if (error) {
    if (!`${error.code} ${error.message}`.includes('EMAIL_CODE_REQUIRED')) throw error;
  } else {
    // Without the server's sign-in hook the password alone opens a session. End it, so both steps are always needed.
    await auth().signOut({ scope: 'local' });
  }
  await sendEmailCode(email);
}
export const sendEmailCode = (email: string) => must(auth().signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: callbackUrl() } }));
export const verifyEmailCode = (email: string, token: string) => must(auth().verifyOtp({ email, token, type: 'email' }));
export async function register(email: string, password: string, mobile: string): Promise<boolean> {
  const { data } = await must(
    auth().signUp({ email, password, options: { data: { contact_mobile: mobile }, emailRedirectTo: callbackUrl() } }),
  );
  return Boolean(data.session);
}
export const verifySignupCode = (email: string, token: string) => must(auth().verifyOtp({ email, token, type: 'signup' }));
export const resendSignupCode = (email: string) => must(auth().resend({ email, type: 'signup', options: { emailRedirectTo: callbackUrl() } }));
/** The link in our emails carries its own proof, so it works in whichever browser the phone opens it, not only where it was asked for. */
export const openEmailLink = (hash: string, type: 'email' | 'recovery') => must(auth().verifyOtp({ token_hash: hash, type }));
export const sendPasswordReset = (email: string) => must(auth().resetPasswordForEmail(email, { redirectTo: callbackUrl() }));
export const setPassword = (password: string) => must(auth().updateUser({ password }));
export async function signInWithGoogle(next: string) {
  const { error } = await auth().signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callbackUrl(next), queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new FenError('OAUTH_FAILED');
}
/** Public sign-in settings: which providers are switched on for this project. */
export async function googleEnabled(): Promise<boolean> {
  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: env.supabaseKey },
      signal: AbortSignal.timeout(8000),
    });
    const settings = (await response.json()) as { external?: Record<string, boolean> };
    return response.ok && settings.external?.google === true;
  } catch {
    return false;
  }
}
/** Adds Google to the signed-in account. The browser leaves for Google and comes back to the account page. */
export async function linkGoogle() {
  await requireSecondFactor();
  if (!env.identityLinking || !(await googleEnabled())) throw new FenError('IDENTITY_LINKING_UNAVAILABLE');
  const { error } = await auth().linkIdentity({ provider: 'google', options: { redirectTo: callbackUrl('/account/profile') } });
  if (error) throw error.code === 'manual_linking_disabled' ? error : new FenError('IDENTITY_LINKING_FAILED');
}
export const passkeys = async () => (await must(auth().passkey.list())).data ?? [];
export const removePasskey = (passkeyId: string) => must(auth().passkey.delete({ passkeyId }));
export async function addPasskey() {
  await requireSecondFactor();
  const { error } = await auth().registerPasskey();
  if (error) throw error.name === 'NotAllowedError' || /cancel|abort|not allowed/i.test(error.message) ? new FenError('PASSKEY_CANCELLED') : error;
}
/** The photo Google shared, or null when it cannot be fetched. */
export async function providerPhoto(url: string): Promise<Blob | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000), referrerPolicy: 'no-referrer' });
    const blob = await response.blob();
    return response.ok && blob.size <= 5 * 1024 * 1024 ? blob : null;
  } catch {
    return null;
  }
}
export const signOut = () => must(auth().signOut({ scope: 'local' }));
export const signOutEverywhere = () => must(auth().signOut({ scope: 'global' }));

export async function secondFactorPending(): Promise<boolean> {
  const { data } = await auth().mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
}
async function requireSecondFactor() {
  if (await secondFactorPending()) throw new FenError('MFA_REQUIRED');
}
export async function secondFactors() {
  const { data } = await must(auth().mfa.listFactors());
  return (data?.all ?? []).filter((factor) => factor.factor_type === 'totp');
}
export async function verifySecondFactor(code: string) {
  const factor = (await secondFactors()).find((f) => f.status === 'verified');
  if (!factor) throw new FenError('MFA_MISSING');
  await must(auth().mfa.challengeAndVerify({ factorId: factor.id, code }));
}
export async function startAuthenticator() {
  // Abandoned setups would block a new QR code.
  for (const factor of await secondFactors()) if (factor.status !== 'verified') await must(auth().mfa.unenroll({ factorId: factor.id }));
  const { data } = await must(
    auth().mfa.enroll({ factorType: 'totp', issuer: 'Mawgood Fen', friendlyName: `Authenticator ${Date.now()}` }),
  );
  if (!data || data.type !== 'totp') throw new FenError('MFA_UNAVAILABLE');
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}
export const finishAuthenticator = (factorId: string, code: string) => must(auth().mfa.challengeAndVerify({ factorId, code }));
export const removeFactor = (factorId: string) => must(auth().mfa.unenroll({ factorId }));

export async function getProfile(): Promise<Profile> {
  const user = await currentUser();
  const db = supabase();
  const [profile, capabilities] = await Promise.all([
    db.from('profiles').select('display_name, avatar_updated_at').eq('id', user.id).maybeSingle(),
    db.rpc('account_capabilities').single<{ merchant_stores: Store[]; deleting: boolean }>(),
  ]);
  if (profile.error) throw profile.error;
  if (capabilities.error) throw capabilities.error;
  let avatarUrl: string | null = null;
  if (profile.data?.avatar_updated_at) {
    const { data } = await db.storage.from('avatars').createSignedUrl(`${user.id}/avatar.jpg`, 3600);
    avatarUrl = data?.signedUrl ?? null;
  }
  return {
    name: (profile.data?.display_name as string | null) ?? null,
    stores: capabilities.data.merchant_stores,
    deleting: capabilities.data.deleting,
    avatarUrl,
  };
}
export async function saveProfile(name: string, mobile?: string) {
  await rpc('complete_profile', { p_name: name, p_consent_version: consentVersion });
  if (mobile) await must(auth().updateUser({ data: { contact_mobile: mobile } }));
}
export async function sendGoogleLoginEmail(language: string) {
  await supabase().functions.invoke('google-login-email', { body: { language } });
}
export async function uploadAvatar(jpeg: Blob) {
  const user = await currentUser();
  await upload('avatars', `${user.id}/avatar.jpg`, jpeg);
  await rpc('set_profile_avatar', { p_present: true });
}
export async function removeAvatar() {
  const user = await currentUser();
  await removeFiles('avatars', [`${user.id}/avatar.jpg`]);
  await rpc('set_profile_avatar', { p_present: false });
}

export async function exportProfile() {
  const active = await currentUser();
  await requireSecondFactor();
  const { data } = await must(auth().getUser());
  const user = data.user;
  if (user?.id !== active.id) throw new FenError('AUTH_REQUIRED');
  const { data: profile, error } = await supabase()
    .from('profiles')
    .select('display_name, consent_version, consented_at, avatar_updated_at')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  return {
    format_version: 1,
    exported_at: new Date().toISOString(),
    account: {
      id: user.id,
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at,
      email: user.email,
      email_confirmed_at: user.email_confirmed_at,
      phone: user.phone,
      phone_confirmed_at: user.phone_confirmed_at,
      contact_phone: phoneOrNull(user.user_metadata.contact_mobile),
      sign_in_methods: [...new Set(user.identities?.map((i) => i.provider) ?? [])],
    },
    profile,
  };
}
export async function deleteAccount(expectedUserId: string) {
  await requireSecondFactor();
  if ((await currentUser()).id !== expectedUserId) throw new FenError('AUTH_REQUIRED');
  const { data, error } = await supabase().functions.invoke<{ code?: string }>('delete-account', {
    body: { expected_user_id: expectedUserId },
  });
  if (error) throw new FenError((error as { context?: Response }).context?.status === 401 ? 'AUTH_REQUIRED' : 'DELETION_RETRY');
  if (data?.code !== 'DELETED') throw new FenError('DELETION_RETRY');
  await auth().signOut({ scope: 'local' });
}

export const changeEmail = (email: string) => must(auth().updateUser({ email }, { emailRedirectTo: callbackUrl() }));
/** False while the other address still has to confirm. */
export const confirmEmailChange = async (email: string, token: string) =>
  Boolean((await must(auth().verifyOtp({ email, token, type: 'email_change' }))).data.session);
export const requestReauthentication = () => must(auth().reauthenticate());
export async function changePassword(password: string, nonce?: string) {
  const { error } = await auth().updateUser(nonce ? { password, nonce } : { password });
  if (error?.code === 'reauthentication_needed') throw new FenError('REAUTH_REQUIRED');
  if (error) throw error;
}

export type ApplicationFile = 'verification' | 'logo' | 'photo';
export const applicationFiles: ApplicationFile[] = ['verification', 'logo', 'photo'];
export async function getCategories(): Promise<Row[]> {
  const { data, error } = await supabase().from('categories').select('id,name_ar,name_en').eq('enabled', true).order('id');
  if (error) throw error;
  return data;
}
export async function getApplication(): Promise<Row | null> {
  const user = await currentUser();
  const { data, error } = await supabase()
    .from('stores')
    .select(
      '*,store_branches(position,address,opening_hours,latitude,longitude),store_verifications(document_path,logo_path,photo_path,review_note)',
    )
    .eq('owner_id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data || !['draft', 'rejected'].includes(data.status as string)) return data;
  const prefix = `${user.id}/${data.id as string}`;
  const files = await supabase().storage.from('merchant-applications').list(prefix);
  if (files.error) throw files.error;
  const names = new Set(files.data.map((file) => file.name));
  return { ...data, uploaded_files: Object.fromEntries(applicationFiles.filter((k) => names.has(k)).map((k) => [k, `${prefix}/${k}`])) };
}
export const saveApplication = (store: Row, branches: Row[]) => rpc<string>('save_merchant_application', { p_store: store, p_branches: branches });
export async function uploadApplicationFile(store: string, kind: ApplicationFile, file: Blob) {
  const path = `${(await currentUser()).id}/${store}/${kind}`;
  await upload('merchant-applications', path, file);
  return path;
}
export const submitApplication = (files: Partial<Record<ApplicationFile, string>>) =>
  rpc('submit_merchant_application', { p_document: files.verification, p_logo: files.logo, p_photo: files.photo });
