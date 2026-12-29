'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from '@/components/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { Dialog, ask, confirm } from '@/components/dialogs';
import { Icon, IconTile } from '@/components/icon';
import { cn } from '@/lib/cn';
import { Progress, RowsState, useRows } from '@/components/market-ui';
import { BlobImage } from '@/components/photo-slots';
import { directionsLink } from '@/components/share';
import { bookingSteps, Page, Protected } from '@/components/shell';
import { Steps } from '@/components/stage';
import { point } from '@/components/store-map';
import { Subject, SubjectLoading } from '@/components/subject';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Empty, Facts, Field, Group, Input, Money, Notice, Pill, Query, RowLink, Section, bookingTone } from '@/components/ui';
import { FenError, errorText } from '@/lib/errors';
import { asciiDigits } from '@/lib/format';
import { preparePhoto } from '@/lib/images';
import * as interaction from '@/lib/interaction';
import { type Row, flag, id, num, txt, when } from '@/lib/row';
import { watch } from '@/lib/supabase';
import { Timeline } from './requests';

/** Deliveries show how far the order got instead of the plain booking status. */
const stage = (hold: Row) => {
  const status = txt(hold, 'status');
  if (txt(hold, 'fulfillment') !== 'delivery') return status;
  if (status === 'completed') return 'delivery_completed';
  if (status !== 'reserved') return status;
  return when(hold, 'delivery_arrived_at') ? 'delivery_arrived' : when(hold, 'delivery_dispatched_at') ? 'delivery_dispatched' : 'delivery_preparing';
};
function BookingPill({ hold }: { hold: Row }) {
  const f = useFormat();
  const [tone, icon] = bookingTone(txt(hold, 'status'));
  return <Pill tone={tone} icon={icon}>{f.booking(stage(hold))}</Pill>;
}
const open = (hold: Row) => ['pending', 'reserved'].includes(txt(hold, 'status'));

