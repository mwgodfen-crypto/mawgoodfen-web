'use client';
import { useEffect, useRef, useState } from 'react';
import { useFormat } from '@/app/providers';
import { cn } from '@/lib/cn';
import { preparePhoto } from '@/lib/images';
import type { Slot } from '@/lib/market';
import { Icon } from './icon';
import { Photo } from './market-ui';
import { Button, Spinner } from './ui';

export function BlobImage({ file, alt = '', className }: { file: Blob; alt?: string; className?: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the link must be released again
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} className={className} /> : null;
}

/** Up to three photos. They can be picked, taken on a phone, dropped or pasted. */
export function PhotoSlots({ slots, onAdd, onRemove, onError, onWorking, busy, camera, alt }: {
  slots: Slot[]; onAdd: (photo: Blob) => void; onRemove: (index: number) => void; onError: (error: unknown) => void;
  /** While a chosen photo is still being made smaller. Nothing may be saved then: the photo would be left behind. */
  onWorking: (working: boolean) => void; busy?: boolean; camera?: boolean; alt?: string;
}) {
  const { t, n } = useFormat();
  const gallery = useRef<HTMLInputElement>(null);
  const phone = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [working, setWorking] = useState(false);
  const free = slots.filter((slot) => !slot).length;
  const take = async (files: Iterable<File> | null | undefined) => {
    const file = files ? [...files][0] : undefined;
    if (!file || !free || busy || working) return;
    const now = (on: boolean) => { setWorking(on); onWorking(on); };
    now(true);
    try {
      onAdd(await preparePhoto(file));
    } catch (error) { onError(error); } finally { now(false); }
  };
  const input = (ref: React.RefObject<HTMLInputElement | null>, capture: boolean) => (
    <input ref={ref} type="file" accept="image/*" {...(capture && { capture: 'environment' as const })} hidden aria-hidden tabIndex={-1} data-testid={capture ? 'camera' : 'gallery'}
      onChange={(e) => { void take(e.target.files); e.target.value = ''; }} />
  );
  // The app's camera shortcut lands here right after a tap, which is when browsers allow the picker to open.
  const opened = useRef(false);
  useEffect(() => {
    if (camera && !opened.current) { opened.current = true; (phone.current ?? gallery.current)?.click(); }
  }, [camera]);
  return (
    <div className={cn('rounded-control', over && 'outline-2 outline-dashed outline-offset-4 outline-primary')}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}
      onPaste={(e) => { if (e.clipboardData.files.length) void take(e.clipboardData.files); }}>
      <ul className="grid grid-cols-3 gap-3 sm:max-w-md">
        {slots.map((slot, i) => (
          <li key={i} className="relative aspect-square">
            {slot ? (
              <>
                {slot.file ? <BlobImage file={slot.file} alt={n(`${alt ?? t('صورة', 'Photo')} ${i + 1}`)} className="size-full rounded-control object-cover" /> : <Photo path={slot.path} alt={n(`${alt ?? t('صورة', 'Photo')} ${i + 1}`)} className="size-full rounded-control" />}
                <button type="button" disabled={busy} aria-label={n(t(`احذف الصورة ${i + 1}`, `Remove photo ${i + 1}`))} onClick={() => onRemove(i)} className="absolute end-1.5 top-1.5 grid size-9 place-items-center rounded-full bg-midnight/70 text-white press [--press:.88] hover:bg-midnight disabled:opacity-50"><Icon name="close" size={16} /></button>
              </>
            ) : (
              <button type="button" disabled={busy || working} aria-label={n(t(`ضيف صورة ${i + 1}`, `Add photo ${i + 1}`))} onClick={() => gallery.current?.click()} className="grid size-full place-items-center rounded-control border-2 border-dashed border-line-strong bg-sunken text-muted press hover:border-primary hover:text-primary disabled:opacity-60">
                {(busy || working) && i === slots.findIndex((s) => !s) ? <Spinner /> : <Icon name="add" size={24} />}
              </button>
            )}
          </li>
        ))}
      </ul>
      {input(gallery, false)}
      {input(phone, true)}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" icon="image" disabled={busy || working || !free} onClick={() => gallery.current?.click()}>{t('المعرض', 'Gallery')}</Button>
        <Button variant="outline" size="sm" icon="camera" className="pointer-fine:hidden" disabled={busy || working || !free} onClick={() => phone.current?.click()}>{t('الكاميرا', 'Camera')}</Button>
        <span className="hidden text-[13px] text-muted pointer-fine:inline">{t('أو اسحب الصورة هنا', 'or drop a photo here')}</span>
      </div>
    </div>
  );
}
