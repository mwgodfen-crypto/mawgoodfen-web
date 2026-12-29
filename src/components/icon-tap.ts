'use client';
import { useEffect } from 'react';
import { isStill } from './scroll';

type Frames = { translate?: string; rotate?: string; scale?: string; offset?: number }[];
const rest = { translate: '0 0', rotate: '0deg', scale: '1' };
const swing: Frames = [rest, { rotate: '18deg' }, { rotate: '-15deg' }, { rotate: '9deg' }, { rotate: '-5deg' }, rest];

/** What each icon does when somebody presses it: something its own subject would do. */
const moves: Record<string, Frames> = {
  // The house crouches, jumps and lands.
  home: [rest, { translate: '0 1px', scale: '1.14 .82', offset: 0.16 }, { translate: '0 -7px', scale: '.92 1.12', offset: 0.44 }, { translate: '0 1px', scale: '1.12 .88', offset: 0.7 }, { translate: '0 -1.5px', scale: '.98 1.03', offset: 0.85 }, rest],
  // The parcel is picked up and shaken.
  box: [rest, { translate: '0 -5px', rotate: '-14deg', scale: '1.08' }, { translate: '0 -5px', rotate: '12deg', scale: '1.08' }, { translate: '0 -4px', rotate: '-8deg', scale: '1.06' }, { translate: '0 1px', scale: '1.08 .92' }, rest],
  // The bubble shrinks to its tail and pops out again.
  chat: [rest, { translate: '-3px 4px', rotate: '-16deg', scale: '.62', offset: 0.24 }, { translate: '1px -2px', rotate: '9deg', scale: '1.2', offset: 0.56 }, { rotate: '-4deg', scale: '.96', offset: 0.78 }, rest],
  // The person turns all the way round.
  person: [{ rotate: 'y 0deg', scale: '1' }, { rotate: 'y 200deg', scale: '1.16', offset: 0.55 }, { rotate: 'y 360deg', scale: '1' }],
  add: [{ rotate: '0deg', scale: '1' }, { rotate: '-20deg', scale: '.8', offset: 0.2 }, { rotate: '200deg', scale: '1.15', offset: 0.7 }, { rotate: '180deg', scale: '1' }],
  settings: [{ rotate: '0deg' }, { rotate: '190deg', offset: 0.75 }, { rotate: '180deg' }],
  star: [{ rotate: '0deg', scale: '1' }, { rotate: '90deg', scale: '1.25' }, { rotate: '144deg', scale: '1' }],
  car: [rest, { translate: '3px 0', rotate: '3deg', offset: 0.2 }, { translate: '-6px 0', rotate: '-4deg', offset: 0.55 }, { translate: '1px 0', offset: 0.8 }, rest],
  notification: swing,
  event: swing,
  bag: swing,
};
const pop: Frames = [rest, { scale: '.78', offset: 0.22 }, { scale: '1.2', offset: 0.56 }, { scale: '.96', offset: 0.8 }, rest];

/** Every icon in the menus and the top bar answers a press, also when the page it leads to is already open. */
export function useIconTaps() {
  useEffect(() => {
    const press = (event: MouseEvent) => {
      const icon = (event.target as Element).closest?.(':is(.tabs,.bar,aside,.drawer) :is(a,button)')?.querySelector<HTMLElement>('.fen-icon');
      if (!icon || isStill()) return;
      for (const running of icon.getAnimations()) if (running.id === 'tap') running.cancel();
      const frames = moves[(icon.dataset.icon ?? '').replace(/Fill$/, '')] ?? pop;
      icon.animate(frames.map((frame) => ({ ...frame, easing: 'ease-in-out' })), { id: 'tap', duration: 640 });
    };
    document.addEventListener('click', press, true);
    return () => document.removeEventListener('click', press, true);
  }, []);
}