export function BookingTile({ hold, merchant, row }: { hold: Row; merchant?: boolean; /** One wide line on large screens. */ row?: boolean }) {
  const f = useFormat();
  const { t } = f;
  const status = txt(hold, 'status');
  const until = f.dateTime(when(hold, 'hold_until'));
  const eta = f.dateTime(when(hold, 'delivery_eta'));
  return (
    <Card as="article" className={cn('lift flex h-full flex-col gap-2', row && 'lg:flex-row lg:items-center lg:gap-6 lg:p-5')}>
      <div className="flex items-start gap-3 lg:min-w-0 lg:flex-1">
        <IconTile name={txt(hold, 'fulfillment') === 'delivery' ? 'delivery' : 'event'} size={46} />
        <div className="min-w-0 flex-1"><h3 className="text-[16.5px]"><Link href={`/interaction/reservation/${id(hold)}`} className="after:absolute after:inset-0 after:rounded-card"><bdi>{txt(hold, 'product_name')}</bdi></Link></h3><p className="text-[14px] text-muted"><bdi>{txt(hold, 'store_name')}</bdi></p></div>
        <Money value={num(hold, 'total_minor')} className={cn('text-[17px] text-primary', row && 'lg:hidden')} />
      </div>
      <div className={cn(row && 'lg:order-1 lg:w-44')}><BookingPill hold={hold} /></div>
      <div className={cn('space-y-2', row && 'lg:w-64 lg:space-y-0.5')}>
      {status === 'reserved' && eta && !when(hold, 'delivery_arrived_at') && <p className="text-[13.5px] text-muted">{t(`الوصول المتوقع ${eta}`, `Expected at ${eta}`)}</p>}
      {txt(hold, 'fulfillment') !== 'delivery' && open(hold) && until && <p className="text-[13.5px] text-muted">{t(`حتى ${until}`, `Until ${until}`)}</p>}
      {merchant && status === 'pending' && <p className="text-[13.5px] font-semibold text-warning">{t('أكّد إن القطعة موجودة', 'Confirm it is in stock')}</p>}
      {merchant && status === 'reserved' && num(hold, 'extension_hours') !== null && <p className="text-[13.5px] font-semibold text-warning">{t('راجع طلب مدّ الحجز', 'Check the request for more time')}</p>}
      </div>
      {row && <><Money value={num(hold, 'total_minor')} className="order-2 hidden w-32 text-end text-[20px] text-primary lg:block" /><Icon name="chevronForward" size={15} className="order-3 hidden text-muted lg:block" /></>}
    </Card>
  );
}
export function BookingsScreen({ store }: { store?: string }) {
  const { t } = useFormat();
  return (
    <Page title={store ? t('حجوزات المحل', 'Store bookings') : t('حجوزاتي', 'My bookings')} {...(store && { back: `/market/store/${store}` })} width="wide">
      <Protected icon="event" title={t('حجوزاتك في مكان واحد', 'All your bookings in one place')}><Bookings store={store ?? null} /></Protected>
    </Page>
  );
}
function Bookings({ store }: { store: string | null }) {
  const { t } = useFormat();
  const user = useSession().active!.id;
  const queries = useQueryClient();
  const query = useRows(['reservations', store ?? user], (offset) => interaction.reservations(store, offset));
  useEffect(() => watch([{ table: 'reservations', column: store ? 'store_id' : 'customer_id', value: store ?? user }], () => void queries.invalidateQueries({ queryKey: ['reservations'] })), [store, user, queries]);
  return (
    <RowsState query={query} empty={<div className="space-y-10"><Empty icon="event" title={t('مفيش حجوزات لسه.', 'No bookings yet.')} action={store ? undefined : <><ButtonLink href="/requests" icon="box">{t('طلباتي', 'My requests')}</ButtonLink><ButtonLink href="/market/products" variant="outline" icon="bag">{t('قطع جاهزة في المحلات', 'Parts in nearby stores')}</ButtonLink></>}>{store ? t('أول ما عميل يحجز قطعة منك هتلاقيها هنا.', 'When a customer reserves a part from you, it will be here.') : t('أول ما تحجز قطعة هتلاقيها هنا بميعادها ومكان المحل.', 'When you reserve a part it will be here, with its time and the store’s location.')}</Empty>{!store && <Steps title={t('إزاي الحجز بيتم', 'How a booking works')} items={bookingSteps(t)} className="px-1" />}</div>}>{(rows) => (
      <ul className="stagger grid gap-(--gap) md:grid-cols-2 lg:grid-cols-1 lg:gap-3">{rows.map((hold) => <li key={id(hold)}><BookingTile hold={hold} merchant={store !== null} row /></li>)}</ul>
    )}</RowsState>
  );
}

