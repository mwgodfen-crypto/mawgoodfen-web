'use client';
import Link from '@/components/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useFormat, useSession } from '@/app/providers';
import { PartThumb } from '@/components/brand';
import { Icon, type IconName, IconTile } from '@/components/icon';
import { Photo, RequestProgress, RowsState, requestStage, useRows } from '@/components/market-ui';
import { Page, Protected } from '@/components/shell';
import { Subject } from '@/components/subject';
import { ButtonLink, Card, Empty, Facts, Pill, Segmented, StatusPill } from '@/components/ui';
import * as market from '@/lib/market';
import { cn } from '@/lib/cn';
import { type Row, flag, id, num, photos, txt, when } from '@/lib/row';
import { watch } from '@/lib/supabase';
import { groupIcon } from './products';

export const vehicleName = (row: Row) => [txt(row, 'make'), txt(row, 'model'), num(row, 'model_year')].filter(Boolean).join(' ');

/** Reloads the given lists whenever the request or its offers change on the server. */
export function useRequestUpdates(request: string | undefined, ...names: string[]) {
  const queries = useQueryClient();
  const wanted = names.join();
  useEffect(() => {
    if (!request) return;
    return watch([{ table: 'requests', column: 'id', value: request }, { table: 'offers', column: 'request_id', value: request }], () => {
      for (const name of wanted.split(',')) void queries.invalidateQueries({ queryKey: [name] });
    });
  }, [request, wanted, queries]);
}

function OfferCount({ count, status }: { count: number; status: string }) {
  const { t, n } = useFormat();
  if (count > 0) {
    const label = count === 1 ? t('وصلك عرض', '1 offer') : count === 2 ? t('وصلك عرضين', '2 offers') : n(t(`وصلك ${count} ${count <= 10 ? 'عروض' : 'عرض'}`, `${count} offers`));
    return <Pill tone="success" icon="offer">{label}</Pill>;
  }
  if (['selected', 'reserved', 'completed'].includes(status)) return <span />;
  if (status !== 'searching') return <span className="text-[13px] text-muted">{t('مفيش عروض', 'No offers')}</span>;
  return <span className="inline-flex items-center gap-1.5 text-[13px] text-muted"><span aria-hidden className="ping size-2 rounded-full bg-info text-info" />{t('مستنيين عروض المحلات…', 'Waiting for stores…')}</span>;
}

/** One request in a list. The whole card opens it; `action` can lead somewhere more specific. */
export function RequestTile({ request, href, action, activity, thumbnail, row, children }: { request: Row; /** One wide line on large screens, with the stage in the middle. */ row?: boolean; href: string; action?: { label: string; href: string }; activity?: boolean; thumbnail?: boolean; children?: React.ReactNode }) {
  const f = useFormat();
  const { t, n } = f;
  const status = txt(request, 'status');
  const [distance, quantity, offers] = [num(request, 'distance_km'), num(request, 'quantity'), num(request, 'offer_count')];
  const vehicle = vehicleName(request);
  const meta = [f.area(request), thumbnail && quantity !== null && n(t(`الكمية ${quantity}`, `Qty ${quantity}`)), distance !== null && f.distance(distance, { about: true })].filter(Boolean).join(' · ');
  const updated = f.dateTime(when(request, 'updated_at'));
  const photo = thumbnail ? photos(request)[0] : undefined;
  return (
    <Card as="article" className={cn('lift flex h-full flex-col gap-3', row && 'lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.35fr)_minmax(0,1fr)_180px] lg:items-center lg:gap-7 lg:p-5')}>
      <div className="flex items-start gap-3">
        {photo ? <Photo path={photo} className="size-14 flex-none rounded-control" /> : <PartThumb group={txt(request, 'part_group')}><IconTile name={groupIcon(txt(request, 'part_group'))} size={60} /></PartThumb>}
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px]"><Link href={href} className="after:absolute after:inset-0 after:rounded-card"><bdi>{txt(request, 'title') || t('طلب لسه من غير اسم', 'Draft with no name')}</bdi></Link></h3>
          {vehicle && <p className="text-[14.5px]"><bdi>{n(vehicle)}</bdi></p>}
          {meta && <p className="text-[13px] text-muted">{meta}</p>}
        </div>
      </div>
      {row && requestStage(status) !== undefined && <div className="hidden lg:block"><RequestProgress status={status} /></div>}
      <div className={cn('flex flex-wrap gap-1.5', row && requestStage(status) !== undefined && 'lg:hidden')}>
        <StatusPill status={status} />
        {flag(request, 'boosted') && <Pill tone="brand" icon="boostFill">{t('مميّز', 'Featured')}</Pill>}
        {flag(request, 'urgent') && <Pill tone="warning" icon="priority">{t('عاجل', 'Urgent')}</Pill>}
      </div>
      {activity && (
        <div className={cn('flex flex-wrap items-center justify-between gap-2', row && 'lg:flex-col lg:items-start')}>
          {offers !== null && status !== 'draft' ? <OfferCount count={offers} status={status} /> : <span />}
          {updated && <span className="text-[13px] text-muted">{t(`آخر تحديث ${updated}`, `Updated ${updated}`)}</span>}
        </div>
      )}
      {children && <div className="relative z-10">{children}</div>}
      {action && <div className={cn('relative z-10 mt-auto border-t border-line pt-3', row && 'lg:col-start-4 lg:mt-0 lg:border-0 lg:pt-0')}><ButtonLink href={action.href} variant="tonal" size="sm" end="arrowForward" block>{action.label}</ButtonLink></div>}
    </Card>
  );
}
export const requestGrid = 'grid gap-(--gap) md:grid-cols-2 2xl:grid-cols-3';

