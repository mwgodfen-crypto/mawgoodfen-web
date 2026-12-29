import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import { Shell } from '@/components/shell';
import { holdEarly } from '@/lib/early';
import { applyTheme, htmlAttributes, parsePreferences, preferencesCookie } from '@/lib/preferences';
import './globals.css';
import { Providers } from './providers';

const read = async () =>
  parsePreferences((await cookies()).get(preferencesCookie)?.value, (await headers()).get('accept-language') ?? '');

export async function generateMetadata(): Promise<Metadata> {
  const arabic = (await read()).locale === 'ar';
  const name = arabic ? 'موجود فين؟' : 'Mawgood Fen';
  return {
    title: { default: name, template: `%s · ${name}` },
    description: arabic
      ? 'اطلب قطعة غيار عربيتك وقارن عروض المحلات القريبة منك.'
      : 'Request the part your car needs and compare offers from nearby stores.',
    icons: { icon: '/branding/app-icon.svg', apple: '/branding/app-icon-1024.png' },
  };
}
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F3EF' },
    { media: '(prefers-color-scheme: dark)', color: '#10131B' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const preferences = await read();
  const { theme, schedule, darkStart, darkEnd, reduceMotion } = preferences;
  const script = `(${applyTheme.toString()})(${JSON.stringify({ theme, schedule, darkStart, darkEnd, reduceMotion })});${holdEarly}`;
  return (
    <html {...htmlAttributes(preferences)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </head>
      <body>
        <Providers preferences={preferences}>
          {/* No Suspense around the page: a session arriving before the page is connected would make React erase it and draw it again. */}
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
