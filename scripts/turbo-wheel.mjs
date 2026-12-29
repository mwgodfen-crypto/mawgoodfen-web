// Takes the compressor wheel out of the app's launch photograph, so that it can turn on the sign-in pages.
// Three small pictures come out: the surface of the wheel seen straight on (it turns), the light that falls on it
// (it stays where it is) and the opening it is seen through. src/components/turbo.tsx puts them back together.
// Run it again only if public/branding/launch-turbo.webp changes: node scripts/turbo-wheel.mjs
import sharp from 'sharp';

const folder = 'public/branding';
const TOP = 700; // the wheel sits in the lower part of the 1024 by 1536 photograph
const { data, info } = await sharp(`${folder}/launch-turbo.webp`).extract({ left: 0, top: TOP, width: 1024, height: 836 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });

// Traced on the photograph. The nine blade tips, clockwise; two are hidden by the near edge of the inlet.
const tips = [[620, 248], [720, 215], [808, 245], [858, 325], null, null, [618, 543], [530, 450], [537, 335]];
const opening = [[510, 393], [520, 353], [533, 323], [557, 287], [587, 257], [620, 233], [657, 217], [697, 207], [733, 207], [770, 213], [803, 228], [833, 253], [853, 277], [865, 297], [867, 327], [862, 363], [850, 397], [828, 430], [807, 460], [777, 488], [747, 508], [707, 528], [670, 540], [638, 546], [600, 546], [588, 541], [550, 508], [527, 473], [512, 433]];
const hub = { x: 689, y: 360, rx: 49, ry: 47 };

// The flat view of a nine-bladed wheel that lands closest to those tips.
const solve = (M, v) => {
  const n = v.length, A = M.map((row, i) => [...row, v[i]]);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const k = A[j][i] / A[i][i]; for (let c = i; c <= n; c++) A[j][c] -= k * A[i][c]; }
  return A.map((row, i) => row[n] / row[i]);
};
const known = tips.flatMap((tip, k) => (tip ? [[[Math.cos((k * 2 * Math.PI) / 9), Math.sin((k * 2 * Math.PI) / 9), 1], tip]] : []));
const fit = (axis) => solve([0, 1, 2].map((i) => [0, 1, 2].map((j) => known.reduce((sum, [row]) => sum + row[i] * row[j], 0))), [0, 1, 2].map((i) => known.reduce((sum, [row, tip]) => sum + row[i] * tip[axis], 0)));
const [ax, bx, cx] = fit(0), [ay, by, cy] = fit(1);