const groups = ['active', 'closed', 'expired', 'draft'] as const;
export function RequestsScreen() {
  const { t } = useFormat();
  return (
    <Page title={t('طلباتي', 'Requests')} lead={t('تابع البحث والعروض، أو كمّل طلب كنت بدأته.', 'Follow active searches, review store offers or pick up a draft.')} actions={<ButtonLink href="/new-request" icon="add" className="hidden sm:inline-flex lg:hidden">{t('اطلب قطعة غيار', 'Request a spare part')}</ButtonLink>}>
      <Protected icon="box" title={t('طلباتك في مكان واحد', 'All your requests in one place')} message={t('سجّل دخولك عشان تتابع طلباتك والعروض اللي وصلتلك.', 'Sign in to follow your requests and the offers you get.')}><MyRequests /></Protected>
    </Page>
  );
}
function MyRequests() {
  const { t } = useFormat();
  const user = useSession().active!.id;
  const router = useRouter();
  const asked = useSearchParams().get('group');
  const group = groups.find((g) => g === asked) ?? 'active';
  const query = useRows(['requests', user, group], (offset) => market.myRequests(group, offset));
  const tips: [IconName, string][] = [
    ['camera', t('ضيف صورة للقطعة عشان المحلات تعرفها بسرعة', 'Add a photo so stores recognise the part quickly')],
    ['car', t('اكتب الماركة والموديل وسنة الصنع', 'Include the make, model and year')],
    ['notification', t('فعّل الإشعارات عشان ميفوتكش أي عرض', 'Turn on alerts so you never miss an offer')],
  ];
  return (
    <div className="space-y-5">
      <Segmented label={t('حالة الطلبات', 'Request status')} value={group} onChange={(next) => router.replace(`/requests?group=${next}`, { scroll: false })} className="max-w-xl"
        options={[['active', t('نشطة', 'Active')], ['closed', t('مغلقة', 'Closed')], ['expired', t('منتهية', 'Expired')], ['draft', t('مسودات', 'Drafts')]]} />
      <RowsState query={query} empty={<Empty key={group} icon="box" title={t('مفيش طلبات في الحالة دي.', 'No requests in this group.')} action={<ButtonLink href="/new-request" icon="add">{t('اطلب قطعة غيار', 'Request a spare part')}</ButtonLink>}>{t('ابعت طلب واحد واستقبل عروض من التجار القريبين منك.', 'Send one request and get offers from merchants near you.')}</Empty>}>{(rows) => (
        <ul key={group} className="stagger grid gap-(--gap) md:grid-cols-2 lg:grid-cols-1 lg:gap-3">
          {rows.map((row) => {
            const path = `/market/request/${id(row)}`;
            const status = txt(row, 'status');
            const offers = status === 'offers_received' || (status === 'searching' && (num(row, 'offer_count') ?? 0) > 0);
            const action = status === 'draft' ? { label: t('كمّل المسودة', 'Keep editing'), href: `${path}/edit` } : offers ? { label: t('شوف العروض', 'View offers'), href: `${path}/offers` } : { label: t('تفاصيل الطلب', 'View request'), href: path };
            return <li key={id(row)}><RequestTile request={row} href={path} action={action} activity row /></li>;
          })}
        </ul>
      )}</RowsState>
      <Card as="section" className="bg-transparent shadow-none">
        <h2 className="mb-3 text-[16px]">{t('توصلك عروض أسرع', 'Get offers faster')}</h2>
        <ul className="grid gap-3 md:grid-cols-3">{tips.map(([icon, text]) => <li key={icon} className="flex items-center gap-3 text-[14.5px]"><IconTile name={icon} size={34} />{text}</li>)}</ul>
      </Card>
    </div>
  );
}

