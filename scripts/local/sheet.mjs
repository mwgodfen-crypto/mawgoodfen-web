// node scripts/local/sheet.mjs <out> <height> <picture...>: puts pictures side by side for a quick look.
import { join } from 'node:path';
import sharp from 'sharp';
import { local } from './config.mjs';
const [out, height, ...names] = process.argv.slice(2);
const at = (name) => join(local, 'shots', `${name}.png`);
const parts = await Promise.all(names.map(async (name) => {
  const m = await sharp(at(name)).metadata();
  const h = Math.min(m.height, Number(height));
  return { input: await sharp(at(name)).extract({ left: 0, top: 0, width: m.width, height: h }).toBuffer(), w: m.width, h };
}));
let left = 0;
const composite = parts.map((p) => { const at = left; left += p.w + 14; return { input: p.input, left: at, top: 0 }; });
await sharp({ create: { width: left - 14, height: Math.max(...parts.map((p) => p.h)), channels: 3, background: '#777' } }).composite(composite).png().toFile(at(out));
