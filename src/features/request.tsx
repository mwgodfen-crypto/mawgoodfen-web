'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from '@/components/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useFormat } from '@/app/providers';
import { Dialog, confirm } from '@/components/dialogs';
import { Icon, IconTile } from '@/components/icon';
import { PaymentMethods, TransferDetails } from '@/components/payment';
import { Page, Protected, bookingSteps } from '@/components/shell';
import { Steps } from '@/components/stage';
import { ShareDialog, publicLink } from '@/components/share';
import { Subject, SubjectLoading } from '@/components/subject';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Chip, Empty, Facts, Failure, Field, Group, Input, Notice, Pill, Query, RowLink, Section, Select, Skeleton } from '@/components/ui';
import { errorCode, errorText } from '@/lib/errors';
import { parseMinor } from '@/lib/format';
import * as market from '@/lib/market';
import { type Row, child, flag, id, list, num, photos, txt, when } from '@/lib/row';
import { removeFiles } from '@/lib/supabase';
import { useAdvanced } from './assist';
import { groupIcon } from './products';
import { RequestFacts, RequestTop, Timeline, useRequestUpdates, vehicleName } from './requests';

export function RequestDetailsScreen({ id: requestId }: { id: string }) {
  const { t } = useFormat();
  return <Page title={t('تفاصيل الطلب', 'Request details')} back="/requests" quiet><Protected icon="box"><Details requestId={requestId} /></Protected></Page>;
}
const live = ['searching', 'offers_received'];
function Details({ requestId }: { requestId: string }) {
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: ['request', requestId], queryFn: () => market.request(requestId),
    // Other parts of a bundle and quick stock replies are stored outside this request, so they are checked regularly.
    refetchInterval: ({ state }) => (state.data && live.includes(txt(state.data, 'status')) && (flag(state.data, 'urgent') || child(state.data, 'bundle')) ? 30_000 : false),
  });
  useRequestUpdates(requestId, 'request');
  const status = txt(query.data, 'status');
  const ends = when(query.data, 'expires_at')?.getTime();
  useEffect(() => {
    const left = ends && live.includes(status) ? ends - Date.now() : 0;
    if (left <= 0 || left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => void queries.invalidateQueries({ queryKey: ['request', requestId] }), left + 1000);
    return () => clearTimeout(timer);
  }, [ends, status, queries, requestId]);
  return <Query query={query} loading={<SubjectLoading />}>{(request) => <Ready request={request} />}</Query>;
}

