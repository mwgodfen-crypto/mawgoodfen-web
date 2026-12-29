'use client';
import { animate, useMotionValue, useReducedMotionConfig } from 'motion/react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import shape from './disc-shape.json';

const [width, height] = shape.photo as [number, number];
const vertex = `#version 300 es
in vec4 at; uniform vec2 photo; uniform vec4 box; out vec2 place; out vec2 lit;
void main(){ place = at.zw; lit = (at.xy - box.xy) / (box.zw - box.xy); vec2 p = at.xy / photo * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0, 1); }`;
// The metal under the light. The faster it turns, the more places each point has been in since the last picture.
const fragment = `#version 300 es
precision highp float; in vec2 place; in vec2 lit; uniform sampler2D surface; uniform sampler2D light; uniform float turn; uniform float trail; out vec4 colour;
void main(){ float s = 0.; for (int i = 0; i < 24; i++) { float t = texture(surface, vec2(place.x - turn + trail * (float(i) / 23. - .5), place.y)).r; s += t * t * 2.; }
vec4 l = texture(light, lit); colour = vec4(min(l.rgb * s / 24., 1.) * l.a, l.a); }`;

/** The three parts that turn, as rings of small squares lying where the photograph has them. */
function rings() {
  const out: number[] = [];
  const through = (m: number[], r: number, a: number) => {
    const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
    const w = m[6]! * x + m[7]! * y + m[8]!;
    return [(m[0]! * x + m[1]! * y + m[2]!) / w, (m[3]! * x + m[4]! * y + m[5]!) / w] as const;
  };
  const [k, dx, dy] = shape.back as [number, number, number];
  const all = shape.rows.reduce((sum, rows) => sum + rows, 0);
  const parts: [from: number, to: number, place: (r: number, a: number) => readonly [number, number]][] = [
    [shape.faceFrom, shape.faceTo, (r, a) => through(shape.face, r, a)],
    [shape.middleFrom, shape.middleTo, (r, a) => through(shape.middle, r, a)],
    [shape.slit[0]!, shape.slit[1]!, (s, a) => { const [x, y] = through(shape.face, 1 + (k - 1) * s, a); return [x + dx * s, y + dy * s]; }],
  ];
  // The vanes come first: on the right they lie behind the face.
  for (const part of [2, 0, 1]) {
    const [from, to, place] = parts[part]!;
    const rows = shape.rows[part]!;
    const above = shape.rows.slice(0, part).reduce((sum, n) => sum + n, 0);
    const [deep, round] = [6, 240];
    const corner = (i: number, j: number) => { const [u, v] = [j / round, i / deep]; return [...place(from + (to - from) * v, u * 2 * Math.PI), u, (above + 0.5 + v * (rows - 1)) / all]; };
    for (let i = 0; i < deep; i++) for (let j = 0; j < round; j++) out.push(...corner(i, j), ...corner(i + 1, j), ...corner(i, j + 1), ...corner(i, j + 1), ...corner(i + 1, j), ...corner(i + 1, j + 1));
  }
  return new Float32Array(out);
}

const picture = async (name: string) => { const img = new Image(); img.src = `/illustrations/${name}.webp`; await img.decode(); return img; };

/** Draws the disc turned by a part of a turn, or gives nothing where the browser cannot. */
function painter(canvas: HTMLCanvasElement, surface: HTMLImageElement, light: HTMLImageElement) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const mesh = rings();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'at');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0);
  [surface, light].forEach((img, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, unit ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  });
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform1i(uniform('surface'), 0);
  gl.uniform1i(uniform('light'), 1);
  gl.uniform2f(uniform('photo'), width, height);
  gl.uniform4f(uniform('box'), ...(shape.box as [number, number, number, number]));
  const [turn, trail] = [uniform('turn'), uniform('trail')];
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return {
    draw: (turned: number, moved: number) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(turn, turned % 1);
      gl.uniform1f(trail, Math.min(0.06, moved * 0.8));
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 4);
    },
    free: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}

/**
 * The brake disc in the photograph at the top of Home. It turns when the page opens and runs down to where the photograph
 * has it, and gives a turn to a passing pointer. The caliper, the light and everything else stay: they are the photograph,
 * which lies underneath with the same classes. The pictures come from scripts/brake-disc.py.
 */
export function Disc({ className }: { className?: string }) {
  const still = useReducedMotionConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  const turned = useMotionValue(0);
  useEffect(() => {
    const canvas = ref.current;
    if (still || !canvas) return;
    let gone = false;
    let run: { stop: () => void } | undefined;
    let free = () => {};
    const host = canvas.closest('.drift-box, .shot-edge');
    void Promise.all([picture('disc-surface'), picture('disc-light')]).then(([surface, light]) => {
      if (gone) return;
      // As many points as the photograph has on this screen, and never more than it has itself.
      const seen = Math.max(canvas.clientWidth, (canvas.clientHeight * width) / height) * Math.min(devicePixelRatio, 2);
      canvas.width = Math.min(width, Math.round(seen));
      canvas.height = Math.round((canvas.width * height) / width);
      const paint = painter(canvas, surface, light);
      if (!paint) return;
      let turning = false;
      const spin = (turns: number, duration: number) => {
        turning = true;
        canvas.style.opacity = '1';
        let last = turned.get();
        let pictures = 0;
        const began = performance.now();
        const end = Math.round(last) + turns;
        run = animate(turned, end, {
          duration, ease: [0.12, 0.62, 0.22, 1],
          onUpdate: (now) => {
            paint.draw(now, Math.abs(now - last));
            last = now;
            // A computer that cannot keep up gets the photograph as it is.
            if (++pictures === 12 && performance.now() - began > 1200) { run?.stop(); turned.set(0); canvas.style.opacity = '0'; }
          },
          onComplete: () => { turning = false; canvas.style.opacity = '0'; },
        });
      };
      const nudge = () => { if (!turning) spin(1, 2.6); };
      spin(5, 5);
      host?.addEventListener('pointerenter', nudge);
      free = () => { host?.removeEventListener('pointerenter', nudge); paint.free(); };
    }, () => {});
    return () => { gone = true; run?.stop(); free(); };
  }, [still, turned]);
  return <canvas ref={ref} aria-hidden data-disc className={cn('transition-opacity duration-300', className)} style={{ opacity: 0 }} />;
}