/** The part, its photo and how far the search has come, at the top of every page about a request. */
export function RequestTop({ request, merchant, compact, lead, facts, figure, actions }: { request: Row; merchant?: boolean } & Pick<React.ComponentProps<typeof Subject>, 'compact' | 'lead' | 'facts' | 'figure' | 'actions'>) {
  const f = useFormat();
  const { t, n } = f;
  const status = txt(request, 'status');
  const area = f.destination(request);
  const [vehicle, expiry] = [vehicleName(request), f.dateTime(when(request, 'expires_at'))];
  return (
    <Subject compact={compact} title={txt(request, 'title') || t('طلب لسه من غير اسم', 'Draft with no name')} photos={photos(request)} group={txt(request, 'part_group')} lead={lead} figure={figure} actions={actions}
      status={<><StatusPill status={status} />{flag(request, 'urgent') && <Pill tone="warning" icon="priority">{t('عاجل', 'Urgent')}</Pill>}</>}
      facts={facts ?? [
        vehicle && ['car', n(vehicle)], area && ['place', merchant ? area : `${area} · ${f.distance(num(request, 'radius_km') ?? 0, { digits: 0 })}`],
        !merchant && ['searching', 'offers_received'].includes(status) && ['store', n(t(`محلات مطابقة · ${num(request, 'match_count') ?? 0}`, `Matched stores · ${num(request, 'match_count') ?? 0}`))],
        expiry && ['schedule', t(`البحث لحد ${expiry}`, `Search ends ${expiry}`)],
      ]}>
      {!merchant && !compact && requestStage(status) !== undefined && <RequestProgress status={status} dark />}
    </Subject>
  );
}

/** The rest of what was asked for. Stores and the buyer see the same card. */
export function RequestFacts({ request, children }: { request: Row; children?: React.ReactNode }) {
  const f = useFormat();
  const { t, n } = f;
  const [distance, budget] = [num(request, 'distance_km'), num(request, 'budget_minor')];
  const notes = txt(request, 'notes');
  return (
    <Card as="section" className="@container space-y-5 p-5 sm:p-7">
      {children}
      <div>
        <h3 className="mb-1 text-[18px] @lg:mb-5">{t('المواصفات', 'Specifications')}</h3>
        <Facts rows={[
          txt(request, 'part_number') && [t('رقم القطعة', 'Part number'), <span key="number" className="ltr-text">{txt(request, 'part_number')}</span>],
          [t('الكمية', 'Quantity'), n(num(request, 'quantity') ?? 1)],
          [t('الحالة والنوع', 'Condition'), `${f.choice(txt(request, 'condition'))} · ${f.choice(txt(request, 'originality'))}`],
          [t('استلام الطلب', 'Pickup or delivery'), f.choice(txt(request, 'fulfillment'))],
          distance !== null && [t('المسافة', 'Distance'), f.distance(distance, { about: true })],
          budget !== null && [t('الميزانية', 'Budget'), <strong key="budget">{f.money(budget)}</strong>],
        ]} />
      </div>
      {notes && <p dir="auto" className="whitespace-pre-line rounded-control bg-sunken p-4 text-[15px]">{notes}</p>}
    </Card>
  );
}
export function Timeline({ steps }: { steps: [string, string | null][] }) {
  return (
    <ol className="stagger space-y-0">
      {steps.map(([label, time], i) => (
        <li key={label} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className="absolute start-[11px] top-6 h-[calc(100%-24px)] w-0.5 bg-success/40" />}
          <span aria-hidden className="grid size-6 flex-none place-items-center rounded-full bg-success-bg text-success"><Icon name="check" size={13} /></span>
          <span><span className="block text-[14.5px] font-medium">{label}</span>{time && <span className="text-[13px] text-muted">{time}</span>}</span>
        </li>
      ))}
    </ol>
  );
}
