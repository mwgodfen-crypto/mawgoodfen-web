'use client';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useFormat } from '@/app/providers';
import { cn } from '@/lib/cn';
import { asciiDigits, egyptNow } from '@/lib/format';
import { matchesSearch, normalizePart } from '@/lib/parts';
import {
  type VehicleLink, type VehicleModel, type VehicleOption, matchVehicle, vehicleBrands, vehicleLogo, vehicleModel, vehicleModels, vehicleTypes,
} from '@/lib/vehicles';
import { Dialog } from './dialogs';
import { Icon } from './icon';
import { Button, Caret, Empty, Failure, Field, Input, Loading, Notice, Spinner, Textarea } from './ui';

export type Vehicle = { make: string; model: string; year: string; trim: string; details: string };
export const noVehicle: Vehicle = { make: '', model: '', year: '', trim: '', details: '' };
/** How much of the car a form asks for. */
type Ask = 'make' | 'model' | 'year' | 'trim';
const order: Ask[] = ['make', 'model', 'year', 'trim'];

const kept = { staleTime: Infinity, retry: 1 };
const useTypes = () => useQuery({ queryKey: ['vehicle', 'types'], queryFn: vehicleTypes, ...kept });
const useModelInfo = (model: string | undefined) => useQuery({ queryKey: ['vehicle', 'model', model], queryFn: () => vehicleModel(model!), enabled: Boolean(model), ...kept });

export const yearNumber = (raw: string) => {
  const text = asciiDigits(raw.trim());
  return /^[0-9]{4}$/.test(text) ? Number(text) : null;
};
/** Problems to show beside the picker, or an empty object when the car is complete. */
export function useVehicleProblems(value: Vehicle, link: VehicleLink | null, { ask, optional }: { ask: Ask; optional?: boolean }) {
  const { t, n } = useFormat();
  const types = useTypes();
  const info = useModelInfo(link?.model).data;
  const typed = !types.data?.length || link?.custom || types.isError;
  const wants = (step: Ask) => order.indexOf(step) <= order.indexOf(ask);
  const problems: { make?: string; model?: string; year?: string } = {};
  const missing = (text: string) => (typed ? text : t('اختار من القايمة.', 'Choose from the list.'));
  if (!optional && !value.make.trim()) problems.make = missing(t('اكتب الماركة.', 'Enter the make.'));
  if (!optional && wants('model') && !value.model.trim()) problems.model = missing(t('اكتب الموديل.', 'Enter the model.'));
  if (wants('year') && !(optional && !value.year.trim())) {
    const year = yearNumber(value.year);
    const min = (!typed && info?.yearMin) || 1950;
    const max = (!typed && info?.yearMax) || egyptNow().getFullYear() + 1;
    if (!typed && info?.years?.length) {
      if (year === null) problems.year = t('اختار من القايمة.', 'Choose from the list.');
    } else if (year === null || year < min || year > max) problems.year = n(t(`اكتب سنة من ${min} لـ ${max}.`, `Enter a year from ${min} to ${max}.`));
  }
  return problems;
}

type Sheet = {
  title: string; rows: VehicleOption[] | undefined; error?: unknown; retry?: () => void; selected?: string | undefined; search?: boolean; grid?: boolean; marks?: boolean;
  unlisted?: string; clear?: string | undefined; pick: (option: VehicleOption | null) => void;
};