function Ready({ request }: { request: Row }) {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const queries = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [link, setLink] = useState<string | null>(null);
  const requestId = id(request);
  const path = `/market/request/${requestId}`;
  const status = txt(request, 'status');
  const booking = txt(request, 'reservation_id');
  const searching = live.includes(status);
  const radius = num(request, 'radius_km') ?? 10;
  const wider = Math.min(50, Math.max(1, radius + 5));
  const reload = () => { for (const name of ['request', 'requests', 'badge', 'home-request', 'boost']) void queries.invalidateQueries({ queryKey: [name] }); };
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await work(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const act = async (action: market.RequestAction, value?: number) => {
    const words: Record<string, [string, string]> = {
      cancel: [t('تلغي الطلب؟', 'Cancel this request?'), t('البحث هيتوقف.', 'The search will stop.')],
      complete: [t('الشراء تم؟', 'Mark as purchased?'), t('أكد إنك اشتريت القطعة بالفعل.', 'Confirm that you already purchased the part.')],
      delete_draft: [t('تمسح الطلب اللي لسه ماتبعتش؟', 'Delete this draft?'), t('الطلب وصوره هيتمسحوا.', 'The draft and its photos will be deleted.')],
      expand: [t('توسيع نطاق البحث؟', 'Expand this search?'), n(t(`هيشوف طلبك تجار مؤهلين في نطاق ${value} كم.`, `Stores that sell this type of part and are within ${value} km can see your request.`))],
      extend: [t('تمديد البحث؟', 'Extend this search?'), t('هنضيف يوم لنطاق وقت البحث لو لسه متاح.', 'The search will continue for up to another day.')],
      duplicate: [t('تعمل نسخة من الطلب؟', 'Make a copy of this request?'), t('هننسخ تفاصيل الطلب. تقدر تضيف صور للنسخة الجديدة.', 'The details will be copied. Add photos to the new draft.')],
    };
    const [title, message] = words[action]!;
    const danger = action === 'cancel' || action === 'delete_draft';
    if (!(await confirm({ title, message, confirm: t('تأكيد', 'Confirm'), danger, icon: danger ? 'warning' : 'help' }))) return;
    await run(async () => {
      if (action === 'delete_draft') await removeFiles('marketplace-photos', photos(request));
      const result = await market.requestAction(requestId, action, { value: value ?? null, key: action === 'duplicate' ? crypto.randomUUID() : null });
      reload();
      if (action === 'duplicate') router.push(`/market/request/${result}/edit`);
      else if (action === 'delete_draft') router.replace('/requests?group=draft');
    });
  };
  const share = async (revoke = false) => {
    const agreed = await confirm({
      title: revoke ? t('تقفل لينك المشاركة؟', 'Turn off this share link?') : t('مشاركة ملخص الطلب؟', 'Share a request summary?'),
      message: revoke ? t('الرابط القديم هيبطل يفتح.', 'The old link will stop working.') : t('أي شخص معاه الرابط يقدر يشوف اسم القطعة والعربية والحالة والكمية لمدة أسبوع.', 'Anyone with the link can see the part name, vehicle, condition and quantity for seven days.'),
      confirm: t('تأكيد', 'Confirm'), icon: revoke ? 'linkOff' : 'share',
    });
    if (agreed) await run(async () => {
      const token = await market.shareRequest(requestId, revoke);
      if (token && !revoke) setLink(publicLink(`/market/shared/${token}`));
      reload();
    });
  };
  const bundle = child(request, 'bundle');
  const available = num(request, 'available_now');
  const seconds = num(request, 'seconds_to_fit');
  const steps: [string, string | null][] = [
    [t('النسخة اتعملت', 'Draft created'), f.dateTime(when(request, 'created_at'))],
    ...(when(request, 'published_at') ? [[t('بدأ البحث', 'Search started'), f.dateTime(when(request, 'published_at'))] as [string, string]] : []),
    ...(!['draft', 'searching'].includes(status) ? [[f.status(status), status === 'expired' ? f.dateTime(when(request, 'expires_at')) : null] as [string, string | null]] : []),
  ];
  const shareable = !['draft', 'cancelled'].includes(status);
  const offers = num(request, 'offer_count');
  const next = (
    <>
      {status !== 'draft' ? <ButtonLink href={`${path}/offers`} size="lg" icon="offer">{t('شوف العروض', 'View offers')}{offers ? ` (${n(offers)})` : ''}</ButtonLink>
        : flag(request, 'can_edit') && <ButtonLink href={`${path}/edit`} size="lg" icon="edit">{t('كمّل المسودة', 'Keep editing')}</ButtonLink>}
      {booking && <ButtonLink href={`/interaction/reservation/${booking}`} variant="navy" size="lg" icon="event">{t('شوف الحجز', 'See booking')}</ButtonLink>}
    </>
  );
  return (
    <div className="space-y-6">
    <RequestTop request={request} actions={next} />
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <RequestFacts request={request}>
          {flag(request, 'urgent') && available !== null && <Notice tone="info" icon="bolt">{n(t(`ردود سريعة · متوفر عند ${available} · مش متوفر عند ${num(request, 'unavailable_now')}`, `Stock replies · ${available} available · ${num(request, 'unavailable_now')} unavailable`))}</Notice>}
          {seconds !== null && <p className="text-[14px] text-muted">{n(t(`أول عرض أكّد المحل توافقه بعد ${Math.ceil(seconds / 60)} دقيقة`, `First shop-confirmed match in ${Math.ceil(seconds / 60)} min`))}</p>}
        </RequestFacts>
        {bundle && (
          <Section icon="box" title={t('قطع الطلب', 'Parts in this request')}>
            <ul className="divide-y divide-line">
              {list(bundle, 'parts').map((part) => (
                <li key={id(part)}><Link href={`/market/request/${id(part)}/offers`} className="flex min-h-13 items-center gap-3 rounded-control px-2 hover:bg-sunken"><span className="min-w-0 flex-1 text-[15px] font-medium"><bdi>{txt(part, 'title')}</bdi> × {n(num(part, 'quantity') ?? 1)}</span><Icon name="chevronForward" size={15} className="text-muted" /></Link></li>
              ))}
            </ul>
            <div>
              <h3 className="text-[15.5px]">{t('إجمالي كل محل', 'Total per shop')}</h3>
              <p className="text-[13.5px] text-muted">{t('للمحلات اللي عندها عروض سارية لكل القطع. يشمل توصيل كل عرض لو متاح، والحجز لكل قطعة لوحدها.', 'Only shops quoting every part. Includes each applicable delivery fee. Book each item separately.')}</p>
              {list(bundle, 'totals').length ? <Facts rows={list(bundle, 'totals').map((quote) => [txt(quote, 'store_name'), f.money(num(quote, 'total_minor'))] as const)} /> : <p className="mt-2 text-[14.5px]">{t('لسه مفيش محل عرض كل القطع', 'No complete quotes yet')}</p>}
            </div>
          </Section>
        )}
        {status !== 'draft' && <Insights request={request} onExpanded={reload} />}
      </div>
      <div className="space-y-5 lg:sticky lg:top-20">
        {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
        {status !== 'draft' && <BoostCard requestId={requestId} onChanged={reload} />}
        <Group title={t('إدارة الطلب', 'Manage')} className={busy ? 'pointer-events-none opacity-60' : undefined}>
          {flag(request, 'can_edit') && status !== 'draft' && <RowLink icon="edit" title={t('عدّل الطلب', 'Edit request')} href={`${path}/edit`} />}
          {searching && radius < 50 && <RowLink icon="zoomOutMap" title={t('وسّع البحث', 'Expand search')} subtitle={n(t(`زوّد النطاق لـ ${wider} كم`, `Grow the radius to ${wider} km`))} onClick={() => void act('expand', wider)} />}
          {(searching || status === 'expired') && <RowLink icon="moreTime" title={t('مدّد البحث', 'Extend search')} subtitle={t('يوم كمان', 'One more day')} onClick={() => void act('extend', 24)} />}
          {status === 'selected' && !booking && txt(request, 'fulfillment') !== 'delivery' && <RowLink icon="taskDone" title={t('علّم إنك اشتريت', 'Mark as purchased')} onClick={() => void act('complete')} />}
          <RowLink icon="copy" title={t('اعمل نسخة من الطلب', 'Copy request')} onClick={() => void act('duplicate')} />
          {shareable && <RowLink icon="share" title={t('شارك الطلب', 'Share request')} onClick={() => void share()} />}
          {flag(request, 'share_active') && <RowLink icon="linkOff" title={t('الغي رابط المشاركة', 'Turn off share link')} onClick={() => void share(true)} />}
          {(searching || (status === 'selected' && !booking)) && <RowLink danger icon="cancel" title={t('إلغاء الطلب', 'Cancel request')} onClick={() => void act('cancel')} />}
          {status === 'draft' && <RowLink danger icon="delete" title={t('احذف المسودة', 'Delete draft')} onClick={() => void act('delete_draft')} />}
        </Group>
        <Section title={t('تتبع الطلب', 'Request timeline')}><Timeline steps={steps} /></Section>
      </div>
      {link && <ShareDialog link={link} message={t(`محتاج "${txt(request, 'title')}" — لو عندك ابعتلي عرض على موجود فين.`, `Looking for "${txt(request, 'title')}". Send me an offer on Mawgood Fen.`)} onClose={() => setLink(null)} />}
    </div>
    </div>
  );
}

// Boost ---------------------------------------------------------------------------------------
const [boostMin, boostMax] = [2500, 2_500_000];
function BoostCard({ requestId, onChanged }: { requestId: string; onChanged: () => void }) {
  const f = useFormat();
  const { t, n } = f;
  const query = useQuery({ queryKey: ['boost', requestId], queryFn: () => market.boostOptions(requestId) });
  const [open, setOpen] = useState(false);
  if (query.isPending) return <Skeleton className="h-40 rounded-card" />;
  if (!query.data) return <Card><Failure error={query.error} retry={() => void query.refetch()} /></Card>;
  const options = query.data;
  const boost = child(options, 'boost');
  const status = txt(boost, 'status');
  const running = status === 'pending' || status === 'active';
  const cancel = async () => {
    const done = await confirm({ title: t('تلغي الترويج؟', 'Cancel this boost?'), message: t('لو دفعت بالفعل، كلم الدعم عشان استرجاع المبلغ.', 'If you already paid, contact support about a refund.'), confirm: t('الغيه', 'Cancel boost'), danger: true, icon: 'cancel', run: () => market.cancelBoost(id(boost)) });
    if (done) onChanged();
  };
  return (
    <Section icon="boost" title={t('ظهور الطلب', 'Request visibility')} action={status === 'active' ? <Pill tone="success" icon="boostFill">{t('مُروَّج', 'Boosted')}</Pill> : status === 'pending' && <Pill tone="warning" icon="hourglass">{t('بيتراجع', 'In review')}</Pill>}>
      <Facts rows={[
        [t('محلات وصلها الطلب', 'Stores reached'), n(num(options, 'matched_stores') ?? 0)],
        [t('محلات فتحت الطلب', 'Stores that opened it'), n(num(options, 'store_views') ?? 0)],
        running && [t('مبلغ الترويج', 'Boost amount'), f.money(num(boost, 'amount_minor'))],
        status === 'active' && [t('نطاق البحث', 'Search radius'), n(t(`${num(boost, 'boosted_radius_km')} كم`, `${num(boost, 'boosted_radius_km')} km`))],
      ]} />
      {status === 'pending' && (
        <>
          <Notice tone="warning">{t(`بنراجع الدفع (${txt(boost, 'method_label')} · مرجع ${txt(boost, 'payer_reference')}). الترويج هيبدأ بعد التأكيد.`, `We are checking your payment (${txt(boost, 'method_label')} · ref ${txt(boost, 'payer_reference')}). The boost starts once it is confirmed.`)}</Notice>
          <Button variant="ghost" size="sm" icon="close" onClick={() => void cancel()}>{t('الغي الترويج', 'Cancel boost')}</Button>
        </>
      )}
      {status === 'rejected' && <Notice tone="danger">{t(`مقدرناش نأكد الدفع. ${txt(boost, 'review_note')}`, `We could not confirm the payment. ${txt(boost, 'review_note')}`)}</Notice>}
      {!running && flag(options, 'eligible') && (
        <>
          <Button variant="tonal" block icon="boostFill" onClick={() => setOpen(true)}>{t('روّج الطلب', 'Boost this request')}</Button>
          <p className="text-[13px] text-muted">{n(t('من 25 لحد 25,000 جنيه. كل ما تدفع أكتر، طلبك يوصل لمحلات أكتر ويظهر قبل غيره.', 'From 25 to 25,000 EGP. The more you add, the more stores see it and the higher it shows.'))}</p>
        </>
      )}
      {open && <BoostDialog requestId={requestId} options={options} onClose={() => setOpen(false)} onSent={() => { setOpen(false); toast(t('اتبعت للمراجعة. الترويج هيبدأ أول ما نتأكد من الدفع.', 'Sent for review. The boost starts once the payment is confirmed.')); onChanged(); }} />}
    </Section>
  );
}
function BoostDialog({ requestId, options, onClose, onSent }: { requestId: string; options: Row; onClose: () => void; onSent: () => void }) {
  const f = useFormat();
  const { t, n } = f;
  const methods = list(options, 'methods');
  const [key] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState('100');
  const [method, setMethod] = useState<string | null>(methods.length ? id(methods[0]) : null);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const parsed = parseMinor(amount);
  const minor = parsed !== null && parsed >= boostMin && parsed <= boostMax ? parsed : null;
  const tier = minor === null ? null : list(options, 'tiers').filter((x) => minor >= (num(x, 'min_minor') ?? 0)).at(-1);
  const chosen = methods.find((m) => id(m) === method);
  const ready = minor !== null && chosen && reference.trim().length >= 3;
  const send = async () => {
    if (!ready || busy) return;
    setBusy(true); setError(null);
    try {
      await market.requestBoost(requestId, key, minor, id(chosen), reference.trim());
      onSent();
    } catch (e) { setError(e); setBusy(false); }
  };
  const [extra, reach] = [num(tier, 'extra_km') ?? 0, num(tier, 'radius_km') ?? 0];
  return (
    <Dialog open wide busy={busy} onClose={onClose} icon="boostFill" title={t('روّج طلبك', 'Boost your request')} description={t('الطلب المُروَّج بيظهر الأول في قايمة المحلات، والمبالغ الأكبر بتوسّع نطاق البحث عشان يوصل لمحلات أكتر.', 'A boosted request shows first in store feeds, and bigger amounts widen the search so more stores receive it.')}
      footer={<Button size="lg" block icon="send" busy={busy} disabled={!ready} onClick={() => void send()}>{t('ابعت للمراجعة', 'Send for review')}</Button>}>
      <div className="space-y-5">
        <Field label={t('المبلغ بالجنيه', 'Amount in EGP')} hint={n(t('من 25 لحد 25,000', 'From 25 to 25,000'))} error={amount && minor === null ? n(t('اكتب مبلغ من 25 لحد 25,000 جنيه.', 'Enter an amount from 25 to 25,000 EGP.')) : undefined}><Input icon="payments" inputMode="decimal" disabled={busy} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-2">{[25, 100, 500, 2000, 10000, 25000].map((preset) => <Chip key={preset} disabled={busy} selected={minor === preset * 100} onClick={() => setAmount(String(preset))}>{f.money(preset * 100)}</Chip>)}</div>
        {tier ? (
          <div className="flex items-center gap-4 rounded-card bg-accent-soft p-4">
            <p className="text-center text-primary"><strong className="block text-[34px] leading-none">{n(num(tier, 'stores') ?? 0)}</strong><span className="text-[13px]">{t('محل', 'stores')}</span></p>
            <div className="text-[14px]">
              <p className="font-semibold">{t('الوصول المتوقع', 'Stores that may see it')}</p>
              <p>{n(extra === 0 ? t(`نفس النطاق (${reach} كم)، والطلب يظهر الأول عند المحلات.`, `Same radius (${reach} km), shown first to stores.`) : t(`نطاق ${reach} كم (+${extra}) والطلب يظهر الأول. دلوقتي واصل لـ ${num(options, 'matched_stores') ?? 0} محل.`, `${reach} km radius (+${extra}) and shown first. It reaches ${num(options, 'matched_stores') ?? 0} stores now.`))}</p>
              <p className="text-[13px] text-muted">{t('محسوب من المحلات الموثّقة في النطاق النهارده.', 'Based on verified stores in this area today.')}</p>
            </div>
          </div>
        ) : <Notice>{t('اختار مبلغ عشان تشوف الطلب هيوصل لكام محل.', 'Choose an amount to see how many stores it reaches.')}</Notice>}
        <div className="space-y-3"><h3 className="text-[16px]">{t('طريقة الدفع', 'Payment method')}</h3><PaymentMethods methods={methods} value={method} onChange={setMethod} disabled={busy} /></div>
        {chosen && minor !== null && (
          <>
            <TransferDetails method={chosen} title={t(`حوّل ${f.money(minor)}`, `Transfer ${f.money(minor)}`)} />
            <Field label={t('رقم العملية بعد التحويل', 'Transaction reference after paying')} hint={t('هيظهرلك في رسالة التأكيد أو في التطبيق اللي دفعت منه.', 'Shown in the confirmation message or the app you paid with.')}><Input icon="receipt" maxLength={80} disabled={busy} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
          </>
        )}
        {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
        <p className="text-[13px] text-muted">{t('الترويج بيبدأ بعد ما فريقنا يتأكد إن الدفع وصل، ويفضل شغال لحد ما الطلب يقفل.', 'The boost starts after our team confirms the payment arrived, and lasts until the request closes.')}</p>
      </div>
    </Dialog>
  );
}

// Smart help ----------------------------------------------------------------------------------
function Insights({ request, onExpanded }: { request: Row; onExpanded: () => void }) {
  const flags = useAdvanced().data;
  return (
    <>
      {txt(request, 'status') === 'searching' && flag(flags, 'smart_expansion') && <Expansion requestId={id(request)} onExpanded={onExpanded} />}
      {flag(flags, 'price_insights') && <Prices request={request} />}
    </>
  );
}
function Expansion({ requestId, onExpanded }: { requestId: string; onExpanded: () => void }) {
  const f = useFormat();
  const { t, n } = f;
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<unknown>(null);
  const preview = useQuery({ queryKey: ['expansion', requestId], queryFn: async () => (await market.expansionPreview(requestId)) ?? null, retry: false });
  const [stores, from, to] = [num(preview.data, 'additional_stores'), num(preview.data, 'current_radius'), num(preview.data, 'suggested_radius')];
  if (stores === null || from === null || to === null) return error === null ? null : <Notice tone="danger">{errorText(f, error)}</Notice>;
  const more = f.count(stores, { one: 'محل مؤهل زيادة', two: 'محلين مؤهلين زيادة', few: 'محلات مؤهلة زيادة', many: 'محل مؤهل زيادة' }, ['more eligible store', 'more eligible stores']);
  const review = async () => {
    setError(null);
    const yes = await confirm({ title: t('توسيع البحث؟', 'Expand this search?'), icon: 'radar', confirm: t('تأكيد', 'Confirm'), message: n(t(`هنوسّع النطاق من ${from} لـ ${to} كم ونبلغ ${more}. باقي تفضيلاتك زي ما هي.`, `Search within ${to} km instead of ${from} km. We will tell ${stores} more stores that sell this type of part.`)) });
    if (!yes) return;
    try {
      await market.approveExpansion(requestId, key, from, to);
      onExpanded();
    } catch (e) {
      setError(e);
      if (errorCode(e) === 'EXPANSION_CHANGED') setKey(crypto.randomUUID());
    }
    void preview.refetch();
  };
  return (
    <Card className="flex flex-wrap items-center gap-3">
      <IconTile name="radar" size={42} />
      <div className="min-w-0 flex-1 basis-52"><h3 className="text-[16px]">{t('اقتراح توسيع البحث', 'Suggested search expansion')}</h3><p className="text-[14px] text-muted">{n(t(`${more} خلال ${to} كم`, `${more} within ${to} km`))}</p></div>
      <Button variant="tonal" size="sm" onClick={() => void review()}>{t('راجع', 'Review')}</Button>
      {error !== null && <Notice tone="danger" className="basis-full">{errorText(f, error)}</Notice>}
    </Card>
  );
}
function Prices({ request }: { request: Row }) {
  const f = useFormat();
  const { t, n } = f;
  const chosen = (key: string) => { const v = txt(request, key); return v === 'any' ? '' : v; };
  const [condition, setCondition] = useState(chosen('condition'));
  const [originality, setOriginality] = useState(chosen('originality'));
  const [asked, setAsked] = useState(false);
  const query = useQuery({ queryKey: ['prices', id(request), condition, originality], queryFn: async () => (await market.priceInsight(id(request), condition, originality)) ?? null, enabled: asked && Boolean(condition && originality), retry: false });
  const shops = (value: number) => f.count(value, { one: 'محل واحد', two: 'محلين', few: 'محلات', many: 'محل' }, ['store', 'stores']);
  const days = (value: number) => f.count(value, { one: 'يوم', two: 'يومين', few: 'أيام', many: 'يوم' }, ['day', 'days']);
  const result = () => {
    const row = query.data;
    if (!row) return t('مفيش أسعار نقدر نقارن بيها دلوقتي.', 'Price comparisons are not available right now.');
    const [stores, span] = [num(row, 'stores'), num(row, 'window_days') ?? 0];
    if (stores === null) return t(`مفيش عروض مماثلة من ${shops(num(row, 'minimum_stores') ?? 0)} خلال آخر ${days(span)}.`, `Fewer than ${num(row, 'minimum_stores')} stores had comparable offers in the last ${span} days.`);
    const [low, high] = [f.money(num(row, 'low_minor')), f.money(num(row, 'high_minor'))];
    const basis = txt(row, 'basis') === 'part_number' ? t('نفس رقم القطعة', 'Same part number') : t('نفس اسم القطعة والعربية', 'Same part name and vehicle');
    return t(`${low} – ${high} للقطعة · ${basis} · ${shops(stores)} · آخر ${days(span)}. النطاق بيغطي النصف الأوسط من أسعار العروض، من غير التوصيل.`, `${low}–${high} per item · ${basis} · ${stores} stores · Last ${span} days. The range covers the middle half of quoted prices and excludes delivery.`);
  };
  return (
    <Section icon="insights" title={t('مقارنة الأسعار', 'Compare prices')}>
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label={t('الحالة', 'Condition')}><Select value={condition} onChange={(e) => { setAsked(false); setCondition(e.target.value); }}><option value="" disabled>{t('اختار', 'Choose')}</option>{['new', 'used', 'refurbished'].map((v) => <option key={v} value={v}>{f.choice(v)}</option>)}</Select></Field>
        <Field label={t('الأصلي أو البديل', 'Original or compatible')}><Select value={originality} onChange={(e) => { setAsked(false); setOriginality(e.target.value); }}><option value="" disabled>{t('اختار', 'Choose')}</option>{['original', 'compatible'].map((v) => <option key={v} value={v}>{f.choice(v)}</option>)}</Select></Field>
        <Button variant="outline" disabled={!condition || !originality} busy={query.isFetching} onClick={() => setAsked(true)}>{t('احسب النطاق', 'Check price range')}</Button>
      </div>
      {asked && !query.isFetching && (query.isError ? <Notice tone="danger">{errorText(f, query.error)}</Notice> : <Notice>{n(result())}</Notice>)}
    </Section>
  );
}

// A summary anyone with the link can open -----------------------------------------------------
export function SharedRequestScreen({ token }: { token: string }) {
  const f = useFormat();
  const { t, n } = f;
  const query = useQuery({ queryKey: ['shared-request', token], queryFn: async () => (await market.sharedRequest(token)) ?? null, retry: false });
  return (
    <Page title={t('طلب مشترك', 'Shared request')} quiet>
      <Query query={query}>{(request) => !request ? <Empty icon="linkOff" title={t('الرابط غير متاح أو انتهت صلاحيته.', 'This link has expired or is not available.')} action={<ButtonLink href="/home">{t('افتح موجود فين؟', 'Open Mawgood Fen')}</ButtonLink>} /> : (
        <div className="space-y-10">
          <Subject title={txt(request, 'title')} group={txt(request, 'part_group')} lead={t('حد بعتلك القطعة اللي بيدوّر عليها. لو عندك محل قطع غيار تقدر تبعتله عرض.', 'Someone shared the part they are looking for. If you sell spare parts, you can send them an offer.')}
            facts={[['car', n(vehicleName(request))], [groupIcon(txt(request, 'part_group')), f.choice(txt(request, 'part_group'))], ['verified', f.choice(txt(request, 'condition'))], ['box', n(t(`الكمية ${num(request, 'quantity') ?? 1}`, `Quantity ${num(request, 'quantity') ?? 1}`))]]}
            actions={<><ButtonLink href="/home" size="lg" icon="home">{t('افتح موجود فين؟', 'Open Mawgood Fen')}</ButtonLink><ButtonLink href="/account/merchant" size="lg" variant="navy" icon="store">{t('سجّل محلك', 'Register your store')}</ButtonLink></>} />
          <Steps title={t('إزاي موجود فين بيشتغل', 'How Mawgood Fen works')} items={bookingSteps(t)} className="px-1" />
        </div>
      )}</Query>
    </Page>
  );
}
