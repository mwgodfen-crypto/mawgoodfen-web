import type { NextConfig } from 'next';
import { version } from './package.json';

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const socket = supabase.replace(/^http/, 'ws');
const tiles = new URL((process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png').replace(/[{}]/g, '')).origin;
const dev = process.env.NODE_ENV !== 'production';

const csp = [
  "default-src 'self'",
  // Next.js streams its page data through inline scripts.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${supabase} ${tiles} https://*.googleusercontent.com`,
  "font-src 'self'",
  "media-src 'self' blob:",
  `connect-src 'self' ${supabase} ${socket} https://*.googleusercontent.com${dev ? ' ws:' : ''}`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const config: NextConfig = {
  distDir: process.env.WEB_DIST_DIR || '.next',
  allowedDevOrigins: ['127.0.0.1'],
  poweredByHeader: false,
  reactStrictMode: true,
  env: { NEXT_PUBLIC_VERSION: version },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self)' },
        ],
      },
    ];
  },
};

export default config;
