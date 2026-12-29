'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useConfig, useFormat, useSession } from '@/app/providers';
import { Dialog, confirm } from '@/components/dialogs';
import { Icon, type IconName, IconTile } from '@/components/icon';
import { Photo, useOwner } from '@/components/market-ui';
import { BlobImage, PhotoSlots } from '@/components/photo-slots';
import { Page, Protected, stages } from '@/components/shell';
import { Stage } from '@/components/stage';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Chip, Choices, Empty, Facts, Failure, Field, IconButton, Input, Loading, Notice, Pill, Query, Select, Textarea, Toggle } from '@/components/ui';
import { type Vehicle, type VehicleLink, VehiclePicker, useVehicleProblems, yearNumber } from '@/components/vehicle-picker';
import { cn } from '@/lib/cn';
import { type Car, type Discovery, carKey, normalizeVin, updateDiscovery, validVin } from '@/lib/discovery';
import { errorText } from '@/lib/errors';
import { asciiDigits, decimalMoney, parseMinor } from '@/lib/format';
import * as market from '@/lib/market';
import { partCatalog, partGroups } from '@/lib/parts';
import { type Row, flag, id, list, num, photos, txt } from '@/lib/row';
import { submitCustomVehicle } from '@/lib/vehicles';
import { PartAssistance, type Suggestion } from './assist';
import { groupIcon, useAreas } from './products';

type Extra = { title: string; quantity: number; part_group: string };
type Draft = {
  title: string; car: Vehicle; vin: string; shareVin: boolean; part_number: string; quantity: string; notes: string; budget: string;
  area: string | null; city: string | null; radius: number; hours: number; condition: string; group: string; originality: string; fulfillment: string; urgent: boolean; extras: Extra[];
};
type Local = { key: string; id: string | null; step: number; basket: boolean; draft: Draft };

// The chassis number and trim travel in the notes as their own first lines, as the app sends them.
const vinLine = /^VIN: ([A-HJ-NPR-Z0-9]{17})\n?/;
const trimLine = /^Trim: ([^\n]{1,60})\n?/;
export function splitNotes(raw: string) {
  const rest = raw.replace(vinLine, '');
  return { vin: vinLine.exec(raw)?.[1] ?? '', trim: trimLine.exec(rest)?.[1] ?? '', notes: rest.replace(trimLine, '') };
}
const read = <T,>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
};
const write = (key: string, value: unknown) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private windows can refuse storage. */ }
};
const integer = (raw: string) => (/^\d{1,3}$/.test(asciiDigits(raw.trim())) ? Number(asciiDigits(raw.trim())) : null);

function firstDraft(record: Row | null, prefs: Discovery, part: string, group: string): Draft {
  const car = record ? null : prefs.vehicle;
  const notes = splitNotes(txt(record, 'notes'));
  const budget = num(record, 'budget_minor');
  return {
    title: record ? txt(record, 'title') : part,
    car: {
      make: record ? txt(record, 'make') : (car?.make ?? ''), model: record ? txt(record, 'model') : (car?.model ?? ''),
      year: String((record ? num(record, 'model_year') : car?.year) ?? ''), trim: record ? notes.trim : car ? (prefs.vehicles[carKey(car)]?.trim ?? '') : '', details: '',
    },
    vin: record ? notes.vin : (car?.vin ?? ''), shareVin: Boolean(notes.vin), part_number: txt(record, 'part_number'), notes: notes.notes,
    quantity: String(num(record, 'quantity') ?? 1), budget: budget === null ? '' : decimalMoney(budget),
    area: txt(record, 'area_id') || (record ? null : prefs.activeArea?.id) || null, city: txt(record, 'city_id') || null,
    radius: num(record, 'radius_km') ?? prefs.radius, hours: num(record, 'duration_hours') ?? 48,
    condition: txt(record, 'condition', 'any'), originality: txt(record, 'originality', 'any'),
    group: txt(record, 'part_group') || (partGroups.some((g) => g === group) ? group : 'other'),
    fulfillment: txt(record, 'fulfillment') || prefs.fulfillment, urgent: flag(record, 'urgent'),
    extras: list(record, 'extra_parts').map((e) => ({ title: txt(e, 'title'), quantity: num(e, 'quantity') ?? 1, part_group: txt(e, 'part_group', 'other') })),
  };
}
const linkFor = (prefs: Discovery, car: Vehicle, vin: string): VehicleLink | null => {
  const saved = prefs.garage.find((c) => c.make === car.make && c.model === car.model && String(c.year) === car.year && c.vin === vin);
  return saved ? (prefs.vehicles[carKey(saved)]?.link ?? null) : null;
};

export function RequestScreen({ id: requestId }: { id?: string }) {
  const { t } = useFormat();
  const part = useSearchParams().get('part');
  const title = requestId ? t('عدّل الطلب', 'Edit request') : t('اطلب قطعة', 'Request a part');
  return <Page title={title} back={requestId ? `/market/request/${requestId}` : '/home'} width="wide"><Protected icon="box" part={part}><Entry requestId={requestId} /></Protected></Page>;
}

