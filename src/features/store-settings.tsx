'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useFormat } from '@/app/providers';
import { Dialog } from '@/components/dialogs';
import { Icon, type IconName } from '@/components/icon';
import { Button, Card, Count, Chip, Empty, Facts, Field, Input, Notice, Query, RowLink, Section, Segmented, Select, Toggle } from '@/components/ui';
import { errorText } from '@/lib/errors';
import { decimalMoney, parseMinor } from '@/lib/format';
import * as market from '@/lib/market';
import { partGroups } from '@/lib/parts';
import { type Row, flag, id, list, num, strings, txt } from '@/lib/row';
import { degrees } from '@/lib/validate';
import { useAreas } from './products';
import { StorePage, useStoreSettings } from './store';

export function StoreSettingsScreen({ store }: { store: string }) {
  const { t } = useFormat();
  return <StorePage store={store} width="wide" title={t('إعدادات المحل', 'Store settings')}><Settings store={store} /></StorePage>;
}
function Settings({ store }: { store: string }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const query = useStoreSettings(store);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [branch, setBranch] = useState<Row | null>(null);
  const save = async (change: Parameters<typeof market.storePreferences>[1]) => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      queries.setQueryData(['store-settings', store], await market.storePreferences(store, change));
      void queries.invalidateQueries({ queryKey: ['store-feed', store] });
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Query query={query}>{(settings) => {
      if (!flag(settings, 'owner')) return <Empty icon="lock" title={t('إعدادات المحل بيغيّرها صاحب المحل بس.', 'Only the store owner can change these settings.')} />;
      const groups = strings(settings, 'part_groups');
      return (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <div className="space-y-5">
            {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
            <Card className="divide-y divide-line py-1">
              <Toggle icon="inbox" label={t('استقبال الطلبات', 'Receive requests')} checked={flag(settings, 'enabled')} disabled={busy} onChange={(enabled) => void save({ enabled })} />
              <Toggle icon="delivery" label={t('المحل عنده توصيل', 'Offer delivery')} checked={flag(settings, 'delivery')} disabled={busy} onChange={(delivery) => void save({ delivery })} />
            </Card>
            <Section title={t('أنواع القطع (الكل لو مفيش اختيار)', 'Part types (all if none selected)')}>
              <div className="flex flex-wrap gap-2">{partGroups.map((group) => { const on = groups.includes(group); return <Chip key={group} selected={on} icon={on ? 'check' : undefined} disabled={busy} onClick={() => void save({ groups: on ? groups.filter((g) => g !== group) : [...groups, group] })}>{f.choice(group)}</Chip>; })}</div>
            </Section>
            <Section title={t('فروع المحل', 'Branches')}>
              <div className="divide-y divide-line">{list(settings, 'branches').map((b) => <RowLink key={num(b, 'position')} icon="editLocation" title={<bdi>{txt(b, 'address')}</bdi>} subtitle={num(b, 'latitude') === null ? <span className="text-warning">{t('حدّد إحداثيات الفرع', 'Add branch coordinates')}</span> : <>{t('إحداثيات الفرع', 'Branch coordinates')} · <span className="ltr-text">{num(b, 'latitude')}, {num(b, 'longitude')}</span></>} onClick={() => setBranch(b)} />)}</div>
            </Section>
          </div>
          <Delivery store={store} enabled={flag(settings, 'delivery')} />
          {branch && <Coordinates store={store} branch={branch} onClose={() => setBranch(null)} onSaved={() => { setBranch(null); for (const name of ['store-settings', 'store-feed']) void queries.invalidateQueries({ queryKey: [name, store] }); }} />}
        </div>
      );
    }}</Query>
  );
}
function Coordinates({ store, branch, onClose, onSaved }: { store: string; branch: Row; onClose: () => void; onSaved: () => void }) {
  const f = useFormat();
  const { t } = f;
  const start = (key: string) => String(num(branch, key) ?? '');
  const [lat, setLat] = useState(start('latitude'));
  const [lng, setLng] = useState(start('longitude'));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [y, x] = [degrees(lat, 90), degrees(lng, 180)];
  const wrong = t('اكتب إحداثيات صحيحة.', 'Enter a valid coordinate.');
  const save = async () => {
    setTried(true);
    if (y === null || x === null || busy) return;
    setBusy(true); setError(null);
    try { await market.setBranchCoordinates(store, num(branch, 'position')!, y, x); onSaved(); } catch (e) { setError(e); setBusy(false); }
  };
  return (
    <Dialog open busy={busy} onClose={onClose} icon="editLocation" title={t('إحداثيات الفرع', 'Branch coordinates')} description={<bdi>{txt(branch, 'address')}</bdi>} footer={<><Button variant="outline" disabled={busy} onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button busy={busy} onClick={() => void save()}>{t('حفظ', 'Save')}</Button></>}>
      <div className="space-y-4">
        <Field label={t('خط العرض', 'Latitude')} error={tried && y === null ? wrong : undefined}><Input dir="ltr" inputMode="decimal" disabled={busy} value={lat} onChange={(e) => setLat(e.target.value)} /></Field>
        <Field label={t('خط الطول', 'Longitude')} error={tried && x === null ? wrong : undefined}><Input dir="ltr" inputMode="decimal" disabled={busy} value={lng} onChange={(e) => setLng(e.target.value)} /></Field>
        {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
      </div>
    </Dialog>
  );
}

function Delivery({ store, enabled }: { store: string; enabled: boolean }) {
  const { t } = useFormat();
  const areas = useAreas();
  const rules = useQuery({ queryKey: ['delivery-rules', store], queryFn: () => market.deliveryRules(store) });
  const both = { data: areas.data && rules.data ? { areas: areas.data, rules: rules.data } : undefined, error: areas.error ?? rules.error, isPending: areas.isPending || rules.isPending, refetch: () => { void areas.refetch(); void rules.refetch(); } };
  return (
    <Section icon="delivery" title={t('مناطق وأسعار التوصيل', 'Delivery areas and fees')}>
      <Query query={both}>{(data) => <DeliveryForm store={store} enabled={enabled} {...data} />}</Query>
    </Section>
  );
}
function DeliveryForm({ store, enabled, areas, rules }: { store: string; enabled: boolean; areas: Row[]; rules: Row[] }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const cities = new Map(areas.filter((a) => txt(a, 'city_id')).map((a) => [txt(a, 'city_id'), a]));
  const [city, setCity] = useState([...cities.keys()][0] ?? '');
  const [area, setArea] = useState('');
  const rule = (c: string, a: string) => rules.find((r) => txt(r, 'city_id') === c && txt(r, 'area_id') === a);
  const values = (c: string, a: string) => { const found = rule(c, a) ?? rule(c, ''); return { on: flag(found, 'enabled'), fee: decimalMoney(num(found, 'fee_minor') ?? 0) }; };
  const [form, setForm] = useState(() => values(city, area));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const choose = (c: string, a: string) => { setCity(c); setArea(a); setForm(values(c, a)); setSaved(false); setError(null); };
  const change = (next: Partial<typeof form>) => { setForm({ ...form, ...next }); setSaved(false); };
  const fee = parseMinor(form.fee);
  const save = async (reset: boolean) => {
    if (busy || (!reset && form.on && fee === null)) return;
    setBusy(true); setSaved(false); setError(null);
    try {
      await market.setDeliveryRule(store, city, area || null, reset ? null : form.on, fee ?? 0);
      await queries.invalidateQueries({ queryKey: ['delivery-rules', store] });
      if (reset) { const parent = area ? rule(city, '') : undefined; setForm({ on: flag(parent, 'enabled'), fee: decimalMoney(num(parent, 'fee_minor') ?? 0) }); }
      setSaved(true);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  if (!cities.size) return <Notice>{t('مفيش مدن للتوصيل دلوقتي.', 'There are no delivery cities right now.')}</Notice>;
  const cityRule = rule(city, '');
  return (
    <div className="space-y-4">
      {!enabled ? <Notice tone="warning">{t('التوصيل مقفول للمحل. الإعدادات دي هتشتغل لما تفتحه.', 'Delivery is off for this store. These settings apply when you turn it on.')}</Notice>
        : !rules.length && <Notice>{t('دلوقتي بتحدد الرسوم في كل عرض. بعد أول إعداد، التوصيل هيبقى للمناطق اللي فعّلتها.', 'You set delivery fees in each offer. When you add areas here, the store will only deliver to those areas.')}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('المدينة', 'City')}><Select disabled={busy} value={city} onChange={(e) => choose(e.target.value, '')}>{[...cities].map(([key, row]) => <option key={key} value={key}>{f.city(row)}</option>)}</Select></Field>
        <Field label={t('المنطقة', 'Area')}><Select disabled={busy} value={area} onChange={(e) => choose(city, e.target.value)}><option value="">{t('المدينة كلها', 'Entire city')}</option>{areas.filter((a) => txt(a, 'city_id') === city).map((a) => <option key={id(a)} value={id(a)}>{f.area(a)}</option>)}</Select></Field>
      </div>
      <Toggle label={t('شغّل التوصيل', 'Turn on delivery')} hint={area ? t('تقدر تضبط سعر وحالة المنطقة لوحدها.', 'Set a separate fee and delivery status for this area.') : t('إيقاف المدينة يوقف كل مناطقها.', 'Turning off a city pauses delivery to every area in it.')} checked={form.on} disabled={busy} onChange={(on) => change({ on })} />
      {area && cityRule && !flag(cityRule, 'enabled') && <Notice tone="warning">{t('المدينة مقفولة. فعّلها عشان إعداد المنطقة يشتغل.', 'This city is paused. Turn it on for the area setting to take effect.')}</Notice>}
      {form.on && <Field label={t('رسوم التوصيل بالجنيه', 'Delivery fee in EGP')} hint={t('اكتب صفر للتوصيل المجاني.', 'Enter zero for free delivery.')} error={fee === null ? t('اكتب مبلغ صحيح.', 'Enter a valid amount.') : undefined}><Input inputMode="decimal" disabled={busy} value={form.fee} onChange={(e) => change({ fee: e.target.value })} /></Field>}
      {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
      {saved && <Notice tone="success">{t('إعداد التوصيل اتحفظ.', 'Delivery setting saved.')}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button busy={busy} onClick={() => void save(false)}>{t('احفظ إعدادات التوصيل', 'Save delivery setting')}</Button>
        {rule(city, area) && <Button variant="ghost" disabled={busy} onClick={() => void save(true)}>{area ? t('استخدم إعداد المدينة', 'Use city setting') : t('إزالة إعداد المدينة', 'Remove city setting')}</Button>}
      </div>
    </div>
  );
}

// Performance ---------------------------------------------------------------------------------
export function InsightsScreen({ store }: { store: string }) {
  const { t } = useFormat();
  return <StorePage store={store} title={t('أداء المحل', 'Store performance')}><Insights store={store} /></StorePage>;
}
function Insights({ store }: { store: string }) {
  const f = useFormat();
  const { t, n } = f;
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const query = useQuery({ queryKey: ['store-insights', store, days], queryFn: () => market.storeInsights(store, Number(days) as 7 | 30 | 90) });
  const reply = (minutes: number | null) => {
    if (minutes === null) return '—';
    if (minutes < 60) return f.count(minutes, { one: 'دقيقة', two: 'دقيقتين', few: 'دقايق', many: 'دقيقة' }, ['min', 'min']);
    const hours = Math.round(minutes / 60);
    if (hours < 48) return f.count(hours, { one: 'ساعة', two: 'ساعتين', few: 'ساعات', many: 'ساعة' }, ['h', 'h']);
    return f.count(Math.round(hours / 24), { one: 'يوم', two: 'يومين', few: 'أيام', many: 'يوم' }, ['day', 'days']);
  };
  return (
    <div className="space-y-5">
      <Segmented label={t('الفترة', 'Period')} value={days} onChange={setDays} className="max-w-md" options={(['7', '30', '90'] as const).map((d) => [d, n(t(`${d} يوم`, `${d} days`))] as const)} />
      <Query query={query}>{(data) => {
        const count = (key: string) => num(data, key) ?? 0;
        const [matched, sent] = [count('matched'), count('offers_sent')];
        const rating = num(data, 'rating');
        const chosen = count('offers_selected');
        const most = Math.max(matched, sent, chosen, 1);
        // Each step is part of the one before it, so all three share one scale.
        const steps: [string, number][] = [[t('طلبات وصلتك', 'Requests received'), matched], [t('عروض بعتها', 'Offers sent'), sent], [t('عروض اتختارت', 'Offers chosen'), chosen]];
        const facts: [IconName, string, React.ReactNode][] = [
          ['trophy', t('نسبة الاختيار', 'Win rate'), sent === 0 ? '—' : n(`${Math.round((chosen * 100) / sent)}%`)], ['timer', t('متوسط سرعة الرد', 'Typical reply time'), reply(num(data, 'median_response_minutes'))],
        ];
        return (
          <div className="space-y-5">
            <div className="grid gap-(--gap) lg:grid-cols-[1.7fr_1fr]">
              <Card as="section" className="p-5 sm:p-7">
                <h2 className="text-[18px]">{t('من الطلب للاختيار', 'From request to sale')}</h2>
                <ul className="mt-6 space-y-6">{steps.map(([label, value], i) => (
                  <li key={label}>
                    <div className="flex items-baseline justify-between gap-4"><span className="text-[15px] text-muted">{label}</span><strong className="text-[24px] leading-tight lg:text-[28px]"><Count value={value} /></strong></div>
                    <div aria-hidden className="mt-2 h-2.5 rounded-e-[4px] bg-sunken"><div className="draw h-full rounded-e-[4px] bg-accent-fill" style={{ width: `${(value / most) * 100}%`, animationDelay: `${i * 140}ms` }} /></div>
                  </li>
                ))}</ul>
              </Card>
              <dl className="grid grid-cols-2 gap-(--gap) lg:grid-cols-1">{facts.map(([icon, label, value]) => <Card key={label} className="flex flex-col justify-center gap-3 p-5 sm:p-7"><dt className="flex items-center gap-2.5 text-[15px] text-muted"><Icon name={icon} size={20} />{label}</dt><dd className="text-[30px] font-bold leading-tight lg:text-[40px]">{value}</dd></Card>)}</dl>
            </div>
            {matched >= 4 && sent * 2 < matched && <Notice tone="warning">{t('رديت على أقل من نص الطلبات اللي وصلتك. كل ما ترد أسرع فرصتك تزيد.', 'You replied to fewer than half of the requests you received. Replying sooner gives you a better chance.')}</Notice>}
            <Card className="p-5"><Facts rows={[
              [t('التقييم', 'Rating'), rating === null ? t('لسه مفيش تقييمات', 'No reviews yet') : n(t(`${rating.toFixed(1)} من 5`, `${rating.toFixed(1)} / 5`))],
              rating !== null && [t('عدد التقييمات', 'Reviews'), n(count('reviews'))],
              [t('حجوزات اتسلمت', 'Finished bookings'), n(count('reservations_completed'))], [t('حجوزات مفتوحة دلوقتي', 'Active bookings'), n(count('reservations_open'))],
            ]} /></Card>
          </div>
        );
      }}</Query>
    </div>
  );
}
