'use client';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { Dialog, ask, confirm } from '@/components/dialogs';
import { Icon, type IconName } from '@/components/icon';
import { useOwner } from '@/components/market-ui';
import { toast } from '@/components/toast';
import { Button, Card, Empty, Field, Group, Input } from '@/components/ui';
import { type Vehicle, VehiclePicker, noVehicle, useVehicleProblems, yearNumber } from '@/components/vehicle-picker';
import { type Car, carKey, carName, garageLimit, normalizeVin, type ServiceEntry, saveGarage, updateDiscovery, validVin } from '@/lib/discovery';
import { asciiDigits } from '@/lib/format';
import { reservation } from '@/lib/interaction';
import { normalizePart } from '@/lib/parts';
import { isId } from '@/lib/paths';
import { num, txt } from '@/lib/row';
import { type VehicleLink, submitCustomVehicle, vehicleSubmissions } from '@/lib/vehicles';
import { Disclosure, Setting, SettingsPage, Switch } from './ui';

type Receipt = { id: string; part: string; days: number };

export function CarsScreen() {
  const f = useFormat();
  const { t, n } = f;
  const d = useOwner();
  const { active } = useSession();
  const router = useRouter();
  const receiptId = useSearchParams().get('receipt') ?? '';
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [service, setService] = useState<{ car: Car; receipt: Receipt | null } | null>(null);
  const booking = useQuery({ queryKey: ['reservation', receiptId], queryFn: () => reservation(receiptId), enabled: Boolean(active) && isId(receiptId) });
  const receipt = booking.data && isId(receiptId) ? { id: receiptId, part: txt(booking.data, 'product_name'), days: num(booking.data, 'warranty_days') ?? 0 } : null;
  const typed = d.garage.some((car) => d.vehicles[carKey(car)]?.link?.custom);
  const sent = useQuery({ queryKey: ['vehicle', 'submissions', active?.id], queryFn: vehicleSubmissions, enabled: Boolean(active) && typed });
  const cars = d.garage;

  const duplicate = (next: Car[]) => {
    if (new Set(next.map(carKey)).size === next.length) return false;
    toast(t('العربية مسجلة. لو دي عربية تانية من نفس الموديل، ضيف رقم الشاسيه عشان تميّزها.', 'Already saved. Add a VIN to distinguish cars of the same model.'), { tone: 'warning' });
    return true;
  };
  const request = (car: Car) => { saveGarage(d.owner, [car, ...cars.filter((c) => c !== car)]); router.push('/new-request'); };
  const customStatus = (car: Car) => {
    const row = sent.data?.find((item) => item.year === car.year && normalizePart(item.make) === normalizePart(car.make) && normalizePart(item.model) === normalizePart(car.model));
    return row?.status === 'pending' ? t('مكتوبة يدوي، بنراجعها', 'Typed, in review') : row?.status === 'approved' ? t('اتضافت للقايمة', 'Added to the list') : t('مكتوبة يدوي', 'Typed by hand');
  };
  const describe = (car: Car, index: number) => {
    const details = d.vehicles[carKey(car)];
    return [d.workshop && d.clients[carKey(car)], index === 0 && t('الأساسية', 'Default'), details?.trim, details?.link?.custom && customStatus(car), car.vin ? `${t('الشاسيه', 'VIN')} ${car.vin}` : t('من غير رقم شاسيه', 'No chassis number')].filter(Boolean).join(' · ');
  };
  const client = async (car: Car) => {
    const label = await ask({ icon: 'edit', title: t('اسم خاص بالورشة', 'Private workshop label'), confirm: t('احفظ', 'Save'), input: { kind: 'text', max: 48, value: d.clients[carKey(car)] ?? '', label: t('اسم العميل أو كود الشغل', 'Client label or job code') } });
    if (label !== null) updateDiscovery(d.owner, (c) => ({ clients: { ...c.clients, [carKey(car)]: label } }));
  };
  const forget = async (entry: ServiceEntry) => {
    if (await confirm({ icon: 'delete', danger: true, title: t('امسح السجل ده؟', 'Delete this entry?'), message: entry.part, confirm: t('امسح', 'Delete') })) updateDiscovery(d.owner, (c) => ({ serviceLog: c.serviceLog.filter((e) => e.id !== entry.id) }));
  };
  const reasons: [IconName, string][] = [['verified', t('المحل يعرف القطعة المظبوطة لعربيتك', 'Stores can match the exact part for your car')], ['offer', t('عروض أدق وأقل رجوع للقطع', 'More accurate offers and fewer returns')], ['lock', t('بيتبعت بس لو وافقت في الطلب', 'Only shared when you opt in for that request')]];

  return (
    <SettingsPage title={t('عربياتي', 'My cars')} actions={cars.length > 0 && cars.length < garageLimit ? <Button size="sm" icon="add" onClick={() => setEditing('new')}>{t('ضيف عربية', 'Add a car')}</Button> : undefined}>
      {receipt && cars.length > 0 && (
        <Card className="space-y-3 border-primary/40">
          <p className="flex items-center gap-2 font-semibold"><Icon name="tool" size={18} className="text-primary" />{t(`سجّل «${receipt.part}» في الصيانة`, `Log “${receipt.part}” in service history`)}</p>
          <p className="text-[14px] text-muted">{t('اختار العربية', 'Choose car')}</p>
          <div className="flex flex-wrap gap-2">{cars.map((car) => <Button key={carKey(car)} size="sm" variant="outline" icon="car" onClick={() => setService({ car, receipt })}>{n(carName(car))}</Button>)}</div>
        </Card>
      )}
      {d.owner !== 'guest' && <Group><Switch icon="tool" title={t('وضع الورشة', 'Workshop mode')} subtitle={t('نظّم طلبات كل عميل على الجهاز ده. الاسم مش بيتبعت للمحلات.', 'Organize customer jobs on this device. Client labels stay private.')} value={d.workshop} onChange={(workshop) => d.update({ workshop })} /></Group>}
      {cars.length === 0 ? (
        <Empty icon="car" title={t('لسه مفيش عربيات', 'No cars yet')} action={<Button icon="add" onClick={() => setEditing('new')}>{t('ضيف عربية', 'Add a car')}</Button>}>{t('ضيف عربيتك مرة واحدة، وكل طلب جديد هيتملى ببياناتها.', 'Add your car once and every new request fills it in for you.')}</Empty>
      ) : (
        <>
          <div>
            <Group title={t('عربياتك', 'Your cars')}>{cars.map((car, i) => <Setting key={carKey(car)} icon="car" title={n(carName(car))} subtitle={describe(car, i)} onClick={() => setEditing(i)} />)}</Group>
            <p className="mt-2 px-1 text-[13.5px] text-muted">{t('العربية الأولى هي الأساسية وبتتملى في الطلبات الجديدة.', 'The first car is your default and fills in new requests.')}</p>
          </div>
          <Group title={t('سجل الصيانة على الجهاز', 'Service history on this device')}>
            {cars.map((car) => {
              const own = carKey(car);
              const jobs = d.workshop ? Object.entries(d.jobs).filter(([, job]) => job.car === own).reverse() : [];
              return (
                <Disclosure key={own} icon="tool" title={[n(carName(car)), d.workshop && d.clients[own]].filter(Boolean).join(' · ')}>
                  {jobs.length > 0 && <ul className="mb-3 divide-y divide-line">{jobs.map(([request, job]) => <li key={request}><Button size="sm" variant="ghost" icon="box" onClick={() => router.push(`/market/request/${request}`)}>{job.title}</Button></li>)}</ul>}
                  <ul className="divide-y divide-line">{d.serviceLog.filter((entry) => entry.car === own).map((entry) => (
                    <li key={entry.id} className="flex items-center gap-2 py-2 text-text"><span className="min-w-0 flex-1"><b className="block font-medium">{entry.part}</b><span className="text-[13px] text-muted">{f.date(new Date(`${entry.date}T00:00`))} · {n(entry.days)} {t('يوم ضمان', 'days of warranty')}</span></span><Button size="sm" variant="ghost" icon="delete" onClick={() => void forget(entry)}>{t('امسح', 'Delete')}</Button></li>
                  ))}</ul>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" icon="add" onClick={() => setService({ car, receipt: null })}>{t('سجل تغيير قطعة', 'Log a replacement')}</Button>
                    {d.workshop && <><Button size="sm" variant="outline" icon="edit" onClick={() => void client(car)}>{t('اسم العميل أو كود الشغل', 'Client label or job code')}</Button><Button size="sm" variant="outline" icon="add" onClick={() => request(car)}>{t('اطلب للعربية دي', 'Request for this car')}</Button></>}
                  </div>
                </Disclosure>
              );
            })}
          </Group>
        </>
      )}
      <Card><h2 className="mb-3 text-[16px]">{t('ليه رقم الشاسيه مهم', 'Why add the chassis number')}</h2><ul className="space-y-2.5">{reasons.map(([icon, text]) => <li key={icon} className="flex items-center gap-3 text-[14.5px]"><Icon name={icon} size={18} className="text-primary" />{text}</li>)}</ul></Card>
      {editing !== null && <CarDialog car={editing === 'new' ? null : cars[editing] ?? null} link={editing === 'new' ? null : d.vehicles[carKey(cars[editing]!)]?.link ?? null} trim={editing === 'new' ? '' : d.vehicles[carKey(cars[editing]!)]?.trim ?? ''} isDefault={editing === 0} onClose={() => setEditing(null)}
        onSave={(car, details) => {
          const next = editing === 'new' ? [...cars, car] : cars.map((c, i) => (i === editing ? car : c));
          if (duplicate(next)) return;
          saveGarage(d.owner, next, { ...(editing !== 'new' && { previous: cars[editing]! }), next: car, details });
          setEditing(null);
          if (details.link?.custom) void sent.refetch();
        }}
        onDefault={() => { const car = cars[editing as number]!; saveGarage(d.owner, [car, ...cars.filter((c) => c !== car)]); setEditing(null); }}
        onRemove={async () => {
          const car = cars[editing as number]!;
          setEditing(null);
          if (await confirm({ icon: 'delete', danger: true, title: t('تمسح العربية؟', 'Remove car?'), message: t('هيتمسح سجل صيانتها واسم العميل من الجهاز. طلباتك هتفضل في طلباتي.', 'This removes the local service history and client label. Requests remain in My requests.'), confirm: t('امسح', 'Remove') })) saveGarage(d.owner, cars.filter((c) => c !== car), { previous: car });
        }} />}
      {service && <ServiceDialog {...service} onClose={() => setService(null)} onSave={(entry) => {
        updateDiscovery(d.owner, (c) => ({ serviceLog: [entry, ...c.serviceLog.filter((e) => e.id !== entry.id)] }));
        setService(null);
        toast(t('اتحفظ في سجل الصيانة', 'Saved to service history'), { tone: 'success' });
        if (receiptId) router.replace('/settings/cars');
      }} />}
    </SettingsPage>
  );
}