function Entry({ requestId }: { requestId?: string | undefined }) {
  const { t } = useFormat();
  const user = useSession().active!.id;
  const config = useConfig();
  const cacheKey = `market.request.${user}.${requestId ?? 'new'}`;
  // Read once on arrival: autosave writes to the same place while the form is open.
  const query = useQuery({
    queryKey: ['request-form', cacheKey], gcTime: 0, staleTime: Infinity,
    queryFn: async (): Promise<{ record: Row | null; local: Local | null }> => {
      const record = requestId ? await market.request(requestId) : null;
      const local = read<Local>(cacheKey);
      const valid = local && typeof local.key === 'string' && local.draft?.car ? local : null;
      if (record || !valid?.id) return { record, local: valid };
      try {
        const saved = await market.request(valid.id);
        if (txt(saved, 'status') === 'draft') return { record: saved, local: valid };
        write(cacheKey, null);
        return { record: null, local: null };
      } catch {
        return { record: null, local: valid }; // Keep what was typed while the connection recovers.
      }
    },
  });
  if (config.loaded && !config.requests) return <Empty icon="pause" title={t('استقبال الطلبات متوقف مؤقتًا.', 'New requests are temporarily paused.')} />;
  return (
    <Query query={query}>{({ record, local }) => record && !flag(record, 'can_edit') && txt(record, 'status') !== 'draft'
      ? <Stage art="onboarding-offers" points={stages.box!(t)[1]} title={t('متقدرش تغيّر الطلب ده دلوقتي', 'You cannot change this request right now')} text={t('الطلب وصل للمحلات بالبيانات دي. تقدر تتابع عروضه أو تبدأ طلب جديد.', 'Stores already have it with these details. Follow its offers or start a new request.')}
          actions={<><ButtonLink href={`/market/request/${id(record)}`} size="lg" icon="box">{t('تفاصيل الطلب', 'Request details')}</ButtonLink><ButtonLink href="/new-request" variant="navy" size="lg" icon="add">{t('طلب جديد', 'New request')}</ButtonLink></>} />
      : <Form cacheKey={cacheKey} user={user} record={record} local={local} />}</Query>
  );
}

/** The last car used, recovered from past requests when this browser does not know it. */
function useLastCar(user: string, enabled: boolean) {
  const key = `market.vehicle.${user}`;
  return useQuery({
    queryKey: ['last-car', user], enabled, staleTime: Infinity, retry: false,
    queryFn: async () => {
      const known = read<string[]>(key);
      if (Array.isArray(known) && known.length === 3 && known.every((v) => typeof v === 'string' && v)) return known;
      const history = (await Promise.all((['active', 'closed', 'expired'] as const).map((g) => market.myRequests(g, 0)))).flat();
      const used = (r: Row) => txt(r, 'published_at') || txt(r, 'updated_at');
      const last = history.filter((r) => txt(r, 'make') && txt(r, 'model') && num(r, 'model_year')).sort((a, b) => used(b).localeCompare(used(a)))[0];
      if (!last) return null;
      const car = [txt(last, 'make'), txt(last, 'model'), String(num(last, 'model_year'))];
      write(key, car);
      return car;
    },
  }).data ?? null;
}
function useDebounced<T>(value: T, wait: number) {
  const [late, setLate] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setLate(value), wait); return () => clearTimeout(timer); }, [value, wait]);
  return late;
}

const commonParts = ['oil-filter', 'front-brake-pads', 'battery', 'spark-plugs', 'air-filter', 'front-shock-absorbers', 'engine-oil', 'wiper-blades'];
const stepIcons: IconName[] = ['tool', 'car', 'globe', 'factCheck'];

