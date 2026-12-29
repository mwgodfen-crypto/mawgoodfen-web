'use client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { Button, Loading, Failure } from '@/components/ui';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/cn';
import { useDiscovery } from '@/lib/discovery';
import { photoUrl } from '@/lib/market';
import { type Row, id } from '@/lib/row';

export const pageSize = 20;
/** Lists come from the server a page at a time, like the app. */
export function useRows(key: readonly unknown[], load: (offset: number) => Promise<Row[]>, enabled = true, size = pageSize) {
  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last: Row[], all) => (last.length < size ? undefined : all.reduce((sum, page) => sum + page.length, 0)),
    enabled,
  });
  const seen = new Set<string>();
  const rows = query.data?.pages.flat().filter((row) => {
    const key = id(row);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...query, rows };
}
export function More({ query }: { query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown; isFetchNextPageError?: boolean } }) {
  const { t } = useFormat();
  if (!query.hasNextPage) return null;
  return (
    <div className="mt-5 flex justify-center">
      <Button variant="outline" busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
        {query.isFetchNextPageError ? t('جرّب تاني', 'Try again') : t('عرض المزيد', 'Show more')}
      </Button>
    </div>
  );
}
export function RowsState({ query, children, empty, grid }: { query: ReturnType<typeof useRows>; children: (rows: Row[]) => React.ReactNode; empty: React.ReactNode; grid?: boolean }) {
  if (query.isPending) return <Loading grid={grid} />;
  if (!query.rows) return <Failure error={query.error} retry={() => void query.refetch()} />;
  return query.rows.length ? <>{children(query.rows)}<More query={query} /></> : <>{empty}</>;
}

/** The person whose choices this device keeps: the account, or "guest". */
export function useOwner() {
  const { user } = useSession();
  const owner = user?.id ?? 'guest';
  return { owner, ...useDiscovery(owner) };
}

export const usePhoto = (path: string | null | undefined, load: (path: string) => Promise<string> = photoUrl, kind = 'market') =>
  useQuery({ queryKey: ['photo', kind, path], queryFn: () => load(path!), enabled: Boolean(path), staleTime: 45 * 60_000, gcTime: 50 * 60_000, retry: 1 });

export function Photo({ path, load, kind, alt = '', className, contain, icon = 'image' }: { path?: string | null; load?: (path: string) => Promise<string>; kind?: string; alt?: string; className?: string; contain?: boolean; icon?: 'image' | 'box' | 'store' }) {
  const { t } = useFormat();
  const query = usePhoto(path, load, kind);
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const waiting = Boolean(path) && shown !== query.data;
  const broken = query.isError || (query.data !== undefined && failed === query.data);
  return (
    <span className={cn('relative grid place-items-center overflow-hidden bg-sunken text-muted', className)}>
      {!path || broken ? (
        <Icon name={path ? 'brokenImage' : icon} size={28} label={path ? t('الصورة مافتحتش', 'The photo did not load') : undefined} />
      ) : (
        <>
        {(waiting || !query.data) && <span aria-hidden className="skeleton absolute inset-0" />}
        {query.data && (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed links are not cacheable by the image server
        <img src={query.data} alt={alt} loading="lazy" decoding="async" ref={(node) => { if (node?.complete && node.naturalWidth && waiting) setShown(query.data!); }} onLoad={() => setShown(query.data!)}
          className={cn('absolute inset-0 size-full transition-opacity duration-300', waiting && 'opacity-0', contain ? 'object-contain' : 'object-cover')} onError={() => setFailed(query.data!)} />
        )}
        </>
      )}
    </span>
  );
}

/** Photos at full size over the page. */
export function Lightbox({ paths, alt, load, kind, start = 0, onClose }: { paths: string[]; alt: string; load?: (path: string) => Promise<string>; kind?: string; start?: number; onClose: (index: number) => void }) {
  const { t, n } = useFormat();
  const [index, setIndex] = useState(start);
  const dialog = useRef<HTMLDialogElement>(null);
  const step = (by: number) => setIndex((index + by + paths.length) % paths.length);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-label={alt} onClose={() => onClose(index)} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      onKeyDown={(e) => { if (paths.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) step((e.key === 'ArrowRight') === (document.dir === 'rtl') ? -1 : 1); }}
      className="fade m-auto size-full max-h-none max-w-none bg-black/90 p-4 text-white">
      <Photo path={paths[index]} load={load} kind={kind} alt={alt} contain className="pointer-events-none size-full bg-transparent" />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
        <button type="button" className="press grid size-11 place-items-center rounded-full bg-white/15 [--press:.9] hover:bg-white/25" aria-label={t('اقفل', 'Close')} onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        <span className="text-[14px]">{n(t(`صورة ${index + 1} من ${paths.length}`, `Photo ${index + 1} of ${paths.length}`))}</span>
      </div>
      {paths.length > 1 && (
        <div className="absolute inset-x-4 top-1/2 flex justify-between">
          <button type="button" className="press grid size-12 place-items-center rounded-full bg-white/15 [--press:.9] hover:bg-white/25" aria-label={t('الصورة اللي قبلها', 'Previous photo')} onClick={() => step(-1)}><Icon name="back" /></button>
          <button type="button" className="press grid size-12 place-items-center rounded-full bg-white/15 [--press:.9] hover:bg-white/25" aria-label={t('الصورة اللي بعدها', 'Next photo')} onClick={() => step(1)}><Icon name="arrowForward" /></button>
        </div>
      )}
    </dialog>
  );
}

