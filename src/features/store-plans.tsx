'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useFormat } from '@/app/providers';
import { Panel } from '@/components/brand';
import { Dialog, confirm } from '@/components/dialogs';
import { Icon, IconTile } from '@/components/icon';
import { PaymentMethods, TransferDetails } from '@/components/payment';
import { BlobImage } from '@/components/photo-slots';
import { toast } from '@/components/toast';
import { Block, Button, ButtonLink, Card, Empty, Field, Input, Money, Notice, Pill, Query, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
import { errorText } from '@/lib/errors';
import type { Format } from '@/lib/format';
import { preparePhoto } from '@/lib/images';
import * as market from '@/lib/market';
import { type Row, child, flag, id, list, num, txt, when } from '@/lib/row';
import { StorePage } from './store';

const nameOf = (f: Format, row: Row | null | undefined) => f.t(txt(row, 'name_ar') || txt(row, 'name_en'), txt(row, 'name_en') || txt(row, 'name_ar'));
type Purchase = { kind: 'plan' | 'ad'; item: string; label: string; amount: number; product: string | null };

export function PlansScreen({ store }: { store: string }) {
  const { t } = useFormat();
  return <StorePage store={store} width="wide" title={t('الباقات والإعلانات', 'Plans and ads')}><Billing store={store} /></StorePage>;
}
function Billing({ store }: { store: string }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const query = useQuery({ queryKey: ['billing', store], queryFn: async () => (await market.billing(store)) ?? null });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [paying, setPaying] = useState<(Purchase & { methods: Row[] }) | null>(null);
  const [packageId, setPackageId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const refresh = () => queries.invalidateQueries({ queryKey: ['billing', store] });
  const run = async (key: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(key); setError(null);
    try { await work(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  // Prices and methods are read again right before paying, so nobody transfers an old amount.
  const pay = (purchase: Purchase) => run(purchase.item, async () => {
    const fresh = await market.billing(store);
    const current = list(fresh, purchase.kind === 'plan' ? 'plans' : 'ad_packages').find((row) => id(row) === purchase.item);
    const methods = list(fresh, 'methods');
    if (!flag(fresh, 'payments_enabled') || !methods.length || num(current, purchase.kind === 'plan' ? 'monthly_minor' : 'price_minor') !== purchase.amount) {
      toast(t('بيانات الدفع اتغيّرت. راجع الخيارات المحدثة.', 'Payment details changed. Review the updated options.'));
      await refresh();
      return;
    }
    setPaying({ ...purchase, methods });
  });
  return (
    <Query query={query}>{(billing) => {
      if (!billing) return <Empty icon="store" title={t('باقات المحل', 'Store plans')}>{t('سجّل الدخول بحساب محل موثّق.', 'Sign in with a verified store.')}</Empty>;
      const [plans, packages, payments, ads] = [list(billing, 'plans'), list(billing, 'ad_packages'), list(billing, 'payments'), list(billing, 'ads')];
      const paymentsOn = flag(billing, 'payments_enabled') && list(billing, 'methods').length > 0;
      const pendingPlan = payments.some((row) => txt(row, 'status') === 'pending' && txt(row, 'kind') === 'plan');
      const current = txt(billing, 'plan');
      const chosen = packages.find((row) => id(row) === packageId) ?? packages[1] ?? packages[0];
      const adProducts = list(billing, 'products').filter((row) => !flag(row, 'advertised'));
      const product = adProducts.find((row) => id(row) === productId) ?? adProducts[0];
      const price = num(chosen, 'price_minor') ?? 0;
      return (
        <div className="space-y-8">
          {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
          <div className="grid gap-(--gap) lg:grid-cols-[1.6fr_1fr]">
            <PlanHero billing={billing} plans={plans} />
            <div className="space-y-3">
              {flag(billing, 'trial_available') && (
                <Card className="space-y-3 bg-success-bg">
                  <div className="flex items-start gap-3"><IconTile name="sparkles" tone="success" size={44} /><div><h2 className="text-[17px]">{f.n(t('جرّب الأساسية 7 أيام ببلاش', 'Try Basic free for 7 days'))}</h2><p className="text-[14px]">{t('من غير تحويل ومن غير ما نطلب أي بيانات دفع.', 'No transfer and no payment details needed.')}</p></div></div>
                  <Button block icon="sparkles" busy={busy === 'trial'} disabled={busy !== null} onClick={() => void run('trial', async () => { await market.startTrial(store); toast(f.n(t('بدأت تجربة الأساسية المجانية لمدة 7 أيام.', 'Your 7-day free Basic trial has started.')), { tone: 'success' }); await refresh(); })}>{t('ابدأ التجربة المجانية', 'Start free trial')}</Button>
                </Card>
              )}
              {!paymentsOn && <Notice title={t('الدفع من التطبيق متوقف', 'In-app payment is paused')} action={<ButtonLink href="/interaction/support" size="sm" variant="outline">{t('الدعم', 'Support')}</ButtonLink>}>{t('تقدر تشوف الباقات والأسعار. للاشتراك أو الإعلان كلّم فريق موجود فين من الدعم.', 'You can still see plans and prices. To subscribe or advertise, contact Mawgood Fen support.')}</Notice>}
              {flag(billing, 'products_need_plan') && current === 'free' && <Notice tone="warning">{t('عرض المنتجات في السوق محتاج باقة. ابدأ التجربة أو اشترك.', 'Listing products in the market needs a plan. Start the trial or subscribe.')}</Notice>}
            </div>
          </div>
          <Block title={t('الباقات الشهرية', 'Monthly plans')}>
            <p className="-mt-1 mb-4 text-muted">{t('كل ما تكبر الباقة، عروضك توصل لعملاء أكتر ومحلك يظهر أعلى.', 'Bigger plans reach more buyers and rank your store higher.')}</p>
            <ul className="stagger grid gap-(--gap) sm:grid-cols-2 xl:grid-cols-4">
              {plans.map((plan) => <li key={id(plan)}><PlanCard plan={plan} current={id(plan) === current} trial={id(plan) === current && flag(billing, 'trial')} popular={id(plan) === 'pro'} pending={paymentsOn && pendingPlan} busy={busy === id(plan)}
                onPay={paymentsOn ? () => void pay({ kind: 'plan', item: id(plan), label: nameOf(f, plan), amount: num(plan, 'monthly_minor') ?? 0, product: null }) : undefined} /></li>)}
            </ul>
          </Block>
          <div className={cn('grid items-start gap-8', payments.length > 0 && 'xl:grid-cols-2')}>
            <Block title={t('أعلن عن منتج', 'Advertise a product')}>
              <p className="-mt-1 mb-4 text-muted">{t('المنتج المعلن يظهر أول حاجة في الرئيسية والبحث بعلامة "إعلان".', 'An advertised product shows first on Home and in search, marked "Ad".')}</p>
              <div className="space-y-3">
                {ads.map((ad) => <Card key={id(ad)} className="flex items-center gap-3"><IconTile name="campaign" size={42} /><div className="min-w-0 flex-1"><strong className="block truncate"><bdi>{txt(ad, 'product_title')}</bdi></strong>{when(ad, 'ends_at') && <span className="text-[13.5px] text-muted">{t(`شغّال لحد ${f.dateTime(when(ad, 'ends_at'))}`, `Running until ${f.dateTime(when(ad, 'ends_at'))}`)}</span>}</div><Pill tone="success">{t('شغّال', 'Live')}</Pill></Card>)}
                <Card className="@container space-y-4">
                  <h3 className="text-[15px]">{t('المدة', 'How long')}</h3>
                  <div role="radiogroup" aria-label={t('المدة', 'How long')} className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
                    {packages.map((row) => { const on = id(row) === id(chosen); return <button key={id(row)} type="button" role="radio" aria-checked={on} onClick={() => setPackageId(id(row))} className={cn('press rounded-control border p-3 text-start', on ? 'border-primary bg-accent-soft' : 'border-line-strong hover:bg-sunken')}><strong className="block text-[15px]">{nameOf(f, row)}</strong><Money value={num(row, 'price_minor')} className="text-[14px] text-muted" /></button>; })}
                  </div>
                  {adProducts.length ? <Field label={t('المنتج', 'Product')}><Select value={id(product)} onChange={(e) => setProductId(e.target.value)}>{adProducts.map((row) => <option key={id(row)} value={id(row)}>{txt(row, 'title')}</option>)}</Select></Field> : <p className="text-[14.5px] text-muted">{t('ضيف منتج معروض الأول عشان تعلن عنه.', 'Add a listed product first to advertise it.')}</p>}
                  <Button block className="@2xl:w-auto" icon="campaign" busy={busy !== null && busy === id(chosen)} disabled={!paymentsOn || !chosen || !product || busy !== null} onClick={() => void pay({ kind: 'ad', item: id(chosen), label: `${nameOf(f, chosen)} · ${txt(product, 'title')}`, amount: price, product: id(product) })}>{chosen ? t(`أعلن بـ ${f.money(price)}`, `Advertise for ${f.money(price)}`) : t('أعلن', 'Advertise')}</Button>
                </Card>
              </div>
            </Block>
            {payments.length > 0 && <Block title={t('مدفوعاتك', 'Your payments')}><Card className="divide-y divide-line py-1">{payments.map((payment) => <PaymentRow key={id(payment)} payment={payment} onCancel={async () => { if (await confirm({ title: t('تلغي الطلب ده؟', 'Cancel this request?'), icon: 'cancel', danger: true, confirm: t('إلغاء الطلب', 'Cancel request'), run: () => market.cancelPayment(id(payment)) })) await refresh(); }} />)}</Card></Block>}
          </div>
          <p className="text-center text-[13.5px] text-muted">{t('كل الباقات شهرية وبتتجدد بتحويل جديد. مفيش خصم تلقائي من حسابك.', 'All plans are monthly and renew with a new transfer. Nothing is charged automatically.')}</p>
          {paying && <Payment store={store} purchase={paying} onClose={() => setPaying(null)} onSent={() => { setPaying(null); toast(t('وصلنا التحويل. هنراجعه ونفعّل طلبك في أقرب وقت.', 'Transfer received. We will check it and turn it on soon.'), { tone: 'success' }); void refresh(); }} />}
        </div>
      );
    }}</Query>
  );
}
function PlanHero({ billing, plans }: { billing: Row; plans: Row[] }) {
  const f = useFormat();
  const { t, n } = f;
  const current = txt(billing, 'plan');
  const plan = plans.find((row) => id(row) === current) ?? child(billing, 'free');
  const ends = when(billing, 'expires_at');
  // eslint-disable-next-line react-hooks/purity -- a wording choice, not state
  const soon = ends !== null && ends.getTime() - Date.now() < 4 * 86_400_000;
  const date = f.dateTime(ends);
  const reach = num(plan, 'reach_km') ?? 0;
  return (
    <Card className="flex flex-col justify-center gap-5 sm:p-8">
      <div className="flex items-center gap-4"><IconTile name="trophy" size={52} /><div className="min-w-0 flex-1"><p className="text-[14px] text-muted">{t('باقتك الحالية', 'Your plan')}</p><h2 className="text-[28px] leading-tight">{current === 'free' ? t('بدون باقة', 'No plan') : nameOf(f, plan)}</h2></div>{flag(billing, 'trial') && <span className="rounded-full bg-success-bg px-3 py-1 text-[13px] font-semibold text-success">{t('تجربة مجانية', 'Free trial')}</span>}</div>
      {ends && <p className={cn('text-[14.5px]', soon ? 'text-warning' : 'text-muted')}>{soon ? t(`بتخلص ${date}. جدّد عشان عروضك متقفش.`, `Ends ${date}. Renew so your offers keep going.`) : t(`سارية لحد ${date}`, `Active until ${date}`)}</p>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Meter label={t('عروض الشهر ده', 'Offers this month')} used={num(billing, 'offer_count') ?? 0} limit={flag(billing, 'limits_enabled') ? num(plan, 'offer_limit') : null} />
        <Meter label={t('منتجات معروضة', 'Listed products')} used={num(billing, 'product_count') ?? 0} limit={num(plan, 'product_limit') || null} />
      </div>
      {reach > 0 && <p className="flex items-center gap-2 text-[14px]"><Icon name="radar" size={16} className="text-success" />{n(t(`طلبات العملاء بتوصلك من مسافة أبعد بـ ${reach} كم`, `Buyer requests reach you from ${reach} km further away`))}</p>}
    </Card>
  );
}
function Meter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const { t, n } = useFormat();
  const unlimited = limit !== null && limit >= 10_000;
  const share = limit === null || unlimited || limit === 0 ? 0 : Math.min(1, used / limit);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-2 text-[14px]"><span className="text-muted">{label}</span><strong>{n(limit === null ? used : unlimited ? t(`${used} · بلا حدود`, `${used} · unlimited`) : t(`${used} من ${limit}`, `${used} of ${limit}`))}</strong></p>
      {limit !== null && !unlimited && <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised"><div className={cn('h-full rounded-full', share >= 0.9 ? 'bg-warning' : 'bg-accent-fill')} style={{ width: `${share * 100}%` }} /></div>}
    </div>
  );
}
function PlanCard({ plan, current, trial, popular, pending, busy, onPay }: { plan: Row; current: boolean; trial: boolean; popular: boolean; pending: boolean; busy: boolean; onPay?: (() => void) | undefined }) {
  const f = useFormat();
  const { t, n } = f;
  const [offers, products, reach, rank, days] = ['offer_limit', 'product_limit', 'reach_km', 'search_rank', 'trial_days'].map((key) => num(plan, key) ?? 0) as [number, number, number, number, number];
  const perks = [
    offers >= 10_000 ? t('عروض بلا حدود', 'Unlimited offers') : t(`${offers} عرض في الشهر`, `${offers} offers a month`),
    t(`لحد ${products} منتج معروض`, `Up to ${products} listed products`),
    reach > 0 ? t(`طلبات من مسافة أبعد بـ ${reach} كم`, `Requests from ${reach} km further`) : t('الوصول العادي لطلبات منطقتك', 'Normal reach in your area'),
    rank >= 4 ? t('أول المحلات في البحث', 'Top of search results') : rank === 3 ? t('ترتيب أعلى في البحث وعلامة مميّز', 'Higher in search + featured badge') : rank === 2 ? t('ترتيب أعلى في البحث', 'Higher in search results') : t('ظهور في البحث', 'Listed in search'),
    ...(days > 0 ? [t(`أول ${days} أيام مجانًا`, `First ${days} days free`)] : []),
  ];
  return (
    <Card as="article" className={cn('flex h-full flex-col gap-4 p-5 lg:p-6', popular && 'night bg-[#0a0d18]! [--accent-soft:rgb(255_255_255/.14)]')}>
      <div className="flex min-h-11 items-center gap-3"><h3 className="flex-1 text-[20px]">{nameOf(f, plan)}</h3>{current ? <Pill tone="success">{trial ? t('تجربتك الحالية', 'Your trial') : t('باقتك', 'Current')}</Pill> : popular && <Pill tone="brand">{t('الأكثر طلبًا', 'Most popular')}</Pill>}</div>
      <p><Money value={num(plan, 'monthly_minor')} className="text-[34px] font-bold" /><span className="text-[14px] text-muted">{t(' / شهر', ' / month')}</span></p>
      <ul className="flex-1 space-y-2.5 border-t border-line pt-4 text-[14.5px]">{perks.map((perk) => <li key={perk} className="flex gap-2"><Icon name="checkCircleFill" size={17} className="mt-0.5 flex-none text-success" />{n(perk)}</li>)}</ul>
      {(onPay || pending) && <Button block variant={current || popular ? 'primary' : 'tonal'} icon={pending ? 'hourglass' : 'payments'} busy={busy} disabled={pending} onClick={onPay}>{pending ? t('فيه دفعة بنراجعها', 'A payment is being checked') : current ? (trial ? t('اشترك بعد التجربة', 'Subscribe after trial') : t('جدّد شهر كمان', 'Renew for a month')) : t('اشترك', 'Subscribe')}</Button>}
    </Card>
  );
}
function PaymentRow({ payment, onCancel }: { payment: Row; onCancel: () => void }) {
  const f = useFormat();
  const { t } = f;
  const status = txt(payment, 'status');
  const [label, tone] = ({ approved: [t('اتفعّل', 'Approved'), 'success'], rejected: [t('اترفض', 'Rejected'), 'danger'], cancelled: [t('اتلغى', 'Cancelled'), 'neutral'] } as const)[status] ?? ([t('بنراجعه', 'Checking'), 'warning'] as const);
  const raw = txt(payment, 'item_label');
  const parts = raw.split(' / ');
  const item = parts.length === 2 ? t(parts[1]!, parts[0]!) : raw;
  const ad = txt(payment, 'kind') === 'ad';
  return (
    <div className="flex items-start gap-3 py-3.5">
      <IconTile name={ad ? 'campaign' : 'trophy'} tone={tone} size={40} />
      <div className="min-w-0 flex-1"><strong className="block">{ad ? t(`إعلان · ${item}`, `Ad · ${item}`) : t(`باقة ${item}`, `${item} plan`)}</strong><span className="text-[13.5px] text-muted">{[f.money(num(payment, 'amount_minor')), f.dateTime(when(payment, 'created_at'))].filter(Boolean).join(' · ')}</span>
        {status === 'rejected' && txt(payment, 'review_note') && <p dir="auto" className="text-[13.5px] text-error">{txt(payment, 'review_note')}</p>}
        {status === 'pending' && <div><Button variant="ghost" size="sm" className="-ms-3" onClick={onCancel}>{t('إلغاء الطلب', 'Cancel request')}</Button></div>}</div>
      <Pill tone={tone}>{label}</Pill>
    </div>
  );
}
function Payment({ store, purchase, onClose, onSent }: { store: string; purchase: Purchase & { methods: Row[] }; onClose: () => void; onSent: () => void }) {
  const f = useFormat();
  const { t, n } = f;
  const [key] = useState(() => crypto.randomUUID());
  const [method, setMethod] = useState(id(purchase.methods[0]));
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState<Blob | null>(null);
  const [busy, setBusy] = useState<'read' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const chosen = purchase.methods.find((row) => id(row) === method);
  const read = async (file: File | undefined) => {
    if (!file) return;
    setBusy('read'); setError(null);
    try { setProof(await preparePhoto(file, { edge: 1600 })); } catch { setError(t('مقدرناش نقرا الصورة. جرّب صورة تانية.', 'We could not read that image. Try another.')); } finally { setBusy(null); }
  };
  const send = async () => {
    if (!proof || !method || busy) return;
    setBusy('send'); setError(null);
    try { await market.submitPayment({ store, key, kind: purchase.kind, item: purchase.item, product: purchase.product, method, reference: reference.trim(), proof }); onSent(); } catch (e) { setError(errorText(f, e)); setBusy(null); }
  };
  return (
    <Dialog open wide busy={busy !== null} onClose={onClose} icon="payments" title={t('ادفع بالتحويل', 'Pay by transfer')} description={purchase.label}
      footer={<Button size="lg" block icon="send" busy={busy === 'send'} disabled={!proof || !method || busy !== null} onClick={() => void send()}>{proof ? t('ابعت للمراجعة', 'Send for review') : t('ارفع صورة التحويل الأول', 'Upload the screenshot first')}</Button>}>
      <div className="space-y-5">
        <Panel className="p-5 text-center"><p className="text-[14px] text-on-navy-muted">{t('المبلغ المطلوب', 'Amount to send')}</p><Money value={purchase.amount} className="text-[32px] font-bold" /></Panel>
        <div className="space-y-3"><h3 className="text-[16px]">{n(t('1. اختار طريقة التحويل', '1. Choose how to send'))}</h3><PaymentMethods methods={purchase.methods} value={method} onChange={setMethod} disabled={busy !== null} />{chosen && <TransferDetails method={chosen} />}</div>
        <div className="space-y-3">
          <h3 className="text-[16px]">{n(t('2. ارفع صورة التحويل', '2. Upload the transfer screenshot'))}</h3>
          <button type="button" disabled={busy !== null} onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void read(e.dataTransfer.files[0]); }}
            className={cn('relative grid min-h-40 w-full place-items-center overflow-hidden rounded-card border-2 border-dashed p-4 text-center press [--press:.99]', proof ? 'border-line-strong' : 'border-primary bg-accent-soft/50 hover:bg-accent-soft')}>
            {proof ? <><BlobImage file={proof} alt={t('صورة التحويل', 'Transfer screenshot')} className="max-h-64 object-contain" /><Pill tone="brand" icon="image" className="absolute bottom-3 end-3">{t('غيّر الصورة', 'Change photo')}</Pill></>
              : <span><Icon name="image" size={28} className="mx-auto text-primary" /><strong className="mt-2 block">{t('اختار صورة التحويل', 'Choose the screenshot')}</strong><span className="text-[13.5px] text-muted">{t('لازم يظهر فيها المبلغ والتاريخ ورقم العملية', 'It must show the amount, date and transaction number')}</span></span>}
          </button>
          <input ref={input} data-testid="proof" type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ''; }} />
          <Field label={t('رقم العملية', 'Transaction number')} optional><Input icon="receipt" dir="ltr" maxLength={80} disabled={busy !== null} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
        <p className="text-[13.5px] text-muted">{t('بنراجع التحويل عادةً في نفس اليوم، وبيوصلك إشعار أول ما يتفعّل.', 'We usually check transfers the same day and notify you when it is on.')}</p>
      </div>
    </Dialog>
  );
}
