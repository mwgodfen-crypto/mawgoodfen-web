'use client';
import { AnimatePresence, motion } from 'motion/react';
import { useSyncExternalStore } from 'react';
import { useFormat } from '@/app/providers';
import { Icon, type IconName, type Tone } from './icon';

type Toast = { id: number; text: string; tone: Tone; action?: { label: string; run: () => void } | undefined };
let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let serial = 0;
const listeners = new Set<() => void>();
const publish = (next: Toast | null) => {
  current = next;
  listeners.forEach((listener) => listener());
};
export function toast(text: string, { tone = 'success', action }: { tone?: Tone; action?: Toast['action'] } = {}) {
  clearTimeout(timer);
  publish({ id: ++serial, text, tone, action });
  timer = setTimeout(() => publish(null), action ? 7000 : 4500);
}

const icons: Record<Tone, IconName> = { success: 'checkCircleFill', danger: 'error', warning: 'warning', info: 'info', brand: 'info', neutral: 'info' };
export function ToastHost() {
  const f = useFormat();
  const item = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => current, () => null);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex justify-center px-4">
      <AnimatePresence>
        {item && (
          <motion.div key={item.id} initial={{ opacity: 0, y: -24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16 }}
            className="pointer-events-auto flex max-w-lg items-center gap-3 rounded-[22px] bg-navy-deep py-2.5 pe-2 ps-4 text-[14.5px] font-medium text-on-navy shadow-raised">
            <Icon name={icons[item.tone]} size={19} className={item.tone === 'danger' ? 'text-[#FF8F8F]' : item.tone === 'warning' ? 'text-amber' : 'text-mint'} />
            <span className="min-w-0 py-1">{item.text}</span>
            {item.action && (
              <button type="button" className="press min-h-9 rounded-full bg-white/15 px-3 font-semibold hover:bg-white/25" onClick={() => { item.action!.run(); publish(null); }}>{item.action.label}</button>
            )}
            <button type="button" aria-label={f.t('إغلاق', 'Close')} className="press [--press:.9] grid size-9 flex-none place-items-center rounded-full hover:bg-white/15" onClick={() => publish(null)}><Icon name="close" size={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
