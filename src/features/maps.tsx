'use client';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useFormat } from '@/app/providers';
import { Dialog } from '@/components/dialogs';
import { IconTile } from '@/components/icon';
import { Page, Protected } from '@/components/shell';
import { directionsLink } from '@/components/share';
import { type Point, StoreMap, point } from '@/components/store-map';
import { Button, ButtonLink, Card, Chip, Empty, Money, Notice, Query, Segmented } from '@/components/ui';
import { cn } from '@/lib/cn';
import { errorText } from '@/lib/errors';
import * as interaction from '@/lib/interaction';
import { type Row, flag, list, num, txt } from '@/lib/row';
import { filterLabel, filtersFrom } from './offers';

const Directions = ({ to, block }: { to: Point; block?: boolean }) => {
  const { t } = useFormat();
  return <ButtonLink href={directionsLink(...to)} variant={block ? 'primary' : 'outline'} block={block} icon="directions">{t('الاتجاهات', 'Directions')}</ButtonLink>;
};

export function RequestMapScreen({ request }: { request: string }) {
  const { t } = useFormat();
  return <Page title={t('المحلات على الخريطة', 'Stores on the map')} back={`/market/request/${request}/offers`} quiet><Protected icon="map"><RequestMap request={request} /></Protected></Page>;
}
function RequestMap({ request }: { request: string }) {
  const f = useFormat();
  const { t } = f;
  const filters = filtersFrom(useSearchParams());
  const [view, setView] = useState<'map' | 'list'>('map');
  const [open, setOpen] = useState<Row | null>(null);
  const [group, setGroup] = useState<Row[] | null>(null);
  const query = useQuery({ queryKey: ['request-map', request, JSON.stringify(filters)], queryFn: async () => (await interaction.requestMap(request, filters)) ?? null });
  const markers = useMemo(() => list(query.data, 'markers').filter(point), [query.data]);
  return (
    <Query query={query}>{(result) => {
      const center = point(result);
      if (!center) return <Empty icon="place" title={t('اختار منطقة البحث في الطلب علشان تظهر الخريطة.', 'Choose a search area on the request to see the map.')} />;
      const radius = num(result, 'radius_km') ?? 0;
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="me-auto text-[19px] font-bold lg:text-[24px]">{f.area(result)} · {f.distance(radius, { digits: 0 })}</p>
            {Object.entries(filters).map(([key, value]) => <Chip key={key} selected disabled>{filterLabel(f, key, value)}</Chip>)}
            <Segmented label={t('طريقة العرض', 'View')} value={view} onChange={setView} options={[['map', t('الخريطة', 'Map')], ['list', t('القائمة', 'List')]]} className="w-full sm:w-64 xl:hidden" />
          </div>
          {!markers.length && <Notice>{t('مفيش عروض مطابقة على الخريطة.', 'No matching offers on the map.')}</Notice>}
          <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
            <ul className={cn('space-y-3 xl:block xl:max-h-[calc(100dvh-240px)] xl:overflow-y-auto xl:p-1', view === 'map' && 'hidden')}>
              {markers.map((store) => <li key={txt(store, 'offer_id')}><StoreRow store={store} onOpen={() => setOpen(store)} /></li>)}
            </ul>
            <StoreMap center={center} markers={markers} radiusKm={radius} onOpen={setOpen} onGroup={setGroup} className={cn('h-[60dvh] min-h-96 xl:block xl:h-[calc(100dvh-240px)]', view === 'list' && 'hidden')} />
          </div>
          {group && <Dialog open onClose={() => setGroup(null)} icon="store" title={t('محلات في نفس المكان', 'Stores at this spot')}><ul className="space-y-2 pb-5">{group.map((store) => <li key={txt(store, 'offer_id')}><StoreRow store={store} onOpen={() => { setGroup(null); setOpen(store); }} /></li>)}</ul></Dialog>}
          {open && <Preview store={open} onClose={() => setOpen(null)} />}
        </div>
      );
    }}</Query>
  );
}
function StoreRow({ store, onOpen }: { store: Row; onOpen: () => void }) {
  const f = useFormat();
  const distance = num(store, 'distance_km');
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-card border border-(--card-edge,var(--line)) bg-surface p-3.5 text-start shadow-soft lift [--press:.985]">
      <IconTile name="store" size={42} />
      <span className="min-w-0 flex-1"><strong className="block truncate"><bdi>{txt(store, 'store_name')}</bdi></strong><span className="block truncate text-[13px] text-muted"><bdi>{txt(store, 'address')}</bdi></span><span className="text-[13px] text-muted">{[distance !== null && f.distance(distance), 'delivery' in store && f.choice(flag(store, 'delivery') ? 'either' : 'pickup')].filter(Boolean).join(' · ')}</span></span>
      <Money value={num(store, 'price_minor')} className="text-primary" />
    </button>
  );
}
function Preview({ store, onClose }: { store: Row; onClose: () => void }) {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const offer = txt(store, 'offer_id');
  const [rating, distance, days] = [num(store, 'rating'), num(store, 'distance_km'), num(store, 'availability_days') ?? 0];
  const chat = async () => {
    setBusy(true); setError(null);
    try { router.push(`/interaction/chat/${await interaction.openChat(offer)}`); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} busy={busy} icon="store" title={<bdi>{txt(store, 'store_name')}</bdi>} description={<bdi>{txt(store, 'address')}</bdi>}>
      <div className="space-y-3 pb-5">
        <Money value={num(store, 'price_minor')} className="text-[26px] text-primary" />
        <p className="text-[14.5px] text-muted">{[
          'delivery' in store && f.choice(flag(store, 'delivery') ? 'either' : 'pickup'), rating !== null && n(`★ ${rating.toFixed(1)} / 5`), distance !== null && f.distance(distance),
          days === 0 ? t('متاح اليوم', 'Available today') : n(t(`متاح خلال ${days} يوم`, `Available in ${days} days`)),
        ].filter(Boolean).join(' · ')}</p>
        {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
        <ButtonLink href={`/market/offer/${offer}`} size="lg" block icon="offer">{t('شوف العرض', 'View offer')}</ButtonLink>
        <div className="grid grid-cols-2 gap-2"><Directions to={point(store)!} /><Button variant="outline" icon="chat" busy={busy} onClick={() => void chat()}>{t('راسل المحل', 'Message the store')}</Button></div>
      </div>
    </Dialog>
  );
}

export function StoreLocationScreen({ offer }: { offer: string }) {
  const { t } = useFormat();
  return <Page title={t('موقع المحل', 'Store location')} back={`/market/offer/${offer}`} quiet><Protected icon="place"><Location offer={offer} /></Protected></Page>;
}
function Location({ offer }: { offer: string }) {
  const { t } = useFormat();
  const query = useQuery({ queryKey: ['store-location', offer], queryFn: async () => (await interaction.offerLocation(offer)) ?? null });
  const markers = useMemo(() => (query.data ? [query.data] : []), [query.data]);
  return (
    <Query query={query}>{(store) => {
      const place = point(store);
      if (!store || !place) return <Empty icon="place" title={t('المحل لسه ماحطّش مكان الفرع على الخريطة. شوف العنوان في العرض.', 'The store has not added a map pin. Check the pickup address in the offer.')} action={<ButtonLink href={`/market/offer/${offer}`} variant="outline">{t('شوف العرض', 'View offer')}</ButtonLink>} />;
      return (
        <div className="relative grid items-start gap-4">
          <Card className="space-y-5 lg:absolute lg:start-6 lg:top-6 lg:z-10 lg:w-[360px] lg:p-7 lg:shadow-raised">
            <div className="flex items-start gap-3.5"><IconTile name="store" size={48} /><div className="min-w-0"><h2 className="text-[22px]"><bdi>{txt(store, 'store_name')}</bdi></h2><p className="text-[14.5px] text-muted"><bdi>{txt(store, 'address')}</bdi></p><p className="text-[14px] text-muted"><bdi>{txt(store, 'opening_hours')}</bdi></p></div></div>
            <Directions to={place} block />
          </Card>
          <StoreMap center={place} markers={markers} onOpen={() => window.open(directionsLink(...place), '_blank', 'noopener')} className="h-[55dvh] min-h-80 lg:h-[calc(100dvh-12rem)] lg:min-h-[520px]" />
        </div>
      );
    }}</Query>
  );
}