const at = (x, y, c) => {
  const [px, py] = [Math.min(info.width - 1.001, Math.max(0, x)), Math.min(info.height - 1.001, Math.max(0, y))];
  const [i, j] = [Math.floor(px), Math.floor(py)], [u, v] = [px - i, py - j], g = (a, b) => data[(b * info.width + a) * 3 + c];
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
};
const inOpening = (x, y) => { let inside = false; for (let i = 0, j = opening.length - 1; i < opening.length; j = i++) { const [xi, yi] = opening[i], [xj, yj] = opening[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };
const inHub = (x, y, grow = 1) => ((x - hub.x) / (hub.rx * grow)) ** 2 + ((y - hub.y) / (hub.ry * grow)) ** 2 < 1;

// The wheel by direction and distance from its middle.
const T = 1440, R = 260, blade = T / 9;
const place = (t, r) => { const a = (t * 2 * Math.PI) / T, k = r / (R - 1), u = Math.cos(a) * k, v = Math.sin(a) * k; return [u * ax + v * bx + cx, u * ay + v * by + cy]; };
const seen = new Uint8Array(T * R);
const polar = [0, 1, 2].map(() => new Float32Array(T * R));
for (let r = 0; r < R; r++) for (let t = 0; t < T; t++) {
  const [x, y] = place(t, r);
  seen[r * T + t] = !inHub(x, y, 1.05) && [[0, 0], [5, 3], [3, 5], [-2, 2]].every(([dx, dy]) => inOpening(x + dx, y + dy)) ? 1 : 0;
  for (let c = 0; c < 3; c++) polar[c][r * T + t] = at(x, y, c);
}
// Light is what is left when the blades are averaged away: twice over the width of one blade, from what can be seen.
const average = (line, half) => { const out = new Float64Array(T); let sum = 0; for (let i = -half; i <= half; i++) sum += line[(i + T) % T]; for (let t = 0; t < T; t++) { out[t] = sum; sum += line[(t + half + 1) % T] - line[(t - half + T) % T]; } return out; };
const twice = (line) => average(average(line, blade / 2), blade / 2);
const light = [0, 1, 2].map(() => new Float32Array(T * R));
const surface = [0, 1, 2].map(() => new Float32Array(T * R).fill(-1));
for (let r = 0; r < R; r++) {
  const mask = Float64Array.from({ length: T }, (_, t) => seen[r * T + t]), weight = twice(mask);
  for (let c = 0; c < 3; c++) {
    const sum = twice(Float64Array.from({ length: T }, (_, t) => polar[c][r * T + t] * mask[t]));
    for (let t = 0; t < T; t++) if (weight[t] > 200) { light[c][r * T + t] = sum[t] / weight[t]; if (mask[t]) surface[c][r * T + t] = polar[c][r * T + t] / Math.max(5, sum[t] / weight[t]); }
  }
}
// What was hidden comes from the next blade that is not, and near the middle from a little further out.
for (let c = 0; c < 3; c++) for (let r = R - 1; r >= 0; r--) {
  const row = surface[c].slice(r * T, r * T + T);
  for (let t = 0; t < T; t++) {
    if (row[t] < 0) for (const step of [1, -1, 2, -2, 3, -3, 4, -4]) { const other = row[(t + step * blade + T) % T]; if (other >= 0) { surface[c][r * T + t] = other; break; } }
    if (surface[c][r * T + t] < 0) surface[c][r * T + t] = r + 1 < R ? surface[c][(r + 1) * T + t] : 1;
    if (!light[c][r * T + t]) light[c][r * T + t] = r + 1 < R ? light[c][(r + 1) * T + t] : 20;
  }
}

// Both are drawn seen straight on. The surface is kept at a third of its brightness and the light at three times, so
// neither is cut off; multiplied they give the photograph back.
const SIZE = 480, SCALE = 3;
const draw = (from, factor) => {
  const out = Buffer.alloc(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = ((x + 0.5) / SIZE) * 2 - 1, v = ((y + 0.5) / SIZE) * 2 - 1;
    const r = Math.min(R - 1.001, Math.hypot(u, v) * (R - 1)), t = ((Math.atan2(v, u) / (2 * Math.PI)) * T + T) % T;
    const [r0, t0] = [Math.floor(r), Math.floor(t) % T], [fr, ft] = [r - r0, t - Math.floor(t)], t1 = (t0 + 1) % T;
    for (let c = 0; c < 3; c++) { const g = (a, b) => from[c][b * T + a]; out[(y * SIZE + x) * 3 + c] = Math.min(255, ((g(t0, r0) * (1 - ft) + g(t1, r0) * ft) * (1 - fr) + (g(t0, r0 + 1) * (1 - ft) + g(t1, r0 + 1) * ft) * fr) * factor); }
  }
  return sharp(out, { raw: { width: SIZE, height: SIZE, channels: 3 } });
};
await draw(surface, 255 / SCALE).webp({ quality: 86 }).toFile(`${folder}/turbo-surface.webp`);
await draw(light, SCALE).resize(160).webp({ quality: 88 }).toFile(`${folder}/turbo-light.webp`);

const box = { left: 500, top: 197, width: 376, height: 358 };
const outline = opening.map(([x, y]) => `${x - box.left},${y - box.top}`).join(' ');
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}"><mask id="m"><rect width="100%" height="100%" fill="#000"/><polygon points="${outline}" fill="#fff" stroke="#000" stroke-width="3"/><ellipse cx="${hub.x - box.left}" cy="${hub.y - box.top}" rx="${hub.rx}" ry="${hub.ry}" fill="#000"/></mask><rect width="100%" height="100%" fill="#fff" mask="url(#m)"/></svg>`))
  .blur(1).webp({ alphaQuality: 90, quality: 40 }).toFile(`${folder}/turbo-opening.webp`);

const UNIT = 170, percent = (value, of) => `${((value / of) * 100).toFixed(3)}%`;
console.log('opening', { left: percent(box.left, 1024), top: percent(box.top + TOP, 1536), width: percent(box.width, 1024), height: percent(box.height, 1536) });
console.log('wheel in the opening', { left: percent(cx - box.left - UNIT, box.width), top: percent(cy - box.top - UNIT, box.height), width: percent(UNIT * 2, box.width), height: percent(UNIT * 2, box.height) });
console.log(`matrix(${[ax, ay, bx, by].map((v) => (v / UNIT).toFixed(4)).join(',')},0,0)`);