/** Chooses a car one step at a time: type, make, model, year, then trim. Changing a step clears the ones after it. */
export function VehiclePicker({ value, link, onChange, ask, optional, reviewed = true, askTrim = true, disabled, problems = {} }: {
  value: Vehicle; link: VehicleLink | null; onChange: (value: Vehicle, link: VehicleLink, picked: boolean) => void; ask: Ask;
  optional?: boolean; reviewed?: boolean; askTrim?: boolean; disabled?: boolean; problems?: { make?: string; model?: string; year?: string };
}) {
  const f = useFormat();
  const { t } = f;
  const wants = (step: Ask) => order.indexOf(step) <= order.indexOf(ask);
  const types = useTypes();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<'type' | 'make' | 'model' | 'year' | 'trim' | null>(null);
  const first = types.data?.[0]?.id;
  const current: VehicleLink = link ?? { type: first };
  const scope = ask === 'make' ? null : (current.type ?? null);
  const brands = useQuery({ queryKey: ['vehicle', 'brands', scope], queryFn: () => vehicleBrands(scope), enabled: Boolean(first) && (Boolean(current.brand) || open === 'make'), ...kept });
  const models = useQuery({
    queryKey: ['vehicle', 'models', current.type, current.brand], queryFn: () => vehicleModels(current.type!, current.brand!),
    enabled: Boolean(current.type && current.brand) && (Boolean(current.model) || open === 'model'), ...kept,
  });
  const info = useModelInfo(wants('year') ? current.model : undefined);

  // A car typed before the catalogue existed is linked to its entry, or kept as typed.
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });
  const waiting = types.isPending || Boolean(first && !link && value.make.trim() && !failed);
  useEffect(() => {
    if (!first || link || !value.make.trim() || failed) return;
    let live = true;
    matchVehicle(value.make.trim(), value.model.trim()).then(
      (found) => live && latest.current(value, found && (found.model || !value.model.trim()) ? { ...found, type: found.type ?? first } : { type: first, custom: true }, false),
      () => live && setFailed(true),
    );
    return () => { live = false; };
  }, [first, link, value, failed]);

  const name = (option: VehicleOption) => t(option.ar, option.en);
  const chosen = (rows: VehicleOption[] | undefined, id: string | undefined, text: string) => {
    const row = rows?.find((option) => option.id === id);
    return id && row ? name(row) : text.trim();
  };
  const pick = (next: Partial<Vehicle>, nextLink: VehicleLink) => onChange({ ...value, trim: '', ...next }, nextLink, true);
  const unlisted = () => onChange(value, { type: current.type, custom: true }, true);
  const typedField = (key: 'make' | 'model' | 'year' | 'trim', label: string, extra?: React.ComponentProps<'input'>) => (
    <Field label={label} optional={optional || key === 'trim'} error={key === 'trim' ? undefined : problems[key]}>
      <Input value={value[key]} disabled={disabled} maxLength={60} onChange={(e) => onChange({ ...value, [key]: e.target.value }, current, true)} {...extra} />
    </Field>
  );
  const manual = (
    <div className={cn('grid gap-4', ask !== 'make' && 'sm:grid-cols-2')}>
      {typedField('make', t('الماركة', 'Make'))}
      {wants('model') && typedField('model', t('الموديل', 'Model'))}
      {wants('year') && typedField('year', t('سنة الصنع', 'Model year'), { inputMode: 'numeric', maxLength: 4 })}
    </div>
  );

  if (failed || types.isError)
    return (
      <div className="space-y-2">
        {manual}
        <Button variant="ghost" size="sm" icon="refresh" disabled={disabled} onClick={() => { setFailed(false); void types.refetch(); }}>{t('حمّل قايمة العربيات', 'Load the vehicle list')}</Button>
      </div>
    );
  if (types.data?.length === 0) return <div className="space-y-4">{manual}{wants('trim') && typedField('trim', t('الفئة', 'Trim'))}</div>;

  const typeField = (
    <Choice label={t('نوع المركبة', 'Vehicle type')} value={chosen(types.data, current.type, '')} icon="car" waiting={waiting} disabled={disabled || waiting} onOpen={() => setOpen('type')} />
  );
  const sheets: Record<NonNullable<typeof open>, () => Sheet> = {
    type: () => ({
      title: t('نوع المركبة', 'Vehicle type'), rows: types.data, selected: current.type,
      pick: (o) => (current.custom ? onChange(value, { type: o!.id, custom: true }, true) : pick({ make: '', model: '', year: '' }, { type: o!.id })),
    }),
    make: () => ({
      title: t('اختار الماركة', 'Choose the make'), rows: brands.data, error: brands.error, retry: () => void brands.refetch(), selected: current.brand, search: true, marks: true,
      unlisted: t('الماركة مش في القايمة', 'My make isn’t listed'), clear: optional && value.make.trim() ? t('أي ماركة', 'Any make') : undefined,
      pick: (o) => pick({ make: o?.en ?? '', model: '', year: '' }, { type: current.type, brand: o?.id }),
    }),
    model: () => ({
      title: t(`اختار موديل ${chosen(brands.data, current.brand, value.make)}`, `Choose the ${chosen(brands.data, current.brand, value.make)} model`),
      rows: models.data, error: models.error, retry: () => void models.refetch(), selected: current.model, search: true,
      unlisted: t('الموديل مش في القايمة', 'My model isn’t listed'), clear: optional && value.model.trim() ? t('أي موديل', 'Any model') : undefined,
      pick: (o) => pick({ model: o?.en ?? '', year: '' }, { type: current.type, brand: current.brand, model: o?.id }),
    }),
    year: () => ({
      title: t('اختار سنة الصنع', 'Choose the model year'), grid: true, selected: value.year, unlisted: t('السنة مش في القايمة', 'My year isn’t listed'),
      rows: info.data?.years?.map((year) => ({ id: String(year), en: String(year), ar: f.n(year), aliases: [], common: false, logo: null, from: null, to: null })),
      pick: (o) => pick({ year: o!.id }, { type: current.type, brand: current.brand, model: current.model }),
    }),
    trim: () => ({
      title: t('اختار الفئة', 'Choose the trim'), rows: trims, selected: current.trim, clear: t('مش متأكد', 'Not sure'),
      pick: (o) => pick({ trim: o?.en ?? '' }, { type: current.type, brand: current.brand, model: current.model, trim: o?.id }),
    }),
  };
  const year = yearNumber(value.year);
  const trims = (info.data?.trims ?? []).filter((trim) => year !== null && (trim.from === null || year >= trim.from) && (trim.to === null || year <= trim.to));

  let body: React.ReactNode;
  if (current.custom) {
    const back = <Button variant="ghost" size="sm" icon="search" disabled={disabled} onClick={() => pick({ make: '', model: '', year: '' }, { type: current.type ?? first })}>{t('اختار من القايمة', 'Choose from the list')}</Button>;
    body = ask === 'make' ? <div className="space-y-1">{manual}{back}</div> : (
      <div className="space-y-4">
        <Notice tone="neutral" title={t('عربية مش في القايمة', 'Vehicle not in the list')} action={back}>
          {reviewed
            ? t('اكتب بياناتها واستخدمها على طول. هنراجعها، ولو صح هنضيفها للقايمة.', 'Type its details and use it right away. We review it and add it to the list if it is correct.')
            : t('اكتب الماركة والموديل زي ما هما على القطعة أو الرخصة.', 'Type the make and model as they appear on the part or the licence.')}
        </Notice>
        {reviewed && typeField}
        {manual}
        {wants('trim') && typedField('trim', t('الفئة', 'Trim'))}
        {reviewed && wants('trim') && (
          <Field label={t('تفاصيل إضافية', 'Additional details')} optional>
            <Textarea rows={2} maxLength={500} value={value.details} disabled={disabled} onChange={(e) => onChange({ ...value, details: e.target.value }, current, true)} />
          </Field>
        )}
      </div>
    );
  } else {
    const brand = brands.data?.find((option) => option.id === current.brand);
    const makeField = (
      <Choice label={t('الماركة', 'Make')} optional={optional} value={chosen(brands.data, current.brand, value.make)} icon="search" mark={brand} waiting={waiting} error={problems.make} disabled={disabled || waiting} onOpen={() => setOpen('make')} />
    );
    body = ask === 'make' ? makeField : (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {typeField}
          {makeField}
          <Choice label={t('الموديل', 'Model')} optional={optional} value={chosen(models.data, current.model, value.model)} waiting={waiting} error={problems.model} disabled={disabled || waiting || !current.brand} onOpen={() => setOpen('model')} />
          {wants('year') && (info.data !== undefined && !info.data?.years?.length
            ? <Field label={t('سنة الصنع', 'Model year')} optional={optional} hint={t('زي ما في الرخصة', 'As on the licence')} error={problems.year}>
                <Input inputMode="numeric" maxLength={4} value={value.year} disabled={disabled} onChange={(e) => onChange({ ...value, year: e.target.value }, current, true)} />
              </Field>
            : <Choice label={t('سنة الصنع', 'Model year')} optional={optional} value={f.n(value.year)} waiting={info.isLoading} disabled={disabled || !current.model || info.isLoading}
                error={info.isError ? t('السنين ماتحملتش. دوس وجرّب تاني.', 'Tap to load the years again.') : problems.year} onOpen={() => (info.isError ? void info.refetch() : setOpen('year'))} />)}
          {wants('trim') && current.model && year !== null && info.data !== undefined && (trims.length
            ? <Choice label={t('الفئة', 'Trim')} optional value={chosen(trims, current.trim, value.trim)} disabled={disabled} onOpen={() => setOpen('trim')} />
            : askTrim && typedField('trim', t('الفئة', 'Trim')))}
        </div>
        <Button variant="ghost" size="sm" icon="editNote" disabled={disabled || waiting} onClick={unlisted}>{t('عربيتي مش في القايمة', 'My vehicle isn’t listed')}</Button>
      </div>
    );
  }
  return (
    <>
      {body}
      {open && <Options key={open} sheet={sheets[open]()} onClose={() => setOpen(null)} onUnlisted={unlisted} />}
    </>
  );
}