// Details -------------------------------------------------------------------------------------
export function BookingScreen({ id: hold }: { id: string }) {
  const { t } = useFormat();
  return <Page title={t('تفاصيل الحجز', 'Booking details')} back="/interaction/reservations" quiet><Protected icon="event"><Booking holdId={hold} /></Protected></Page>;
}
function Booking({ holdId }: { holdId: string }) {
  const queries = useQueryClient();
  const query = useQuery({ queryKey: ['reservation', holdId], queryFn: () => interaction.reservation(holdId) });
  useEffect(() => watch([{ table: 'reservations', column: 'id', value: holdId }], () => void queries.invalidateQueries({ queryKey: ['reservation', holdId] })), [holdId, queries]);
  const deadline = query.data && open(query.data) ? when(query.data, when(query.data, 'delivery_dispatched_at') ? 'delivery_code_expires_at' : 'hold_until')?.getTime() : undefined;
  useEffect(() => {
    const left = deadline ? deadline - Date.now() : 0;
    if (left <= 0 || left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => void queries.invalidateQueries({ queryKey: ['reservation', holdId] }), left + 200);
    return () => clearTimeout(timer);
  }, [deadline, holdId, queries]);
  return <Query query={query} loading={<SubjectLoading />}>{(hold) => <BookingReady hold={hold} />}</Query>;
}
type Asking = { kind: 'hours'; action: 'confirm' | 'request_extension'; title: string } | { kind: 'eta'; action: 'confirm' | 'set_eta' } | { kind: 'code' } | { kind: 'photo'; file: Blob };
function BookingReady({ hold }: { hold: Row }) {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const queries = useQueryClient();
  const camera = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const holdId = id(hold);
  const status = txt(hold, 'status');
  const buyer = flag(hold, 'customer');
  const delivery = txt(hold, 'fulfillment') === 'delivery';
  const extension = num(hold, 'extension_hours');
  const place = (() => { const [latitude, longitude] = [num(hold, 'pickup_latitude'), num(hold, 'pickup_longitude')]; return point({ latitude, longitude }); })();
  const [eta, dispatched, arrived] = [when(hold, 'delivery_eta'), when(hold, 'delivery_dispatched_at'), when(hold, 'delivery_arrived_at')];
  const until = f.dateTime(when(hold, 'hold_until'));
  const canCancel = buyer && open(hold) && !dispatched;

  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError(null); setAsking(null);
    try { await work(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const submit = (work: () => Promise<Row>) => run(async () => {
    const result = await work();
    queries.setQueryData(['reservation', holdId], result);
    for (const name of ['reservation', 'reservations', 'home-booking', 'store-bookings', 'request', 'requests', 'offer', 'offers', 'offer-booking', 'badge']) void queries.invalidateQueries({ queryKey: [name] });
    // The action was handled, but the courier code was refused or has run out.
    const refused = txt(result, 'delivery_error');
    if (refused) throw new FenError(refused);
  });
  const act = (action: interaction.ReservationAction, more?: { hours?: number; note?: string }) => submit(() => interaction.reservationAction(holdId, action, more));
  const courier = (action: interaction.DeliveryAction, more?: { minutes?: number; code?: string }) => submit(() => interaction.deliveryAction(holdId, action, more));
  const sure = async (title: string, message: string, work: () => Promise<unknown>, danger = false) => { if (await confirm({ title, message, confirm: t('تأكيد', 'Confirm'), danger, icon: danger ? 'warning' : 'taskDone' })) await work(); };
  const chat = () => run(async () => router.push(`/interaction/chat/${await interaction.openChat(txt(hold, 'offer_id'))}`));

  const main = (() => {
    const big = { size: 'lg', busy } as const;
    if (!delivery) {
      if (buyer && status === 'reserved') return <Button {...big} icon="taskDone" onClick={() => void sure(t('استلمت المنتج؟', 'Did you receive the part?'), t('اضغط هنا بعد ما تستلم القطعة.', 'Confirm when you have the part.'), () => act('collect'))}>{t('أكّد إنك استلمت', 'Confirm pickup')}</Button>;
      if (!buyer && status === 'pending') return <Button {...big} icon="check" onClick={() => setAsking({ kind: 'hours', action: 'confirm', title: t('أكد توفر الكمية وحدد مدة الحجز', 'Confirm stock and choose a hold duration') })}>{t('أكد الحجز', 'Confirm booking')}</Button>;
      return null;
    }
    if (!buyer && status === 'pending') return <Button {...big} icon="check" onClick={() => setAsking({ kind: 'eta', action: 'confirm' })}>{t('أكد طلب التوصيل', 'Confirm delivery')}</Button>;
    if (status !== 'reserved') return null;
    if (buyer) return flag(hold, 'delivery_can_renew') && <Button {...big} icon="refresh" onClick={() => void courier('renew_code')}>{t('طلّع كود تسليم جديد', 'Get a new delivery code')}</Button>;
    if (arrived) {
      if (!flag(hold, 'delivery_can_verify')) return null;
      return when(hold, 'delivery_code_expires_at') ? <Button {...big} icon="pin" onClick={() => setAsking({ kind: 'code' })}>{t('اكتب كود التسليم', 'Enter delivery code')}</Button> : <Notice tone="warning">{t('اطلب من العميل يطلع كود تسليم جديد.', 'Ask the buyer to get a new delivery code.')}</Notice>;
    }
    if (dispatched) return <Button {...big} icon="place" onClick={() => void sure(t('وصلت لمكان التسليم؟', 'Are you at the delivery address?'), t('العميل هيشوف كود التسليم في التطبيق دلوقتي.', 'The buyer will see the delivery code now.'), () => courier('arrive'))}>{t('سجّل وصول المندوب', 'Mark as arrived')}</Button>;
    if (!eta) return <Button {...big} icon="schedule" onClick={() => setAsking({ kind: 'eta', action: 'set_eta' })}>{t('حدّد معاد الوصول', 'Set arrival time')}</Button>;
    return <Button {...big} icon="delivery" onClick={() => void courier('dispatch')}>{t('ابدأ التوصيل', 'Start delivery')}</Button>;
  })();

  // How far the booking has come. Refused, cancelled and expired ones stopped somewhere, so they show no way ahead.
  const way = delivery ? [t('اتبعت', 'Sent'), t('بيتجهز', 'Preparing'), t('في الطريق', 'On the way'), t('وصل', 'Arrived'), t('استلمته', 'Delivered')] : [t('اتبعت', 'Sent'), t('المحل أكّد', 'Confirmed'), t('اتسلّم', 'Collected')];
  const at = status === 'completed' ? way.length - 1 : status === 'pending' ? 0 : status !== 'reserved' ? null : !delivery ? 1 : arrived ? 3 : dispatched ? 2 : 1;
  const quantity = num(hold, 'quantity') ?? 1;
  return (
    <div className="space-y-6">
      <Subject title={txt(hold, 'product_name')} status={<BookingPill hold={hold} />} lead={<bdi>{txt(hold, 'store_name')}</bdi>} art={delivery ? 'intro-nearby-stores' : 'onboarding-stores'}
        figure={{ label: t('الإجمالي', 'Total'), value: <Money value={num(hold, 'total_minor')} /> }} actions={main}
        facts={[[delivery ? 'delivery' : 'store', txt(hold, 'delivery_mode') === 'merchant_arranged' ? t('المحل هيوصّل الطلب', 'Store delivery') : f.choice(txt(hold, 'fulfillment'))], ['box', n(t(`الكمية ${quantity}`, `Quantity ${quantity}`))]]}>
        {at !== null && <Progress dark steps={way} stage={at} label={t(`مرحلة الحجز: ${way[at]}`, `Booking stage: ${way[at]}`)} />}
      </Subject>
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        {delivery && (open(hold) || status === 'completed') && <Tracking hold={hold} />}
        <Card as="section" className="space-y-5 p-5 sm:p-7">
          <h2 className="text-[18px]">{t('تفاصيل الحجز', 'Booking details')}</h2>
          {(txt(hold, 'pickup_address') || place) && (
            <div className="flex flex-wrap items-center gap-3 rounded-control bg-sunken p-3.5"><p className="min-w-0 flex-1 basis-48 text-[14.5px]"><bdi>{txt(hold, 'pickup_address')}</bdi></p>{place && <ButtonLink href={directionsLink(...place)} variant="outline" size="sm" icon="directions">{t('الاتجاهات', 'Directions')}</ButtonLink>}</div>
          )}
          <Facts rows={[
            !delivery && until && ['pending', 'reserved', 'expired'].includes(status) && [t('الصلاحية حتى', 'Valid until'), until],
            [t('سعر الوحدة', 'Unit price'), f.money(num(hold, 'unit_price_minor'))],
            delivery && [t('رسوم التوصيل', 'Delivery fee'), f.money(num(hold, 'delivery_fee_minor'))],
            extension !== null && [t('طلب تمديد', 'Extension requested'), n(t(`${extension} ساعة`, `${extension} hours`))],
            txt(hold, 'pickup_hours') && [t('المواعيد', 'Hours'), <bdi key="hours">{txt(hold, 'pickup_hours')}</bdi>],
          ]} />
          {txt(hold, 'decision_note') && <p dir="auto" className="rounded-control bg-sunken p-3.5 text-[14.5px]">{txt(hold, 'decision_note')}</p>}
          <button type="button" title={holdId} onClick={() => void navigator.clipboard.writeText(holdId).then(() => toast(t('رقم الحجز اتنسخ.', 'Booking number copied.'), { tone: 'success' }), () => {})} className="min-h-11 text-[13.5px] text-muted hover:text-text">{t('رقم الحجز', 'Booking number')} · <span className="ltr-text">#{holdId.split('-')[0]!.toUpperCase()}</span></button>
        </Card>
      </div>
      <div className="space-y-4 lg:sticky lg:top-20">
        {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
        {buyer && status === 'completed' && <ReviewEntry holdId={holdId} />}
        <Group className={busy ? 'pointer-events-none opacity-60' : undefined}>
          {!buyer && open(hold) && <RowLink icon="camera" title={t('ابعت صورة قبل الاستلام', 'Send a pre-pickup photo')} onClick={() => camera.current?.click()} />}
          {buyer && status === 'completed' && <RowLink icon="tool" title={t('سجّل في الصيانة', 'Log in service history')} href={`/settings/cars?receipt=${holdId}`} />}
          {!delivery && buyer && status === 'reserved' && extension === null && <RowLink icon="moreTime" title={t('اطلب تمديد', 'Request extension')} onClick={() => setAsking({ kind: 'hours', action: 'request_extension', title: t('مدة التمديد', 'Extension duration') })} />}
          {!delivery && !buyer && status === 'reserved' && extension !== null && <RowLink icon="checkCircle" title={t('وافق على التمديد', 'Approve extension')} onClick={() => void act('approve_extension')} />}
          {!delivery && !buyer && status === 'reserved' && extension !== null && <RowLink icon="block" title={t('ارفض التمديد', 'Decline extension')} onClick={() => void act('deny_extension')} />}
          {delivery && !buyer && status === 'reserved' && eta && !arrived && <RowLink icon="schedule" title={t('غيّر معاد الوصول', 'Change arrival time')} onClick={() => setAsking({ kind: 'eta', action: 'set_eta' })} />}
          <RowLink icon="chat" title={t('افتح المحادثة', 'Open conversation')} onClick={() => void chat()} />
          {!buyer && status === 'pending' && <RowLink danger icon="block" title={t('ارفض الحجز', 'Decline booking')} onClick={async () => { const note = await ask({ title: t('ارفض الحجز', 'Decline booking'), icon: 'block', danger: true, confirm: t('ارفض الحجز', 'Decline booking'), input: { label: t('ممكن تكتب سبب الرفض', 'Reason (optional)'), max: 500 } }); if (note !== null) await act('reject', { note }); }} />}
          {canCancel && <RowLink danger icon="cancel" title={t('الغي الحجز', 'Cancel booking')} onClick={() => void sure(t('تلغي الحجز؟', 'Cancel this booking?'), t('هنقول للمحل إنك لغيت الحجز.', 'We will tell the store you cancelled.'), () => act('cancel'), true)} />}
        </Group>
        <input ref={camera} data-testid="pickup-photo" type="file" accept="image/png,image/jpeg" capture="environment" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void preparePhoto(file).then((ready) => setAsking({ kind: 'photo', file: ready }), setError); }} />
      </div>
      {asking?.kind === 'hours' && (
        <Dialog open onClose={() => setAsking(null)} icon="schedule" title={asking.title}><div className="grid gap-2 pb-5">{[12, 24, 48].map((hours) => <Button key={hours} variant="outline" size="lg" icon="schedule" className="justify-start" onClick={() => void act(asking.action, { hours })}>{n(t(`${hours} ساعة`, `${hours} hours`))}</Button>)}</div></Dialog>
      )}
      {asking?.kind === 'eta' && <NumberDialog title={t('حدّد معاد الوصول', 'Set arrival time')} label={t('عدد الدقايق من دلوقتي', 'Minutes from now')} placeholder="60" length={5} valid={(v) => Number(v) >= 1 && Number(v) <= 10080} error={n(t('اكتب مدة من دقيقة لحد 7 أيام.', 'Enter a duration from one minute to seven days.'))} onClose={() => setAsking(null)} onDone={(v) => void courier(asking.action, { minutes: Number(v) })} />}
      {asking?.kind === 'code' && <NumberDialog title={t('أكّد إنك سلّمت الطلب', 'Confirm delivery')} label={t('كود التسليم من العميل', 'Delivery code from the buyer')} length={6} valid={(v) => /^\d{6}$/.test(v)} error={n(t('اكتب كود من 6 أرقام.', 'Enter the 6-digit code.'))} onClose={() => setAsking(null)} onDone={(code) => void courier('verify', { code })} />}
      {asking?.kind === 'photo' && (
        <Dialog open onClose={() => setAsking(null)} icon="camera" title={t('ابعت صورة القطعة للعميل؟', 'Send part photo to customer?')} footer={<><Button variant="outline" onClick={() => setAsking(null)}>{t('إلغاء', 'Cancel')}</Button><Button icon="send" onClick={() => void run(async () => { const room = await interaction.openChat(txt(hold, 'offer_id')); await interaction.sendPhoto(room, crypto.randomUUID(), asking.file); router.push(`/interaction/chat/${room}`); })}>{t('ابعت', 'Send')}</Button></>}>
          <BlobImage file={asking.file} alt={t('صورة القطعة', 'Part photo')} className="max-h-[50dvh] w-full rounded-control object-contain" />
        </Dialog>
      )}
    </div>
    </div>
  );
}
function NumberDialog({ title, label, placeholder, length, valid, error, onClose, onDone }: { title: string; label: string; placeholder?: string; length: number; valid: (value: string) => boolean; error: string; onClose: () => void; onDone: (value: string) => void }) {
  const { t } = useFormat();
  const [value, setValue] = useState('');
  const [tried, setTried] = useState(false);
  const digits = asciiDigits(value).replace(/\D/g, '');
  const submit = () => { setTried(true); if (valid(digits)) onDone(digits); };
  return (
    <Dialog open onClose={onClose} icon="pin" title={title} footer={<><Button variant="outline" onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button onClick={submit}>{t('تأكيد', 'Confirm')}</Button></>}>
      <Field label={label} error={tried && !valid(digits) ? error : undefined}><Input autoFocus inputMode="numeric" autoComplete="off" dir="ltr" maxLength={length} placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} /></Field>
    </Dialog>
  );
}
function Tracking({ hold }: { hold: Row }) {
  const f = useFormat();
  const { t } = f;
  const status = txt(hold, 'status');
  const [dispatched, done] = [when(hold, 'delivery_dispatched_at'), when(hold, 'delivery_completed_at')];
  const code = flag(hold, 'customer') ? txt(hold, 'delivery_code') : '';
  const expiry = f.dateTime(when(hold, 'delivery_code_expires_at'));
  const steps: [string, string | null][] = [
    ...(status === 'pending' ? [[f.booking('pending'), null] as [string, null]] : []),
    ...(status === 'reserved' || dispatched ? [[f.booking('delivery_preparing'), null] as [string, null]] : []),
    ...(['dispatched', 'arrived', 'completed'] as const).flatMap((key) => { const at = when(hold, `delivery_${key}_at`); return at ? [[f.booking(`delivery_${key}`), f.dateTime(at)] as [string, string]] : []; }),
    ...(status === 'completed' && !done ? [[f.booking('delivery_completed'), null] as [string, null]] : []),
  ];
  return (
    <Section icon="delivery" title={t('تتبّع التوصيل', 'Delivery tracking')}>
      {status !== 'completed' && !when(hold, 'delivery_arrived_at') && <Facts rows={[[t('الطلب هيوصل إمتى؟', 'Expected arrival'), f.dateTime(when(hold, 'delivery_eta')) || (status === 'pending' ? t('بعد ما المحل يأكّد', 'After the store confirms') : t('مستنيين المحل يحدد المعاد', 'Waiting for the store to set a time'))]]} />}
      <Timeline steps={steps} />
      {code && (
        <div className="rounded-card bg-accent-soft p-4 text-center">
          <p className="font-semibold">{t('كود التسليم', 'Delivery code')}</p>
          <p className="my-1 text-[36px] font-bold tracking-[.2em] text-primary"><span className="ltr-text select-all">{code}</span></p>
          <p className="text-[14px]">{t('ادّي الكود للمندوب بعد ما تستلم الطلب.', 'Give the courier this code after receiving the order.')}</p>
          {expiry && <p className="text-[13px] text-muted">{t(`صالح لحد ${expiry}`, `Valid until ${expiry}`)}</p>}
        </div>
      )}
    </Section>
  );
}
function ReviewEntry({ holdId }: { holdId: string }) {
  const { t } = useFormat();
  const query = useQuery({ queryKey: ['reservation-review', holdId], queryFn: async () => (await interaction.reservationReview(holdId)) ?? null });
  if (query.isPending) return null;
  if (query.data) return <Notice tone="success">{t('تقييمك اتبعت.', 'Review sent.')}</Notice>;
  return <ButtonLink href={`/interaction/reservation/${holdId}/review`} size="lg" block icon="star">{t('قيّم المحل', 'Rate the store')}</ButtonLink>;
}
