'use client';
import { type RefObject, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useFormat } from '@/app/providers';
import { Icon } from './icon';

export const isStill = () => document.documentElement.classList.contains('still');

const listen = (changed: () => void) => {
  window.addEventListener('scroll', changed, { passive: true });
  window.addEventListener('resize', changed);
  return () => {
    window.removeEventListener('scroll', changed);
    window.removeEventListener('resize', changed);
  };
};
/** True once the page is scrolled further than this. Draws again only when the answer changes. */
export const useScrolled = (past: number | (() => number)) =>
  useSyncExternalStore(listen, () => window.scrollY > (typeof past === 'number' ? past : past()), () => false);

/**
 * Tells the styles which way the reader went, before the browser draws the change (see "From page to page" in globals.css).
 * React leaves the browser's own Back button alone, so there the page before comes in from its side by itself.
 */
export function useWay(path: string, box: RefObject<HTMLElement | null>, /** Leads deeper than the menu does. */ inner: boolean, /** Has no bar at the top. */ uncut: boolean) {
  const last = useRef(path);
  const popped = useRef(false);
  useEffect(() => {
    // The page may be changed before "popstate" gets here, so where the browser says it earlier, that is what counts.
    const { navigation } = window as { navigation?: EventTarget };
    if (navigation) {
      const go = (e: Event) => {
        const { navigationType, destination } = e as Event & { navigationType: string; destination: { url: string } };
        if (navigationType === 'traverse') popped.current = new URL(destination.url).pathname !== last.current;
        else if (navigationType === 'push') popped.current = false;
      };
      navigation.addEventListener('navigate', go);
      return () => navigation.removeEventListener('navigate', go);
    }
    const pop = () => { popped.current = window.location.pathname !== last.current; };
    window.addEventListener('popstate', pop, true);
    return () => window.removeEventListener('popstate', pop, true);
  }, []);
  useLayoutEffect(() => {
    if (last.current === path) return;
    last.current = path;
    const root = document.documentElement;
    root.dataset.way = inner ? 'on' : 'up';
    root.toggleAttribute('data-uncut', uncut);
    if (popped.current && !isStill()) box.current?.animate([{ opacity: 0, transform: `translateX(${root.dir === 'rtl' ? 34 : -34}px)` }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
    popped.current = false;
  }, [path, box, inner, uncut]);
}

const arriving = '.stagger>*,.rounded-card:not(.skeleton),section>h2,[data-arrive]';
/** Titles slide in from where reading starts, cards with a photograph come forward, everything else rises. */
const wayIn = (element: Element): Keyframe => {
  if (element.tagName === 'H2') return { opacity: 0, transform: `translateX(${document.documentElement.dir === 'rtl' ? 30 : -30}px)` };
  if (element.querySelector('img')) return { opacity: 0, transform: 'translateY(44px) scale(.93)' };
  return { opacity: 0, transform: 'translateY(26px)' };
};
/**
 * Cards and rows below the edge of the screen arrive as the reader gets to them, once.
 * What is already on screen is never hidden, and nothing is hidden when motion is off, so no content depends on this.
 */
export function useArrivals(box: RefObject<HTMLElement | null>, off: boolean) {
  useEffect(() => {
    const root = box.current;
    if (!root || off) return;
    const waiting = new Map<Element, Animation>();
    const seen = new WeakSet<Element>();
    const settle = (element: Element, order: number | null) => {
      const animation = waiting.get(element);
      waiting.delete(element);
      watcher.unobserve(element);
      if (!animation) return;
      if (order === null) return animation.cancel();
      animation.effect?.updateTiming({ delay: Math.min(order, 6) * 50 });
      animation.play();
    };
    // Everything above the screen counts as reached, so a jump to the end leaves nothing hidden on the way back.
    const watcher = new IntersectionObserver((entries) => {
      let order = 0;
      for (const entry of entries) if (entry.isIntersecting) settle(entry.target, isStill() || entry.boundingClientRect.bottom < 0 ? null : order++);
    }, { rootMargin: '1000000px 0px -24px 0px' });
    let frame = 0;
    const look = () => {
      frame = 0;
      for (const element of waiting.keys()) if (!element.isConnected) settle(element, null);
      if (isStill()) return;
      for (const element of root.querySelectorAll(arriving)) {
        if (seen.has(element)) continue;
        const place = element.getBoundingClientRect();
        if (!place.width) continue;
        seen.add(element);
        if (place.top < window.innerHeight - 24) continue;
        let outer = element.parentElement;
        while (outer && outer !== root && !waiting.has(outer)) outer = outer.parentElement;
        if (outer !== root) continue; // it arrives with the card around it
        const animation = element.animate([wayIn(element), { opacity: 1, transform: 'none' }], { duration: 640, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
        animation.pause();
        waiting.set(element, animation);
        watcher.observe(element);
      }
    };
    const soon = () => { frame ||= requestAnimationFrame(look); };
    const showAll = () => { for (const element of [...waiting.keys()]) settle(element, null); };
    const changes = new MutationObserver(soon);
    changes.observe(root, { childList: true, subtree: true });
    window.addEventListener('beforeprint', showAll);
    soon();
    return () => {
      cancelAnimationFrame(frame);
      changes.disconnect();
      window.removeEventListener('beforeprint', showAll);
      showAll();
      watcher.disconnect();
    };
  }, [box, off]);
}

/** On a long page, a way back to its start. */
export function ToTop() {
  const { t } = useFormat();
  const far = useScrolled(() => window.innerHeight * 1.5);
  return (
    <button type="button" aria-label={t('ارجع لأول الصفحة', 'Back to the top')} title={t('ارجع لأول الصفحة', 'Back to the top')} data-shown={far || undefined}
      className="to-top press fixed bottom-24 end-4 z-10 grid size-11 place-items-center rounded-full border border-line bg-surface text-text shadow-raised hover:border-line-strong hover:text-primary lg:bottom-6 lg:end-6"
      onClick={() => {
        window.scrollTo({ top: 0, behavior: isStill() ? 'auto' : 'smooth' });
        document.getElementById('page')?.focus({ preventScroll: true });
      }}>
      <Icon name="expandMore" size={18} className="rotate-180" />
    </button>
  );
}