function Choice({ label, value, icon, mark, optional, waiting, error, disabled, onOpen }: {
  label: string; value: string; icon?: 'car' | 'search'; mark?: VehicleOption | undefined; optional?: boolean; waiting?: boolean; error?: string; disabled?: boolean; onOpen: () => void;
}) {
  const { t } = useFormat();
  return (
    <Field label={label} optional={optional} error={error}>
      <PickButton disabled={disabled} onOpen={onOpen}>
        {mark ? <Mark brand={mark} size={26} /> : icon && <Icon name={icon} size={18} className="text-muted" />}
        <span className={cn('min-w-0 flex-1 truncate text-start', !value && 'text-muted')}>{value || t('اختار', 'Choose')}</span>
        {waiting ? <Spinner className="me-1.5" /> : <Caret />}
      </PickButton>
    </Field>
  );
}
/** Looks like the other fields and is named by the label of the field around it. */
function PickButton({ children, disabled, onOpen }: { children: React.ReactNode; disabled?: boolean; onOpen: () => void }) {
  return <Field.Slot>{(field) => (
    <button type="button" {...field} disabled={disabled} aria-haspopup="dialog" onClick={onOpen}
      className={cn('flex h-[50px] w-full lg:h-11 items-center gap-2.5 rounded-control border bg-surface pe-2 ps-4 text-[15px] font-medium transition-colors hover:border-control-line focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20 disabled:bg-sunken disabled:opacity-60', field['aria-invalid'] ? 'border-error' : 'border-control-line/50')}>
      {children}
    </button>
  )}</Field.Slot>;
}

