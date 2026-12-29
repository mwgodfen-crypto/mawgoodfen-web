/* eslint-disable @next/next/no-img-element -- small local SVG files need no optimisation */
import { cn } from '@/lib/cn';

import { Disc } from './disc';

export { BrandMark } from './logo';

/** The photographs of the app. */
export type StageArt = 'onboarding-parts' | 'onboarding-offers' | 'onboarding-stores' | 'intro-compare-parts' | 'intro-nearby-stores' | 'brake-assembly';
/** A photograph in the size its place needs: phones get the light copy. */
export const artSet = (art: string) => ({ src: `/illustrations/${art}.webp`, srcSet: `/illustrations/${art}-720.webp 720w, /illustrations/${art}.webp 1200w` });
const framed = 'settle size-full object-cover object-[50%_34%]';
/** A photograph on the far side of something dark, melting into it. Its box sets the size. */
export const Shot = ({ art, className, spin, wide }: { art: StageArt; className?: string; /** The disc in "onboarding-parts" turns when the page opens. */ spin?: boolean; /** Only wide screens show it, so phones do not load it. */ wide?: boolean }) => (
  <div aria-hidden className={cn('stage-art overflow-hidden', className)}><picture className="contents">{wide && <source media="(max-width:63.99rem)" srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" />}<img {...artSet(art)} sizes="(min-width:64rem) 60vw, 100vw" alt="" className={framed} /></picture>{spin && <Disc className={cn('absolute inset-0', framed)} />}</div>
);

/** The dark panel used for what matters most on a page. */
export function Panel({ className, art, dim, spin, children }: { className?: string; art?: StageArt; spin?: boolean; /** Words stand on the photograph itself. */ dim?: boolean; children?: React.ReactNode }) {
  return (
    <div className={cn('relative isolate overflow-hidden shot-edge rounded-hero bg-[#0a0d18] text-on-navy shadow-raised', className)}>
      {art && <Shot art={art} spin={spin} className={cn('stage-side absolute inset-y-0 end-0 -z-10 w-[62%] lg:w-[56%]', dim ? 'opacity-30' : 'max-lg:opacity-55')} />}
      {children}
    </div>
  );
}
const cutouts: Record<string, [art: string, position: string, size: string]> = { brakes: ['parts-hero', '55% 40%', '125%'], filters: ['automotive', '32% 100%', '240%'], suspension: ['automotive', '96% 0%', '215%'] };
/** What kind of part a request is for, as a photograph where the app has one. */
export function PartThumb({ group, size = 60, children }: { group: string; size?: number; /** Shown for kinds without a photograph. */ children: React.ReactNode }) {
  const cut = cutouts[group];
  return cut ? <span aria-hidden className="flex-none rounded-control bg-no-repeat" style={{ width: size, height: size, backgroundImage: `url(/illustrations/${cut[0]}.webp),radial-gradient(circle at 50% 30%,#2a3048,#0c0f1b 75%)`, backgroundPosition: `${cut[1]},0 0`, backgroundSize: `${cut[2]},100% 100%` }} /> : children;
}
export function Avatar({ name, url, size = 40 }: { name?: string | null; url?: string | null; size?: number }) {
  return url ? (
    <img src={url} alt="" width={size} height={size} className="flex-none rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className="grid flex-none place-items-center rounded-full bg-[linear-gradient(145deg,#4a5274,#161b2e)] font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {name?.trim() ? [...name.trim()][0]!.toUpperCase() : <span className="fen-icon">{'\uf47d'}</span>}
    </span>
  );
}
