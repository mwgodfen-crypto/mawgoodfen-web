// Next.js replaces these names at build time, so each one has to be written out in full.
export const env = {
  version: process.env.NEXT_PUBLIC_VERSION ?? '',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, ''),
  identityLinking: process.env.NEXT_PUBLIC_AUTH_IDENTITY_LINKING === 'true',
  termsUrl: process.env.NEXT_PUBLIC_TERMS_URL ?? '',
  guidelinesUrl: process.env.NEXT_PUBLIC_GUIDELINES_URL ?? '',
  socialUrl: process.env.NEXT_PUBLIC_SOCIAL_URL ?? '',
  passkeys: process.env.NEXT_PUBLIC_AUTH_PASSKEYS === 'true',
  tileUrl: process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileCredit: process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION || '© OpenStreetMap contributors',
};
