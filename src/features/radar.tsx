'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { IconTile } from '@/components/icon';
import { Page, Protected } from '@/components/shell';
import { toast } from '@/components/toast';
import { Button, Card, Choices, Empty, Field, IconButton, IconLink, Input, Pill, Query, Select } from '@/components/ui';
import { type VehicleLink, VehiclePicker, noVehicle } from '@/components/vehicle-picker';
import { errorCode, errorText } from '@/lib/errors';
import { parseMinor } from '@/lib/format';
import * as market from '@/lib/market';
import { partGroups } from '@/lib/parts';
import { type Row, id, num, txt } from '@/lib/row';
import { groupIcon, useAreas } from './products';

const limit = 10;
export function RadarScreen() {
  const { t } = useFormat();
  return <Page title={t('رادار القطع', 'Part Radar')} lead={t('احفظ القطعة اللي بتدور عليها. أول ما محل قريب يبعت عرض على نفس القطعة، هيوصلك إشعار باسم القطعة والمحل.', 'Save the part you are looking for. When a nearby store offers the same part, you get a notification with the part and store name.')} back><Protected icon="radar"><Radar /></Protected></Page>;
}

/** Saved parts. When a nearby verified store offers a match, the person gets a notification naming the part and store. */
function Radar() {
  const f = useFormat();
  const { t, n } = f;
  const user = useSession().active!.id;
  const queries = useQueryClient();
  const areas = useAreas().data ?? [];
  const [part, setPart] = useState(useSearchParams().get('part')?.slice(0, 80) ?? '');
  const [budget, setBudget] = useState('');
  const [car, setCar] = useState(noVehicle);
  const [link, setLink] = useState<VehicleLink | null>(null);
  const [group, setGroup] = useState<string>('');
  const [area, setArea] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const alerts = useQuery({ queryKey: ['alerts', user], queryFn: market.partAlerts });
  const amount = budget.trim() ? parseMinor(budget.trim()) : null;
  const errors = {
    part: part.trim().length < 2 ? t('اكتب حرفين على الأقل.', 'Enter at least 2 letters.') : null,
    budget: budget.trim() && !(amount && amount <= 1_000_000_000) ? t('راجع السعر', 'Check the price') : null,
  };
  const fail = (error: unknown) => toast(errorCode(error) === 'ALERT_LIMIT' ? n(t('وصلت للحد: 10 قطع. شيل قطعة عشان تضيف غيرها.', 'You can watch up to 10 parts. Remove one to add another.')) : errorText(f, error), { tone: 'danger' });
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await queries.invalidateQueries({ queryKey: ['alerts', user] });
    } catch (error) { fail(error); } finally { setBusy(false); }
  };
  const save = () => {
    setTried(true);
    if (errors.part || errors.budget) return;
    void run(async () => {
      await market.savePartAlert(part.trim(), group || null, car.make.trim() || null, area || null, amount ?? undefined);
      toast(amount ? t('هنبلغك لما سعر منتج يوصل لميزانيتك', 'We’ll alert you to listings within budget') : t('هنبلغك أول ما القطعة تتوفر.', 'We will tell you when it is available.'));
      setPart(''); setBudget(''); setCar(noVehicle); setLink(null); setGroup(''); setArea(''); setTried(false);
    });
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-4">
        <form noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Card className="space-y-4">
            <h2 className="text-lg">{t('ضيف قطعة', 'Watch a part')}</h2>
            <Field label={t('اسم القطعة', 'Part name')} error={tried && errors.part}><Input icon="search" maxLength={80} value={part} disabled={busy} onChange={(e) => setPart(e.target.value)} placeholder={t('مثال: تيل فرامل', 'For example, brake pads')} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <VehiclePicker ask="make" optional reviewed={false} disabled={busy} value={car} link={link} onChange={(value, next) => { setCar(value); setLink(next); }} />
              <Field label={t('المنطقة', 'Area')}>
                <Select value={area} disabled={busy} onChange={(e) => setArea(e.target.value)}>
                  <option value="">{t('أي منطقة', 'Any area')}</option>
                  {areas.map((a) => <option key={id(a)} value={id(a)}>{f.area(a)}</option>)}
                </Select>
              </Field>
            </div>
            <Field label={t('أقصى سعر للقطعة بالجنيه', 'Max unit price in EGP')} optional error={tried && errors.budget} hint={n(t('هنراقب أسعار المنتجات المنشورة. لو اخترت منطقة، هندور في نطاق 10 كم.', 'Monitors public listing prices within 10 km if you choose an area.'))}>
              <Input inputMode="decimal" icon="payments" value={budget} disabled={busy} onChange={(e) => setBudget(e.target.value)} />
            </Field>
            <Choices label={t('نوع القطعة', 'Part type')} value={group} disabled={busy} onChange={setGroup} options={[['', t('أي نوع', 'Any type')], ...partGroups.map((g) => [g, f.choice(g)] as const)]} />
            <Button type="submit" block icon="radar" busy={busy}>{t('راقب القطعة دي', 'Watch this part')}</Button>
          </Card>
        </form>
      </div>
      <Query query={alerts}>{(rows) => rows.length === 0 ? (
        <Empty icon="radar" title={t('مش بتراقب أي قطعة', 'Not watching any parts')}>{t('ضيف قطعة وهنبلغك أول ما تتوفر.', 'Add a part and we will tell you when it is available.')}</Empty>
      ) : (
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-[19px]">{t('بتراقب', 'Watching')}</h2><Pill icon="radar" tone={rows.length >= limit ? 'warning' : 'neutral'}>{n(t(`${rows.length} من ${limit}`, `${rows.length} / ${limit}`))}</Pill></div>
          <ul className="space-y-3"><AnimatePresence initial={false}>{rows.map((row) => <Alert key={id(row)} alert={row} areas={areas} busy={busy} onDelete={() => void run(() => market.deletePartAlert(id(row)))} />)}</AnimatePresence></ul>
        </section>
      )}</Query>
    </div>
  );
}
function Alert({ alert, areas, busy, onDelete }: { alert: Row; areas: Row[]; busy: boolean; onDelete: () => void }) {
  const f = useFormat();
  const { t } = f;
  const group = txt(alert, 'part_group');
  const part = txt(alert, 'query');
  const budget = num(alert, 'budget_minor');
  const area = areas.find((a) => id(a) === txt(alert, 'area_id'));
  const details = [budget !== null && `≤ ${f.money(budget)}`, txt(alert, 'make'), group && f.choice(group), area ? f.area(area) : t('أي منطقة', 'Any area')].filter(Boolean).join(' · ');
  return (
    <motion.li initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0, overflow: 'hidden' }}><Card className="flex items-center gap-3 py-3">
      <IconTile name={group ? groupIcon(group) : 'radar'} size={42} />
      <div className="min-w-0 flex-1"><p className="truncate font-semibold">{part}</p><p className="text-[13.5px] text-muted">{details}</p></div>
      <IconLink name="send" label={t('اطلبها دلوقتي', 'Request it now')} href={`/new-request?${new URLSearchParams({ part, ...(group && { group }) })}`} className="text-primary" />
      <IconButton name="close" size={18} label={t('وقف المراقبة', 'Stop watching')} disabled={busy} onClick={onDelete} />
    </Card></motion.li>
  );
}