/** One large photo with its siblings beside it; opens full size. */
export function Gallery({ paths, alt, load, kind }: { paths: string[]; alt: string; load?: (path: string) => Promise<string>; kind?: string }) {
  const { t, n } = useFormat();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const current = Math.min(index, Math.max(0, paths.length - 1));
  const label = (i: number) => n(t(`صورة ${i + 1} من ${paths.length}`, `Photo ${i + 1} of ${paths.length}`));
  if (!paths.length) return <Photo className="aspect-[4/3] w-full rounded-card" icon="box" />;
  return (
    <div>
      <button type="button" className="block w-full cursor-zoom-in rounded-card" aria-label={t('كبّر الصورة', 'Enlarge photo')} onClick={() => setOpen(true)}>
        <Photo path={paths[current]} load={load} kind={kind} alt={`${alt} · ${label(current)}`} className="aspect-[4/3] w-full rounded-card" />
      </button>
      {paths.length > 1 && (
        <div className="mt-3 flex gap-3">
          {paths.map((path, i) => (
            <button key={path} type="button" aria-label={label(i)} aria-pressed={i === current} onClick={() => setIndex(i)} className={cn('press [--press:.94] rounded-control border-2 p-0.5', i === current ? 'border-primary' : 'border-transparent')}>
              <Photo path={path} load={load} kind={kind} className="size-18 rounded-[10px]" />
            </button>
          ))}
        </div>
      )}
      {open && <Lightbox paths={paths} alt={alt} load={load} kind={kind} start={current} onClose={(at) => { setOpen(false); setIndex(at); }} />}
    </div>
  );
}

export const requestStage = (status: string) => ({ searching: 0, offers_received: 1, selected: 2, completed: 3 })[status];
/** Steps in a row, with how far things have come. The last step is shown as done, not as going on. */
export function Progress({ steps, stage, label, dark }: { steps: string[]; stage: number; label: string; dark?: boolean }) {
  const last = steps.length - 1;
  return (
    <ol className="grid" style={{ gridTemplateColumns: `repeat(${steps.length},minmax(0,1fr))` }} aria-label={label}>
      {steps.map((step, i) => {
        const passed = i < stage || (i === stage && i === last);
        return (
          <li key={step} aria-current={i === stage ? 'step' : undefined} className="relative text-center">
            {i > 0 && <span aria-hidden className={cn('absolute end-1/2 top-2.75 h-0.5 w-full', dark ? 'bg-white/20' : 'bg-line-strong')}>{i <= stage && <span className="draw absolute inset-0 bg-success" style={{ animationDelay: `${120 + (i - 1) * 260}ms` }} />}</span>}
            <span aria-hidden className={cn('relative z-1 mx-auto grid size-6 place-items-center rounded-full border-2', passed ? 'border-success bg-success text-white' : cn(dark ? 'bg-[#0f1424]' : 'bg-surface', i === stage ? 'border-success' : dark ? 'border-white/25' : 'border-line-strong'))}>
              {passed ? <span className="pop grid place-items-center" style={{ animationDelay: `${i * 260}ms` }}><Icon name="check" size={13} /></span> : i === stage && <span className="ping size-2 rounded-full bg-success text-success" />}
            </span>
            <span className={cn('mt-1.5 block text-[12.5px] lg:text-[13.5px]', i === stage ? 'font-bold' : dark ? 'text-[#b9c0d4]' : 'text-muted')}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
export function RequestProgress({ status, dark }: { status: string; dark?: boolean }) {
  const { t } = useFormat();
  const stage = requestStage(status);
  if (stage === undefined) return null;
  const steps = [t('اتبعت', 'Sent'), t('عروض', 'Offers'), t('اتختار', 'Chosen'), t('خلص', 'Done')];
  return <Progress steps={steps} stage={stage} dark={dark} label={t(`مرحلة الطلب: ${steps[stage]}`, `Request stage: ${steps[stage]}`)} />;
}