function Form({ cacheKey, user, record, local }: { cacheKey: string; user: string; record: Row | null; local: Local | null }) {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const queries = useQueryClient();
  const params = useSearchParams();
  const prefs = useOwner();
  const areas = useAreas();
  const editing = record !== null && txt(record, 'status') !== 'draft';
  const fresh = record === null && local === null;
  const [key] = useState(() => local?.key ?? (txt(record, 'client_key') || crypto.randomUUID()));
  const [draft, setDraft] = useState<Draft>(() => local?.draft ?? firstDraft(record, prefs, params.get('part')?.slice(0, 120) ?? '', params.get('group') ?? ''));
  const [link, setLink] = useState<VehicleLink | null>(() => linkFor(prefs, draft.car, draft.vin));
  const [step, setStep] = useState(Math.min(3, Math.max(0, local?.step ?? 0)));
  const [tried, setTried] = useState(false);
  const [slots, setSlots] = useState<market.Slot[]>(() => market.slotsFor(photos(record)));
  const [busy, setBusy] = useState<false | 'publish' | 'save' | 'photo'>(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const saved = useRef({ id: record ? id(record) : (local?.id ?? null), basket: local?.basket || draft.extras.length > 0, photos: photos(record), done: false });
  const top = useRef<HTMLDivElement>(null);
  const lastCar = useLastCar(user, !editing);
  const carProblems = useVehicleProblems(draft.car, link, { ask: 'year' });

  // Autosave on this device while typing.
  const touched = useRef(false);
  const snapshot = useRef<Local>(null);
  useEffect(() => { snapshot.current = { key, id: saved.current.id, step, basket: saved.current.basket, draft }; });
  const remember = useCallback(() => { if (!saved.current.done && snapshot.current) write(cacheKey, { ...snapshot.current, id: saved.current.id, basket: saved.current.basket }); }, [cacheKey]);
  useEffect(() => {
    if (!touched.current) return;
    const timer = setTimeout(remember, 220);
    return () => { clearTimeout(timer); remember(); };
  }, [draft, step, remember]);
  const change = (next: Partial<Draft>) => { touched.current = true; setDraft((d) => ({ ...d, ...next })); };
  const go = (next: number) => {
    touched.current = true;
    setStep(next); setTried(false); setError(null);
    requestAnimationFrame(() => { top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); top.current?.querySelector('h2')?.focus({ preventScroll: true }); });
  };

  const area = areas.data?.find((a) => id(a) === draft.area) ?? null;
  const cities = useMemo(() => new Map((areas.data ?? []).map((a) => [txt(a, 'city_id'), a])), [areas.data]);
  const delivery = draft.fulfillment === 'delivery';
  const city = draft.city ?? txt(area, 'city_id');
  const quantity = integer(draft.quantity);
  const budget = draft.budget.trim() ? parseMinor(draft.budget) : null;
  const vinOk = validVin(draft.vin);
  const number = t('اكتب رقم صحيح.', 'Enter a valid number.');
  const problems: Record<string, string | undefined>[] = [
    { title: !draft.title.trim() ? t('اكمل الخانة دي.', 'Complete this field.') : draft.title.trim().length < 2 ? t('اكتب حرفين أو أكتر في اسم القطعة.', 'Use at least 2 letters for the part.') : undefined },
    {
      ...carProblems,
      vin: draft.vin.trim() && !vinOk ? n(t('رقم الشاسيه 17 حرف ورقم من غير I أو O أو Q.', 'A VIN is 17 letters and digits, without I, O or Q.')) : undefined,
      quantity: quantity === null || quantity < 1 || quantity > 50 ? number : undefined,
    },
    {
      city: delivery && cities.size > 0 && !cities.has(city) ? t('اختار مدينة.', 'Choose a city.') : undefined,
      area: !area ? t('اختار منطقة.', 'Choose an area.') : undefined,
      budget: draft.budget.trim() && !budget ? number : undefined,
    },
    {},
  ];
  const broken = (index: number) => Object.values(problems[index]!).some(Boolean);
  const show = (index: number, name: string) => (tried && index === step ? problems[index]![name] : undefined);

  const fields = (shareVin: boolean): market.Fields => ({
    title: draft.title.trim(), make: draft.car.make.trim(), model: draft.car.model.trim(), part_number: draft.part_number.trim(),
    notes: [shareVin && vinOk && `VIN: ${normalizeVin(draft.vin)}`, draft.car.trim.trim() && `Trim: ${draft.car.trim.trim()}`, draft.notes.trim()].filter(Boolean).join('\n').slice(0, 1000),
    ...(!editing && (saved.current.basket || draft.extras.length > 0) && { extra_parts: draft.extras }),
    model_year: yearNumber(draft.car.year), quantity: quantity ?? 1, budget_minor: budget, area_id: draft.area, radius_km: draft.radius, duration_hours: draft.hours,
    condition: draft.condition, part_group: draft.group, originality: draft.originality, fulfillment: draft.fulfillment, urgent: draft.urgent,
  });
  const saveFields = async (shareVin = draft.shareVin) => {
    const requestId = await market.saveRequest(key, fields(shareVin));
    saved.current.id = requestId;
    if (draft.extras.length) saved.current.basket = true;
    remember();
    return requestId;
  };
  const syncPhotos = async (requestId: string, next: market.Slot[]) => {
    const stored = await market.syncPhotos(`request/${requestId}`, next, saved.current.photos);
    saved.current.photos = stored.flatMap((slot) => slot?.path ?? []);
    setSlots(stored);
    void queries.invalidateQueries({ queryKey: ['photo'] });
  };
  const run = async (kind: 'publish' | 'save' | 'photo', work: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind); setError(null);
    try { await work(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const addPhoto = (file: Blob) => void run('photo', async () => {
    const index = slots.findIndex((slot) => !slot);
    const next = slots.map((slot, i) => (i === index ? { file } : slot));
    setSlots(next);
    // Kept on the form until there is a request to attach it to.
    if (draft.title.trim().length < 2) return;
    await syncPhotos(await saveFields(), next);
  });
  const removePhoto = (index: number) => void run('photo', async () => {
    const next = slots.map((slot, i) => (i === index ? null : slot));
    setSlots(next);
    if (saved.current.id) await syncPhotos(saved.current.id, next);
  });

  const finish = (requestId: string) => {
    saved.current.done = true;
    write(cacheKey, null);
    for (const name of ['requests', 'request', 'badge']) void queries.invalidateQueries({ queryKey: [name] });
    router.replace(`/market/request/${requestId}`);
  };
  const submit = (publish: boolean, shareVin = draft.shareVin) => run(publish ? 'publish' : 'save', async () => {
    if (publish && !editing && saved.current.id) {
      // A lost answer can hide that the request already went out.
      const existing = await market.request(saved.current.id);
      if (txt(existing, 'status') !== 'draft') return finish(id(existing));
    }
    const requestId = await saveFields(shareVin);
    if (!editing) await syncPhotos(requestId, slots);
    if (publish && !editing) {
      await market.publishRequest(requestId);
      const year = yearNumber(draft.car.year)!;
      const car = prefs.garage.find((c) => c.make === draft.car.make && c.model === draft.car.model && c.year === year && c.vin === draft.vin);
      if (prefs.workshop && car) updateDiscovery(prefs.owner, (d) => ({ jobs: { ...d.jobs, [requestId]: { car: carKey(car), title: draft.title.trim() } } }));
      write(`market.vehicle.${user}`, [draft.car.make.trim(), draft.car.model.trim(), String(year)]);
      void queries.invalidateQueries({ queryKey: ['last-car'] });
      if (link?.custom) void submitCustomVehicle(link, { ...draft.car, make: draft.car.make.trim(), model: draft.car.model.trim(), year });
      toast(t('اتنشر بنجاح', 'Published successfully'));
    } else toast(editing ? t('حفظنا التعديلات.', 'Changes saved.') : t('المسودة اتحفظت.', 'Draft saved.'));
    finish(requestId);
  });
  const next = () => {
    setTried(true);
    if (broken(step)) {
      requestAnimationFrame(() => top.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (step < 3) return go(step + 1);
    const missing = [0, 1, 2].find(broken);
    if (missing === undefined) return void submit(true);
    go(missing); setTried(true);
  };
  const discard = async () => {
    if (!(await confirm({ title: t('تسيب التعديلات؟', 'Discard unsaved changes?'), message: t('المسودات اللي اتحفظت هتلاقيها في طلباتي.', 'Saved drafts remain in My requests.'), confirm: t('سيب التعديلات', 'Discard') }))) return;
    saved.current.done = true;
    write(cacheKey, null);
    router.replace('/requests');
  };

  // Cars to start from: saved ones first, then the last one used.
  type Pick = { make: string; model: string; year: string; vin: string; car?: Car };
  const cars: Pick[] = prefs.garage.map((car) => ({ make: car.make, model: car.model, year: String(car.year), vin: car.vin, car }));
  if (lastCar && !cars.some((c) => [c.make, c.model, c.year].join('|') === lastCar.join('|'))) cars.push({ make: lastCar[0]!, model: lastCar[1]!, year: lastCar[2]!, vin: '' });
  const useCar = (c: Pick) => {
    const car = { make: c.make, model: c.model, year: c.year, trim: c.car ? (prefs.vehicles[carKey(c.car)]?.trim ?? '') : '', details: '' };
    setLink(linkFor(prefs, car, c.vin));
    change({ car, vin: c.vin, shareVin: false });
  };
  const carLabel = (c: Pick) => {
    const base = `${c.make} ${c.model} ${c.year}`;
    if (!prefs.workshop || !c.car) return base;
    return prefs.clients[carKey(c.car)] ? `${base} · ${prefs.clients[carKey(c.car)]}` : c.vin.length >= 4 ? `${base} · …${c.vin.slice(-4)}` : base;
  };
  const carChips = cars.map((c, i) => (
    <Chip key={i} icon="car" disabled={Boolean(busy)} selected={c.make === draft.car.make && c.model === draft.car.model && c.year === draft.car.year && c.vin === draft.vin} onClick={() => useCar(c)}>{n(carLabel(c))}</Chip>
  ));
  const assist = (kind: 'image' | 'voice', s: Suggestion) => {
    const empty = (key: 'title' | 'part_number' | 'notes', value = '') => (!draft[key].trim() && value ? { [key]: value } : {});
    if (kind === 'voice') {
      const line = (s.text ?? '').split('\n')[0]!.trim();
      return change({ ...empty('notes', s.text), ...(line.length <= 120 && empty('title', line)) });
    }
    change({ ...empty('title', s.name), ...empty('part_number', s.part_number), ...empty('notes', s.specifications), ...(draft.group === 'other' && partGroups.some((g) => g === s.group) && { group: s.group! }) });
  };
  const quick = async () => {
    setTried(true);
    if (broken(0)) return;
    const lines = [
      `${draft.title.trim()} × ${n(draft.quantity)}`, ...draft.extras.map((e) => `${e.title} × ${n(e.quantity)}`), `${draft.car.make} ${draft.car.model} ${n(draft.car.year)}`,
      `${f.destination(area)} · ${n(draft.radius)} ${t('كم', 'km')} · ${f.choice(draft.fulfillment)}`, draft.urgent && t('عاجل', 'Urgent'), t('رقم الشاسيه مش هيتبعت', 'VIN will not be shared'),
    ].filter(Boolean);
    if (await confirm({ title: t('انشر الطلب؟', 'Publish request?'), message: <span className="whitespace-pre-line">{lines.join('\n')}</span>, confirm: t('انشر الطلب', 'Publish request'), icon: 'send' })) { change({ shareVin: false }); await submit(true, false); }
  };
  const extras = draft.extras.length > 0 && (
    <div className="space-y-2">
      <p className="text-[13.5px] text-muted">{t('كل قطعة هيوصلها عروض منفصلة. الصور والميزانية للقطعة الأولى بس.', 'Each part receives separate offers. Photos and budget apply to the first part only.')}</p>
      <ul className="divide-y divide-line rounded-control border border-line">
        {draft.extras.map((e, i) => (
          <li key={i} className="flex min-h-14 items-center gap-3 px-3.5 py-1.5">
            <Icon name="box" size={18} className="text-muted" />
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{e.title} × {n(e.quantity)}</span><span className="text-[13px] text-muted">{f.choice(e.part_group)}</span></span>
            {step < 3 && <IconButton name="close" size={16} label={t(`شيل ${e.title}`, `Remove ${e.title}`)} disabled={Boolean(busy)} onClick={() => change({ extras: draft.extras.filter((_, x) => x !== i) })} />}
          </li>
        ))}
      </ul>
    </div>
  );

  if (areas.isPending) return <Loading />;
  if (areas.isError) return <Failure error={areas.error} retry={() => void areas.refetch()} />;
  const titles = [t('قطعة الغيار', 'Spare part'), t('بيانات العربية والقطعة', 'Specifications'), t('نطاق البحث', 'Search preferences'), t('مراجعة الطلب', 'Check your request')];
  const hints = [
    t('اكتب اسم القطعة اللي بتدور عليها.', 'Tell us which part you are looking for.'), t('بيانات العربية بتوصّل طلبك للمحل الصح.', 'Your car details route the request to the right stores.'),
    t('حدد فين وإزاي عايز تستلم.', 'Choose where to search and how to receive it.'), t('راجع التفاصيل قبل ما تنشر.', 'Check the details before you publish.'),
  ];
  const staged = slots.filter(Boolean);
  const year = yearNumber(draft.car.year);
  const fast = step === 0 && fresh && !editing && prefs.vehicle && area && draft.car.make.trim().length >= 2 && draft.car.model.trim() && year !== null;
  const days = (hours: number) => (hours === 168 ? t('أسبوع', '1 week') : n(hours === 24 ? t('1 يوم', '1 day') : t(`${hours / 24} يوم`, `${hours / 24} days`)));

  const steps = [
    // 1. The part
    () => (
      <>
        <Field label={t('اسم قطعة الغيار', 'Spare part name')} error={show(0, 'title')}><Input icon="search" maxLength={120} disabled={Boolean(busy)} value={draft.title} onChange={(e) => change({ title: e.target.value })} /></Field>
        {!editing && (
          <>
            {fast && (
              <div className="flex flex-wrap items-center gap-4 rounded-card border border-primary/25 bg-accent-soft p-4">
                <div className="min-w-0 flex-1 basis-60">
                  <h3 className="text-[16px]">{t('طلب سريع', 'Quick request')}</h3>
                  <p className="text-[14.5px]">{n(`${draft.car.make} ${draft.car.model} ${draft.car.year}`)} · {f.destination(area)}</p>
                  <p className="text-[13.5px] text-muted">{f.choice(draft.fulfillment)} · {n(draft.radius)} {t('كم', 'km')} · {t('بدون رقم الشاسيه', 'VIN excluded')}</p>
                </div>
                <Button icon="send" busy={busy === 'publish'} disabled={Boolean(busy) || preparing} onClick={() => void quick()}>{t('راجع وانشر بسرعة', 'Quick review & publish')}</Button>
              </div>
            )}
            <Pieces title={t('قطع شائعة', 'Common parts')}>
              {commonParts.map((name) => partCatalog.find((p) => p.id === name)!).map((p) => (
                <Chip key={p.id} icon={p.icon} disabled={Boolean(busy)} selected={draft.title === p.ar || draft.title === p.en} onClick={() => change({ title: t(p.ar, p.en), group: p.group })}>{t(p.ar, p.en)}</Chip>
              ))}
            </Pieces>
            {cars.length > 0 && <Pieces title={t('لعربية أنهي؟', 'For which car?')}>{carChips}</Pieces>}
            {extras}
            {draft.extras.length < 4 && <Button variant="ghost" size="sm" icon="add" disabled={Boolean(busy)} onClick={() => setAdding(true)}>{t('ضيف قطعة لنفس العربية', 'Add another part for this car')}</Button>}
            <PartAssistance photo={slots.find((slot) => slot?.file)?.file} disabled={Boolean(busy)} onApply={assist} />
          </>
        )}
        <div>
          <h3 className="text-[16px]">{t('صور القطعة', 'Part photos')} <span className="text-[14px] font-normal text-muted">({t('اختياري', 'optional')})</span></h3>
          <p className="mb-3 text-[13.5px] text-muted">{n(t('لحد 3 صور. الصورة بتساعد المحل يعرف القطعة بسرعة.', 'Up to 3 photos. A photo helps stores identify the part.'))}</p>
          <PhotoSlots slots={slots} busy={Boolean(busy)} onWorking={setPreparing} onAdd={addPhoto} onRemove={removePhoto} onError={setError} camera={params.get('camera') === '1' && !editing} alt={t('صورة القطعة', 'Part photo')} />
        </div>
      </>
    ),
    // 2. Car and specifications
    () => (
      <>
        <Pieces title={t('العربية', 'Car')}>{carChips}<ButtonLink href="/settings/cars" variant="ghost" size="sm" icon="add">{cars.length ? t('عربياتي', 'My cars') : t('احفظ عربيتك', 'Save your car')}</ButtonLink></Pieces>
        <VehiclePicker ask="trim" askTrim={false} value={draft.car} link={link} disabled={Boolean(busy)} problems={tried ? carProblems : {}}
          onChange={(car, nextLink, picked) => { setLink(nextLink); if (picked) change({ car, ...((car.make !== draft.car.make || car.model !== draft.car.model || car.year !== draft.car.year) && { vin: '', shareVin: false }) }); }} />
        <Field label={t('رقم الشاسيه', 'Chassis number / VIN')} optional error={show(1, 'vin')}><Input icon="document" dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} disabled={Boolean(busy)} value={draft.vin} onChange={(e) => change({ vin: e.target.value, shareVin: false })} /></Field>
        <Toggle label={t('شارك رقم الشاسيه مع المحلات', 'Share VIN with matched shops')} hint={t('المشاركة للطلب ده بس. من غير موافقتك الرقم مش هيتبعت.', 'Only for this request. Off by default.')} checked={draft.shareVin && vinOk} disabled={Boolean(busy) || !vinOk} onChange={(shareVin) => change({ shareVin })} />
        <h3 className="border-t border-line pt-5 text-[17px]">{t('القطعة', 'Part')}</h3>
        <div className="grid gap-4 sm:grid-cols-[3fr_2fr]">
          <Field label={t('رقم القطعة', 'Part number')} optional><Input dir="ltr" maxLength={80} disabled={Boolean(busy)} value={draft.part_number} onChange={(e) => change({ part_number: e.target.value })} /></Field>
          <Field label={t('الكمية', 'Quantity')} error={show(1, 'quantity')}><Input inputMode="numeric" maxLength={2} disabled={Boolean(busy)} value={draft.quantity} onChange={(e) => change({ quantity: e.target.value })} /></Field>
        </div>
        <Pick label={t('نوع القطعة', 'Part type')} value={draft.group} options={partGroups} disabled={Boolean(busy)} onChange={(group) => change({ group })} />
        <Pick label={t('الحالة', 'Condition')} value={draft.condition} options={['any', 'new', 'used', 'refurbished']} disabled={Boolean(busy)} onChange={(condition) => change({ condition })} />
        <Pick label={t('الأصلي أو البديل', 'Original or compatible')} value={draft.originality} options={['any', 'original', 'compatible']} disabled={Boolean(busy)} onChange={(originality) => change({ originality })} />
        <Field label={t('تفاصيل تانية لو حابب', 'Extra details')} optional hint={n(`${draft.notes.length} / 1000`)}><Textarea rows={3} maxLength={1000} disabled={Boolean(busy)} value={draft.notes} onChange={(e) => change({ notes: e.target.value })} /></Field>
      </>
    ),
    // 3. Where and how
    () => {
      const districts = delivery && cities.size ? areas.data.filter((a) => txt(a, 'city_id') === city) : areas.data;
      return (
        <>
          <Pick label={t('طريقة الاستلام', 'Pickup or delivery')} value={draft.fulfillment} options={['pickup', 'delivery', ...(draft.fulfillment === 'either' ? ['either'] : [])]} disabled={Boolean(busy)} onChange={(fulfillment) => change({ fulfillment })} />
          <div className="grid gap-4 sm:grid-cols-2">
            {delivery && cities.size > 0 && (
              <Field label={t('مدينة التوصيل', 'Delivery city')} error={show(2, 'city')}>
                <Select value={cities.has(city) ? city : ''} disabled={Boolean(busy) || editing} onChange={(e) => change({ city: e.target.value, ...(txt(area, 'city_id') !== e.target.value && { area: null }) })}>
                  <option value="" disabled>{t('اختار مدينة', 'Choose a city')}</option>
                  {[...cities].map(([cityId, row]) => <option key={cityId} value={cityId}>{f.city(row)}</option>)}
                </Select>
              </Field>
            )}
            <Field label={delivery ? t('منطقة التوصيل', 'Delivery area') : t('المنطقة', 'Search area')} error={show(2, 'area')}>
              <Select value={districts.some((a) => id(a) === draft.area) ? draft.area! : ''} disabled={Boolean(busy) || editing || (delivery && cities.size > 0 && !city)} onChange={(e) => change({ area: e.target.value, city: txt(areas.data.find((a) => id(a) === e.target.value), 'city_id') || null })}>
                <option value="" disabled>{t('اختار منطقة', 'Choose an area')}</option>
                {districts.map((a) => <option key={id(a)} value={id(a)}>{f.area(a)}</option>)}
              </Select>
            </Field>
          </div>
          {delivery && draft.area && <DeliveryEstimate area={draft.area} radius={draft.radius} group={draft.group} />}
          <div>
            <label htmlFor="radius" className="mb-2 flex items-center justify-between text-[13.5px] font-semibold">{t('نطاق البحث', 'Search radius')}<Pill tone="brand" icon="radar">{n(t(`${draft.radius} كم`, `${draft.radius} km`))}</Pill></label>
            <input id="radius" type="range" min={1} max={50} value={draft.radius} disabled={Boolean(busy) || editing} aria-valuetext={t(`${draft.radius} كم`, `${draft.radius} km`)} onChange={(e) => change({ radius: Number(e.target.value) })} className="h-11 w-full accent-primary disabled:opacity-50" />
          </div>
          <Field label={t('الميزانية بالجنيه', 'Budget in pounds')} optional error={show(2, 'budget')}><Input icon="payments" inputMode="decimal" maxLength={12} disabled={Boolean(busy)} value={draft.budget} onChange={(e) => change({ budget: e.target.value })} /></Field>
          {editing ? <Facts rows={[[t('مدة البحث', 'Search duration'), days(draft.hours)]]} /> : (
            <div className="space-y-2"><p className="text-[13.5px] font-semibold">{t('مدة البحث', 'Search duration')}</p><Choices label={t('مدة البحث', 'Search duration')} value={draft.hours} disabled={Boolean(busy)} onChange={(hours) => change({ hours })} options={[24, 48, 72, 168].map((h) => [h, days(h)] as const)} /></div>
          )}
          <Toggle icon="priority" label={t('طلب عاجل', 'Urgent request')} hint={t('المحلات هتشوف إنك محتاج القطعة بسرعة.', 'Stores will see that you need it soon.')} checked={draft.urgent} disabled={Boolean(busy)} onChange={(urgent) => change({ urgent })} />
        </>
      );
    },
    // 4. Review
    () => (
      <>
        {extras}
        <div className="flex items-center gap-3">
          <IconTile name={groupIcon(draft.group)} size={48} />
          <div className="min-w-0"><h3 className="text-[20px]">{draft.title}</h3><p className="text-muted">{n([draft.car.make, draft.car.model, draft.car.year, draft.car.trim].filter(Boolean).join(' '))}</p></div>
        </div>
        <Facts rows={[
          area && [t('المنطقة', 'Area'), `${f.destination(area)} · ${n(draft.radius)} ${t('كم', 'km')}`],
          draft.shareVin && vinOk && [t('رقم الشاسيه', 'VIN'), <span key="vin" className="ltr-text">{normalizeVin(draft.vin)}</span>],
          draft.part_number.trim() && [t('رقم القطعة', 'Part number'), <span key="part" className="ltr-text">{draft.part_number}</span>],
          [t('الكمية', 'Quantity'), n(draft.quantity)],
          [t('الحالة والنوع', 'Condition'), [draft.condition, draft.originality].filter((v) => v !== 'any').map(f.choice).join(' · ') || t('أي حالة أو نوع', 'Any condition or type')],
          [t('استلام الطلب', 'Pickup or delivery'), f.choice(draft.fulfillment)],
          [t('مدة البحث', 'Search duration'), [days(draft.hours), draft.urgent && t('عاجل', 'Urgent')].filter(Boolean).join(' · ')],
          budget !== null && [t('الميزانية', 'Budget'), <strong key="budget" className="text-primary">{f.money(budget)}</strong>],
        ]} />
        {draft.notes.trim() && <p className="whitespace-pre-line rounded-control bg-sunken p-3.5 text-[14.5px]">{draft.notes}</p>}
        {staged.length > 0 && <div className="flex gap-3">{staged.map((slot, i) => (slot!.file ? <BlobImage key={i} file={slot!.file} className="size-24 rounded-control object-cover" /> : <Photo key={i} path={slot!.path} className="size-24 rounded-control" />))}</div>}
        {!editing && <Notice tone="brand">{t('لما تبعت الطلب، المحلات القريبة تقدر تبعتلك عروض.', 'Send your request so nearby stores can send you offers.')}</Notice>}
      </>
    ),
  ];

  const progress = n(t(`الخطوة ${step + 1} من 4`, `Step ${step + 1} of 4`));
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]" ref={top} style={{ scrollMarginTop: 84 }}>
      <Card className="p-5 sm:p-7">
        <div className="mb-6 flex items-start gap-3.5">
          <IconTile name={stepIcons[step]!} size={46} />
          <div className="min-w-0 flex-1"><p className="text-[13px] font-semibold text-primary">{progress}</p><h2 tabIndex={-1} className="text-[21px] outline-none">{titles[step]}</h2><p className="text-[14.5px] text-muted">{hints[step]}</p></div>
        </div>
        <div aria-hidden className="mb-6 flex gap-1.5 lg:hidden">{titles.map((_, i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-accent-fill' : 'bg-line-strong')} />)}</div>
        <form noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); next(); }}>
          <div key={step} className="enter space-y-5">{steps[step]!()}</div>
          {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
          <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-5">
            {step > 0 && <Button variant="outline" size="lg" disabled={Boolean(busy)} onClick={() => go(step - 1)}>{t('رجوع', 'Back')}</Button>}
            <Button type="submit" size="lg" className="flex-1 sm:flex-none sm:px-10" busy={busy === 'publish'} disabled={Boolean(busy) || preparing} {...(step < 3 ? { end: 'arrowForward' as const } : { icon: 'send' as const })}>{step < 3 ? t('كمّل', 'Next') : editing ? t('احفظ التعديلات', 'Save changes') : t('انشر الطلب', 'Publish request')}</Button>
            <span className="hidden flex-1 sm:block" />
            {!editing && <Button variant="ghost" icon="bookmark" busy={busy === 'save'} disabled={Boolean(busy) || preparing} onClick={() => { setTried(true); if (!broken(step)) void submit(false); }}>{t('احفظ كمسودة', 'Save as draft')}</Button>}
            <Button variant="ghost" disabled={Boolean(busy)} onClick={() => void discard()}>{t('إلغاء', 'Cancel')}</Button>
          </div>
        </form>
      </Card>
      <aside className="space-y-4 lg:sticky lg:top-20">
        <Card className="hidden lg:block">
          <ol className="space-y-1" aria-label={t('خطوات الطلب', 'Request steps')}>
            {titles.map((title, i) => (
              <li key={title}>
                <button type="button" aria-current={i === step ? 'step' : undefined} disabled={i > step || Boolean(busy)} onClick={() => i !== step && go(i)} className={cn('flex min-h-12 w-full items-center gap-3 rounded-control px-2.5 text-start text-[14.5px] font-medium', i === step ? 'bg-accent-soft text-primary' : i < step ? 'hover:bg-sunken' : 'text-muted')}>
                  <span className={cn('grid size-8 flex-none place-items-center rounded-full text-[13px] font-bold', i < step ? 'bg-success text-white' : i === step ? 'bg-accent-fill text-white' : 'bg-raised')}>{i < step ? <Icon name="check" size={15} /> : n(i + 1)}</span>
                  {title}
                </button>
              </li>
            ))}
          </ol>
        </Card>
        <Quality className={step === 3 ? undefined : 'hidden lg:block'} onFix={go} draft={draft} photos={staged.length} budget={budget !== null} />
      </aside>
      {adding && <ExtraDialog onClose={() => setAdding(false)} onAdd={(extra) => { setAdding(false); change({ extras: [...draft.extras, extra] }); }} />}
    </div>
  );
}

const Pieces = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div><h3 className="mb-2.5 text-[15px]">{title}</h3><div className="flex flex-wrap gap-2">{children}</div></div>
);
function Pick({ label, value, options, onChange, disabled }: { label: string; value: string; options: string[]; onChange: (value: string) => void; disabled?: boolean }) {
  const f = useFormat();
  return <div className="space-y-2"><p className="text-[13.5px] font-semibold">{label}</p><Choices label={label} value={value} disabled={disabled} onChange={onChange} options={options.map((o) => [o, f.choice(o)] as const)} /></div>;
}

function DeliveryEstimate(props: { area: string; radius: number; group: string }) {
  const f = useFormat();
  const { t } = f;
  const { area, radius, group } = useDebounced(useMemo(() => props, [props.area, props.radius, props.group]), 240); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, isPending } = useQuery({ queryKey: ['delivery-estimate', area, radius, group], queryFn: () => market.deliveryEstimate(area, radius, group), retry: false });
  const [low, high] = [num(data, 'min_minor'), num(data, 'max_minor')];
  const fee = low === high ? f.money(low) : `${f.money(low)} – ${f.money(high)}`;
  const none = data !== undefined && !flag(data, 'available');
  return (
    <Notice tone={none ? 'warning' : 'info'} icon="delivery">
      {isPending ? t('بنراجع رسوم التوصيل…', 'Checking delivery fees…')
        : none ? t('مفيش محلات بتوصل للمنطقة دي في نطاق البحث الحالي.', 'No stores deliver to this area within the current search radius.')
          : low !== null ? t(`التوصيل حوالي ${fee}. هتشوف السعر بالظبط في كل عرض.`, `Delivery is about ${fee}. Each offer shows its exact fee.`)
            : t('رسوم التوصيل بتبان في كل عرض.', 'Each offer shows its delivery fee.')}
    </Notice>
  );
}

function ExtraDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (extra: Extra) => void }) {
  const f = useFormat();
  const { t, n } = f;
  const [title, setTitle] = useState('');
  const [group, setGroup] = useState('other');
  const [amount, setAmount] = useState('1');
  const [tried, setTried] = useState(false);
  const quantity = integer(amount) ?? 0;
  const badTitle = title.trim().length < 2;
  const badAmount = quantity < 1 || quantity > 50;
  return (
    <Dialog open onClose={onClose} title={t('قطعة إضافية', 'Another part')} icon="add" footer={<><Button variant="ghost" onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" form="extra-part">{t('ضيف', 'Add')}</Button></>}>
      <form id="extra-part" noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); setTried(true); if (!badTitle && !badAmount) onAdd({ title: title.trim(), quantity, part_group: group }); }}>
        <Field label={t('اسم القطعة', 'Part name')} error={tried && badTitle && t('اكتب حرفين على الأقل', 'Enter at least two letters')}><Input autoFocus maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={t('نوع القطعة', 'Part type')}><Select value={group} onChange={(e) => setGroup(e.target.value)}>{partGroups.map((g) => <option key={g} value={g}>{f.choice(g)}</option>)}</Select></Field>
        <Field label={t('الكمية', 'Quantity')} error={tried && badAmount && n(t('من 1 لـ 50', '1–50'))}><Input inputMode="numeric" maxLength={2} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      </form>
    </Dialog>
  );
}

