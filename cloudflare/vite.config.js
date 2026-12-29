import { cloudflare } from '@cloudflare/vite-plugin';
import vinext from 'vinext';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vinext(), cloudflare({ viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] } })],
  // The site's libraries live one folder up, next to another copy of React. Only this folder's copy may be used.
  resolve: { dedupe: ['react', 'react-dom'] },
  define: { __SITE_ORIGIN__: JSON.stringify(process.env.NEXT_PUBLIC_SITE_URL), __RELEASE__: JSON.stringify(process.env.FEN_RELEASE) },
  build: { sourcemap: false },
});