export function Mark({ brand, size = 36 }: { brand: Pick<VehicleOption, 'en' | 'logo'>; size?: number }) {
  const [broken, setBroken] = useState(false);
  return brand.logo && !broken
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={vehicleLogo(brand.logo)} alt="" width={size} height={size} className="flex-none object-contain" style={{ width: size, height: size }} onError={() => setBroken(true)} />
    : <span aria-hidden className="grid flex-none place-items-center rounded-full bg-accent-soft font-bold text-primary" style={{ width: size, height: size, fontSize: size * 0.42 }}>{brand.en[0]}</span>;
}

function Options({ sheet, onClose, onUnlisted }: { sheet: Sheet; onClose: () => void; onUnlisted: () => void }) {
  const { t, n, arabic } = useFormat();
  const [query, setQuery] = useState('');
  const close = (run: () => void) => { onClose(); run(); };
  const rows = sheet.rows;
  const words = (row: VehicleOption) => [row.en, row.ar, ...row.aliases];
  const text = normalizePart(query);
  const leads = (row: VehicleOption) => words(row).some((word) => normalizePart(word).startsWith(text));
  const found = text ? (rows ?? []).filter((row) => matchesSearch(words(row).join(' '), query)) : (rows ?? []);
  const common = found.filter((row) => row.common);
  const split = !text && common.length > 0 && common.length < found.length;
  const groups: [string | null, VehicleOption[]][] = split
    ? [[t('منتشرة في مصر', 'Common in Egypt'), common], [t('الباقي', 'Everything else'), found.filter((row) => !row.common)]]
    : [[null, text ? [...found.filter(leads), ...found.filter((row) => !leads(row))] : found]];
  const item = (row: VehicleOption) => {
    const own = arabic ? row.ar : row.en;
    const other = arabic ? row.en : row.ar;
    const details = [other !== own && other, ...row.aliases, row.from !== null && n(row.to === row.from ? `${row.from}` : `${row.from}–${row.to ?? t('دلوقتي', 'now')}`)].filter(Boolean).join(' · ');
    const selected = row.id === sheet.selected;
    return (
      <li key={row.id}>
        <button type="button" aria-pressed={selected} onClick={() => close(() => (selected ? undefined : sheet.pick(row)))} className={cn('flex min-h-12 w-full items-center gap-3 rounded-control px-3 py-2 text-start hover:bg-sunken', selected && 'bg-accent-soft text-primary')}>
          {sheet.marks && <Mark brand={row} />}
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{own}</span>{details && <span className="block truncate text-[13px] text-muted">{details}</span>}</span>
          {selected && <Icon name="check" size={18} />}
        </button>
      </li>
    );
  };
  return (
    <Dialog open onClose={onClose} title={sheet.title} footer={sheet.clear || sheet.unlisted ? (
      <>
        {sheet.clear && <Button variant="outline" size="sm" onClick={() => close(() => sheet.pick(null))}>{sheet.clear}</Button>}
        {sheet.unlisted && <Button variant="ghost" size="sm" icon="editNote" onClick={() => close(onUnlisted)}>{sheet.unlisted}</Button>}
      </>
    ) : undefined}>
      {sheet.search && (
        <div className="sticky -top-2 z-10 bg-surface pb-3 pt-1">
          <Input type="search" icon="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('دوّر بالعربي أو الإنجليزي', 'Search by name')} placeholder={t('دوّر بالعربي أو الإنجليزي', 'Search by name')} />
        </div>
      )}
      <div className={sheet.search ? 'min-h-[46dvh]' : undefined}>
        {sheet.error ? <Failure error={sheet.error} retry={sheet.retry} />
          : !rows ? <Loading rows={4} />
            : rows.length === 0 ? <Empty plain icon="car" title={t('لسه مفيش حاجة هنا', 'Nothing here yet')}>{t('اكتب بيانات عربيتك بنفسك، وهنراجعها.', 'Type your vehicle details and we will review them.')}</Empty>
              : sheet.grid ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2">
                  {rows.map((row) => <button key={row.id} type="button" aria-pressed={row.id === sheet.selected} onClick={() => close(() => sheet.pick(row))} className={cn('min-h-11 rounded-control font-medium', row.id === sheet.selected ? 'bg-accent-soft text-primary' : 'bg-sunken hover:bg-accent-soft')}>{arabic ? row.ar : row.en}</button>)}
                </div>
              ) : found.length === 0 ? <p className="py-8 text-center text-muted">{t('مفيش نتيجة. جرّب اسم تاني أو اكتب بيانات عربيتك بنفسك.', 'No match. Try another name, or type your vehicle details.')}</p>
                : groups.map(([title, list]) => (
                  <section key={title ?? 'all'}>
                    {title && <h3 className="px-3 pb-1 pt-3 text-[13px] text-muted">{title}</h3>}
                    <ul>{list.map(item)}</ul>
                  </section>
                ))}
      </div>
    </Dialog>
  );
}
export type { VehicleLink, VehicleModel };
