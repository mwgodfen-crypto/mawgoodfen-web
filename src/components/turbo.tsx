'use client';
/* eslint-disable @next/next/no-img-element -- fixed local artwork */
import { animate, motion, type MotionValue, useInView, useMotionValue, useReducedMotionConfig, useScroll, useSpring, useTransform, useVelocity } from 'motion/react';
import { useCallback, useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

const coasting = { duration: 3.6, ease: [0.14, 0.72, 0.2, 1] as const };

/**
 * The turbocharger of the app's launch screen, filling the box around it. Its wheel really turns: it runs down when the
 * page opens, turns for as long as "running" says the site is working, and gives a turn to a passing pointer.
 *
 * The wheel was taken out of the photograph by scripts/turbo-wheel.mjs. Its surface turns while the light on it stays,
 * and it always stops where the photograph has it, so at rest only the photograph is seen.
 */
export function Turbo({ running = false, className }: { running?: boolean; className?: string }) {
  const still = useReducedMotionConfig();
  const wheel = useRef<HTMLDivElement>(null);
  const angle = useMotionValue(0);
  const shown = useMotionValue(0);
  const stop = useRef<() => void>(() => {});
  const busy = useRef(running);

  const coast = useCallback((turns: number) => {
    stop.current();
    const end = (Math.ceil(angle.get() / 360) + turns) * 360;
    shown.set(1);
    const run = animate(angle, end, { ...coasting, onComplete: () => { void animate(shown, 0, { duration: 0.35 }); } });
    stop.current = () => run.stop();
  }, [angle, shown]);

  useEffect(() => {
    if (still) return;
    let gone = false;
    const pictures = [...(wheel.current?.querySelectorAll('img') ?? [])].map((img) => img.decode());
    void Promise.all(pictures).then(() => { if (!gone && !busy.current) coast(4); }, () => {});
    return () => { gone = true; stop.current(); };
  }, [still, coast]);

  useEffect(() => {
    if (still || busy.current === running) { busy.current = running; return; }
    busy.current = running;
    if (!running) return coast(2);
    stop.current();
    shown.set(1);
    const from = angle.get();
    let run = animate(angle, from + 560, { duration: 0.75, ease: 'easeIn', onComplete: () => { run = animate(angle, from + 560 + 360 * 1000, { duration: 240, ease: 'linear' }); } });
    stop.current = () => run.stop();
  }, [running, still, angle, shown, coast]);

  return (
    <div aria-hidden className={cn('absolute inset-0 overflow-hidden [container-type:size]', className)} onPointerEnter={() => { if (!still && !busy.current && !shown.get()) coast(1); }}>
      <Picture ref={wheel} angle={angle} shown={shown} first className="settle max-lg:-bottom-14" />
    </div>
  );
}

/** The same turbocharger, turned by the reader: its wheel follows the page as it scrolls and rests when the page does. */
export function ScrollTurbo({ className }: { className?: string }) {
  const still = useReducedMotionConfig();
  const box = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ['start end', 'end start'] });
  const angle = useSpring(useTransform(scrollYProgress, [0, 1], [0, 1080]), { stiffness: 60, damping: 18, mass: 0.6 });
  const near = useInView(box, { once: true, margin: '600px' });
  return (
    <div ref={box} aria-hidden className={cn('absolute inset-0 overflow-hidden [container-type:size]', className)}>
      {near && <Picture angle={angle} shown={still ? 0 : 1} />}
    </div>
  );
}

function Picture({ ref, angle, shown, first, className }: { ref?: React.Ref<HTMLDivElement>; angle: MotionValue<number>; shown: MotionValue<number> | number; /** What the page opens with. */ first?: boolean; className?: string }) {
  // The faster it turns, the more the blades run into each other.
  const sharp = useTransform(useVelocity(angle), [-1500, -240, 0, 240, 1500], [0.32, 0.85, 1, 0.85, 0.32]);
  return (
    <div className={cn('absolute bottom-0 left-1/2 aspect-[2/3] w-[max(100cqw,66.667cqh)] -translate-x-1/2 ltr:-scale-x-100', className)}>
      <img src="/branding/launch-turbo.webp" alt="" fetchPriority={first ? 'high' : 'low'} className="absolute inset-0 size-full" />
      <motion.div ref={ref} style={{ opacity: shown }} className="absolute left-[48.828%] top-[58.398%] h-[23.307%] w-[36.719%] bg-[#08090d] [mask-image:url(/branding/turbo-opening.webp)] [mask-size:100%_100%]">
        <div className="absolute left-[5.874%] top-[1.048%] isolate h-[94.972%] w-[90.426%] overflow-hidden rounded-full bg-[#555] [transform:matrix(-0.4807,-0.7332,0.8263,-0.6451,0,0)]">
          <motion.img src="/branding/turbo-surface.webp" alt="" style={{ rotate: angle, opacity: sharp }} className="absolute inset-0 size-full max-w-none" />
          <img src="/branding/turbo-light.webp" alt="" className="absolute inset-0 size-full max-w-none mix-blend-multiply" />
        </div>
      </motion.div>
    </div>
  );
}