/** How complete the request is, judged only from what was entered. A checklist, not a prediction of offers. */
export function requestQuality(d: { title: string; photos: number; part_number: string; notes: string; budget: boolean; preference: boolean }) {
  const tips = ([
    [d.photos === 0, 20, 0, 'ضيف صورة للقطعة عشان المحل يعرفها بسرعة.', 'Add a photo so stores can recognise the part quickly.'],
    [!d.part_number.trim(), 15, 1, 'لو معاك رقم القطعة اكتبه، ده بيمنع اللخبطة.', 'Add the part number if you have it, so there is no mix-up.'],
    [d.title.trim().split(/\s+/).length < 2, 10, 0, 'وضّح الاسم أكتر، مثلاً: أمامي أو خلفي، يمين أو شمال.', 'Make the name more specific, for example front or rear, left or right.'],
    [d.notes.trim().length < 15, 10, 1, 'اكتب ملاحظة قصيرة عن المشكلة أو المواصفات.', 'Add a short note about the problem or the specification.'],
    [!d.budget, 10, 2, 'حط ميزانية تقريبية عشان العروض تبقى مناسبة ليك.', 'Set a rough budget so offers fit what you want to pay.'],
    [!d.preference, 5, 1, 'اختار الحالة أو النوع اللي تفضّله (جديد، أصلي...).', 'Choose a preferred condition or type (new, original, and so on).'],
  ] as const).filter(([missing]) => missing);
  return { score: 100 - tips.reduce((sum, [, points]) => sum + points, 0), tips };
}
function Quality({ draft, photos, budget, onFix, className }: { draft: Draft; photos: number; budget: boolean; onFix: (step: number) => void; className?: string | undefined }) {
  const { t, n } = useFormat();
  const { score, tips } = requestQuality({ title: draft.title, photos, part_number: draft.part_number, notes: draft.notes, budget, preference: draft.condition !== 'any' || draft.originality !== 'any' });
  const [tone, bar, label] = score >= 80 ? (['success', 'bg-success', t('طلب واضح جداً', 'Very clear request')] as const) : score >= 55 ? (['info', 'bg-info', t('طلب كويس', 'Good request')] as const) : (['warning', 'bg-warning', t('طلب محتاج تفاصيل', 'Needs more detail')] as const);
  return (
    <Card as="section" className={className}>
      <div className="flex items-center gap-3">
        <IconTile name="factCheck" tone={tone} size={40} />
        <div className="min-w-0 flex-1"><h3 className="text-[16px]">{t('وضوح الطلب', 'Request clarity')}</h3><p className="text-[13.5px] text-muted">{label}</p></div>
        <p className="text-[13px] text-muted"><strong className="text-[24px] text-text">{n(score)}</strong> / {n(100)}</p>
      </div>
      <div role="progressbar" aria-label={t('وضوح الطلب', 'Request clarity')} aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2 overflow-hidden rounded-full bg-raised"><span className={cn('block h-full rounded-full transition-[width] duration-300', bar)} style={{ width: `${score}%` }} /></div>
      {tips.length > 0 && (
        <>
          <p className="mb-1 mt-4 text-[13.5px] text-muted">{t('تقدر تنشر دلوقتي، أو تحسّن الطلب:', 'You can publish now, or improve it:')}</p>
          <ul>{tips.slice(0, 3).map(([, points, step, ar, en]) => (
            <li key={en}><button type="button" onClick={() => onFix(step)} className="flex min-h-11 w-full items-center gap-2.5 rounded-control px-1 py-1.5 text-start text-[14px] hover:bg-sunken"><Icon name="addCircle" size={18} className="text-primary" /><span className="flex-1">{t(ar, en)}</span><span className="font-semibold text-success">+{n(points)}</span></button></li>
          ))}</ul>
        </>
      )}
    </Card>
  );
}
