// Runs the local copy in Cloudflare's own runtime on this computer: http://127.0.0.1:3302
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const child = spawn(process.execPath, [resolve(import.meta.dirname, 'node_modules/wrangler/bin/wrangler.js'), 'pages', 'dev', '--ip', '127.0.0.1', '--port', '3302', '--show-interactive-dev-session=false'], {
  cwd: resolve(import.meta.dirname, 'output/local'), stdio: 'inherit', windowsHide: true,
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false', CI: '1' },
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill());
child.on('exit', (code) => process.exit(code ?? 0));