function CarDialog({ car, link: savedLink, trim, isDefault, onClose, onSave, onDefault, onRemove }: { car: Car | null; link: VehicleLink | null; trim: string; isDefault: boolean; onClose: () => void; onSave: (car: Car, details: { link: VehicleLink | null; trim: string }) => void; onDefault: () => void; onRemove: () => void }) {
  const { t, n } = useFormat();
  const [value, setValue] = useState<Vehicle>(car ? { ...noVehicle, make: car.make, model: car.model, year: String(car.year), trim } : noVehicle);
  const [link, setLink] = useState(savedLink);
  const [vin, setVin] = useState(car?.vin ?? '');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const problems = useVehicleProblems(value, link, { ask: 'trim' });
  const vinProblem = !normalizeVin(vin) || validVin(vin) ? '' : t(n('رقم الشاسيه 17 حرف ورقم من غير I أو O أو Q.'), 'A VIN is 17 letters and digits, without I, O or Q.');
  const save = async () => {
    setTried(true);
    const year = yearNumber(value.year);
    if (Object.keys(problems).length || vinProblem || !year) return;
    setBusy(true);
    const fields = { make: value.make.trim(), model: value.model.trim(), year };
    const details = value.trim.trim();
    const saved = link?.custom ? await submitCustomVehicle(link, { ...fields, trim: details, details: value.details.trim() }) : link;
    setBusy(false);
    onSave({ ...fields, vin: normalizeVin(vin) }, { link: saved, trim: details });
  };
  return (
    <Dialog open wide busy={busy} onClose={onClose} icon="car" title={car ? t('عدّل العربية', 'Edit car') : t('ضيف عربية', 'Add a car')}
      footer={<>{car && <Button variant="ghost" icon="delete" className="text-danger" disabled={busy} onClick={onRemove}>{t('امسح العربية', 'Remove car')}</Button>}{car && !isDefault && <Button variant="outline" disabled={busy} onClick={onDefault}>{t('خليها الأساسية', 'Make default')}</Button>}<Button busy={busy} onClick={() => void save()}>{t('احفظ', 'Save')}</Button></>}>
      <div className="space-y-4 pb-2">
        <VehiclePicker ask="trim" value={value} link={link} disabled={busy} problems={tried ? problems : {}} onChange={(next, nextLink) => { setValue(next); setLink(nextLink); }} />
        <Field label={t('رقم الشاسيه', 'Chassis number / VIN')} optional hint={t(n('17 حرف ورقم، موجود في رخصة العربية'), '17 letters and digits, on your car licence')} error={tried && vinProblem}><Input icon="document" dir="ltr" maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} disabled={busy} value={vin} onChange={(e) => setVin(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function ServiceDialog({ car, receipt, onClose, onSave }: { car: Car; receipt: Receipt | null; onClose: () => void; onSave: (entry: ServiceEntry) => void }) {
  const { t, n } = useFormat();
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const [part, setPart] = useState(receipt?.part ?? '');
  const [date, setDate] = useState(today);
  const [days, setDays] = useState(String(receipt?.days ?? 0));
  const [tried, setTried] = useState(false);
  const length = /^\d{1,4}$/.test(asciiDigits(days).trim()) ? Number(asciiDigits(days)) : -1;
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= '1900-01-01' && date <= today;
  const save = () => {
    setTried(true);
    if (part.trim().length >= 2 && length >= 0 && dateOk) onSave({ id: receipt?.id ?? crypto.randomUUID(), car: carKey(car), part: part.trim(), days: length, date });
  };
  return (
    <Dialog open onClose={onClose} icon="tool" title={n(carName(car))} footer={<><Button variant="outline" onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button onClick={save}>{t('احفظ', 'Save')}</Button></>}>
      <div className="space-y-4 pb-2">
        <Field label={t('القطعة', 'Part')} error={tried && part.trim().length < 2 && t('اكتب اسم القطعة', 'Enter a part')}><Input autoFocus maxLength={120} value={part} onChange={(e) => setPart(e.target.value)} /></Field>
        <Field label={t('تاريخ التغيير', 'Replaced on')} error={tried && !dateOk && t('اختار تاريخ صحيح', 'Choose a valid date')}><Input type="date" min="1900-01-01" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={t('الضمان بالأيام', 'Warranty days')} error={tried && length < 0 && t('راجع المدة', 'Check duration')}><Input inputMode="numeric" maxLength={4} value={days} onChange={(e) => setDays(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
