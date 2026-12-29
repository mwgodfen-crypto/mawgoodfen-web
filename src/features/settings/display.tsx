'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { profileKey, useFormat, usePreferences, useSession } from '@/app/providers';
import { confirm } from '@/components/dialogs';
import { Icon } from '@/components/icon';
import { toast } from '@/components/toast';
import { Group, Input, Spinner } from '@/components/ui';
import { getProfile } from '@/lib/account';
import { cn } from '@/lib/cn';
import { type Accent, accents, defaultPreferences, type TextSize } from '@/lib/preferences';
import { Choice, Custom, Preview, Setting, SettingsPage, Switch } from './ui';

const accentNames: Record<Accent, [string, string, string]> = {
  indigo: ['نيلي', 'Indigo', '#5B4CFF'], ocean: ['أزرق', 'Ocean', '#3478F6'], violet: ['بنفسجي', 'Violet', '#6331CE'], emerald: ['أخضر', 'Emerald', '#047857'], sunset: ['برتقالي', 'Sunset', '#C2410C'],
};
const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

export function AppearanceSettings() {
  const { t } = useFormat();
  const p = usePreferences();
  const hours = (change: { darkStart: number } | { darkEnd: number }) => {
    const next = { darkStart: p.darkStart, darkEnd: p.darkEnd, ...change };
    if (next.darkStart === next.darkEnd) return toast(t('اختار وقتين مختلفين.', 'Choose two different times.'), { tone: 'warning' });
    p.set(next);
  };
  const pick = (raw: string) => { const [hour, minute] = raw.split(':').map(Number); return Number.isInteger(hour) && Number.isInteger(minute) ? hour! * 60 + minute! : null; };
  const reset = async () => {
    if (!(await confirm({ icon: 'replay', title: t('استعادة المظهر الافتراضي؟', 'Reset appearance?'), message: t('هيرجع المظهر والألوان والعرض للإعدادات الأصلية.', 'Restore the default theme, colors and display.'), confirm: t('استعادة', 'Reset') }))) return;
    const { theme, schedule, darkStart, darkEnd, accent, compact } = defaultPreferences;
    p.set({ theme, schedule, darkStart, darkEnd, accent, compact });
  };
  return (
    <SettingsPage title={t('المظهر', 'Appearance')}>
      <Preview />
      <Group title={t('الوضع والألوان', 'Theme and colors')}>
        {p.schedule ? <Setting id="theme" icon="autoTheme" title={t('وضع المظهر', 'Theme mode')} subtitle={t('حسب الجدول', 'Follows your schedule')} />
          : (
            <Custom id="theme" icon="autoTheme" title={t('وضع المظهر', 'Theme mode')}>
              <div role="radiogroup" aria-label={t('وضع المظهر', 'Theme mode')} className="grid grid-cols-3 items-start gap-3 sm:gap-4">
                {([['light', t('فاتح', 'Light')], ['dark', t('داكن', 'Dark')], ['system', t('حسب الجهاز', 'Device')]] as const).map(([theme, label]) => (
                  <button key={theme} type="button" role="radio" aria-checked={p.theme === theme} onClick={() => p.set({ theme })} className="press group/theme text-center">
                    <span aria-hidden className={cn('relative block aspect-[16/10] overflow-hidden rounded-control border-2 transition-colors', p.theme === theme ? 'border-primary' : 'border-line-strong group-hover/theme:border-muted')}>
                      <Window dark={theme === 'dark'} />{theme === 'system' && <span className="absolute inset-0 [clip-path:polygon(50%_0,100%_0,100%_100%,50%_100%)]"><Window dark /></span>}
                    </span>
                    <span className={cn('mt-2 block text-[14px] font-medium', p.theme === theme ? 'text-text' : 'text-muted')}>{label}</span>
                  </button>
                ))}
              </div>
            </Custom>
          )}
        <Switch id="theme-schedule" icon="schedule" title={t('جدولة المظهر', 'Schedule theme')} subtitle={t('المظهر داكن في المواعيد المحددة وفاتح باقي اليوم', 'Dark during the scheduled hours and light the rest of the day')} value={p.schedule} onChange={(schedule) => p.set({ schedule })} />
        {p.schedule && ([['darkMode', t('بداية الوضع الداكن', 'Dark mode starts'), p.darkStart, 'darkStart'], ['lightMode', t('نهاية الوضع الداكن', 'Dark mode ends'), p.darkEnd, 'darkEnd']] as const).map(([icon, title, value, key]) => (
          <div key={key} className="flex min-h-[60px] items-center gap-3 px-4 py-2"><Icon name={icon} size={20} className="mx-2 text-primary" /><span className="flex-1 text-[15px] font-medium">{title}</span>
            <span className="w-36"><Input type="time" aria-label={title} className="h-11" value={clock(value)} onChange={(e) => { const minute = pick(e.target.value); if (minute !== null) hours(key === 'darkStart' ? { darkStart: minute } : { darkEnd: minute }); }} /></span></div>
        ))}
        <Custom id="accent" icon="palette" title={t('اللون المميز', 'Accent color')} subtitle={t(accentNames[p.accent][0], accentNames[p.accent][1])}>
          <div role="radiogroup" aria-label={t('اللون المميز', 'Accent color')} className="flex flex-wrap gap-2 ps-12">
            {accents.map((accent) => { const [ar, en, color] = accentNames[accent]; return (
              <button key={accent} type="button" role="radio" aria-checked={p.accent === accent} onClick={() => p.set({ accent })} className={cn('flex min-h-11 items-center gap-2 rounded-full border px-3 text-[13.5px] font-medium', p.accent === accent ? 'border-primary bg-accent-soft text-primary' : 'border-line-strong hover:bg-sunken')}><span className="size-5 rounded-full" style={{ background: color }} />{t(ar, en)}</button>
            ); })}
          </div>
        </Custom>
      </Group>
      <Group title={t('العرض', 'Display')}>
        <Switch id="display-density" icon="filter" title={t('عرض مدمج', 'Compact display')} subtitle={t('يقلّل المسافات داخل بعض عناصر الواجهة', 'Tightens spacing in supported interface controls')} value={p.compact} onChange={(compact) => p.set({ compact })} />
      </Group>
      <Group><Setting id="reset-appearance" icon="replay" title={t('استعادة المظهر الافتراضي', 'Reset appearance')} onClick={() => void reset()} /></Group>
    </SettingsPage>
  );
}

/** A small picture of the website, light or dark, in its own fixed colours. */
const Window = ({ dark = false }: { dark?: boolean }) => (
  <span className={cn('absolute inset-0 flex gap-[6%] p-[8%]', dark ? 'bg-[#10131c]' : 'bg-[#f3f3f5]')}>
    <span className="w-[22%] flex-none rounded-[4px] bg-[#0a0d18] ring-1 ring-white/10" />
    <span className="flex flex-1 flex-col gap-[9%]"><span className={cn('h-[42%] rounded-[4px]', dark ? 'bg-[#2a3048]' : 'bg-[#0f1424]')} />{[70, 45].map((width) => <span key={width} style={{ width: `${width}%` }} className={cn('h-[11%] rounded-full', dark ? 'bg-white/25' : 'bg-black/15')} />)}</span>
  </span>
);

export function AccessibilitySettings() {
  const { t } = useFormat();
  const p = usePreferences();
  return (
    <SettingsPage title={t('إمكانية الوصول', 'Accessibility')}>
      <Preview />
      <Group title={t('القراءة والحركة', 'Reading and motion')}>
        <Choice<TextSize> id="text-size" icon="textSize" title={t('حجم النص', 'Text size')} value={p.textSize} onChange={(textSize) => p.set({ textSize })} options={[['system', t('حسب الجهاز', 'System default')], ['large', t('كبير', 'Large')], ['extraLarge', t('أكبر', 'Extra large')]]} />
        <Switch id="contrast" icon="autoTheme" title={t('تباين عالي', 'High contrast')} subtitle={t('نص وحدود أوضح مع أسطح مصمتة', 'Stronger text and borders with solid surfaces')} value={p.highContrast} onChange={(highContrast) => p.set({ highContrast })} />
        <Switch id="reduce-motion" icon="motionOff" title={t('تقليل الحركة', 'Reduce motion')} subtitle={t('يقلّل حركة البداية والتنقل والمؤثرات', 'Reduces motion in the intro, navigation and effects')} value={p.reduceMotion} onChange={(reduceMotion) => p.set({ reduceMotion })} />
      </Group>
    </SettingsPage>
  );
}

export function LanguageSettings() {
  const f = useFormat();
  const { t } = f;
  const p = usePreferences();
  const [now, setNow] = useState<Date | null>(null);
  // The clock differs between the server and the browser, so it is read after loading.
  useEffect(() => setNow(new Date()), []);
  return (
    <SettingsPage title={t('اللغة والمنطقة', 'Language and region')}>
      <Group title={t('لغة الموقع', 'Website language')}>
        <Choice id="language" icon="globe" title={t('لغة الواجهة', 'Interface language')} value={p.systemLocale ? 'system' : p.locale} onChange={(value) => p.set(value === 'system' ? { systemLocale: true } : { systemLocale: false, locale: value })} options={[['ar', 'العربية'], ['en', 'English'], ['system', t('لغة الجهاز', 'System language')]] as const} />
        <Setting icon="place" title={t('السوق المتاح', 'Available market')} subtitle={t('مصر · الجنيه المصري', 'Egypt · Egyptian pound')} />
      </Group>
      <Group title={t('طريقة العرض', 'Display formats')}>
        <Switch id="distance" icon="nearMe" title={t('عرض المسافات بالميل', 'Show distances in miles')} subtitle={f.distance(10)} value={p.miles} onChange={(miles) => p.set({ miles })} />
        <Switch id="date-format" icon="event" title={t('التاريخ بصيغة السنة-الشهر-اليوم', 'Year-month-day dates')} subtitle={f.date(now) || ' '} value={p.isoDate} onChange={(isoDate) => p.set({ isoDate })} />
        <Switch id="time-format" icon="schedule" title={t(f.n('الوقت بنظام 24 ساعة'), '24-hour time')} subtitle={f.time(now) || ' '} value={p.time24} onChange={(time24) => p.set({ time24 })} />
        <Switch id="number-format" icon="pin" title={t('أرقام عربية مع الواجهة العربية', 'Arabic-Indic digits in Arabic')} subtitle={f.n('1520.50')} value={p.arabicDigits} onChange={(arabicDigits) => p.set({ arabicDigits })} />
      </Group>
    </SettingsPage>
  );
}

export function StorageSettings() {
  const f = useFormat();
  const { t } = f;
  const p = usePreferences();
  const { active } = useSession();
  return (
    <SettingsPage title={t('البيانات والتخزين', 'Data and storage')}>
      {active && <RefreshProfile key={active.id} account={active.id} />}
      <Group title={t('البيانات والأداء', 'Data and performance')}>
        <Switch id="data-saver" icon="imageSearch" title={t('توفير البيانات', 'Data saver')} subtitle={t('حمّل صور المنتجات والمراجعات عند الضغط عليها', 'Load marketplace and review images on tap')} value={p.dataSaver} onChange={(dataSaver) => p.set({ dataSaver })} />
        <Switch id="reduced-effects" icon="bolt" title={t('تقليل المؤثرات المرئية', 'Reduce visual effects')} subtitle={t('يوقف التمويه والظلال وحركة ظهور الصور', 'Disables blur, shadows and image fade-ins')} value={p.reducedEffects} onChange={(reducedEffects) => p.set({ reducedEffects })} />
      </Group>
    </SettingsPage>
  );
}
export const refreshedKey = (account: string) => `fen.profile-refresh.${account}`;
function RefreshProfile({ account }: { account: string }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Date | null>(null);
  useEffect(() => { try { const saved = localStorage.getItem(refreshedKey(account)); if (saved && !Number.isNaN(Date.parse(saved))) setLast(new Date(saved)); } catch { /* Storage can be switched off. */ } }, [account]);
  const refresh = async () => {
    setBusy(true);
    try {
      await queries.fetchQuery({ queryKey: profileKey(account), queryFn: getProfile, staleTime: 0 });
      const now = new Date();
      setLast(now);
      try { localStorage.setItem(refreshedKey(account), now.toISOString()); } catch { /* The time then lasts for this visit only. */ }
      toast(t('تم تحديث بيانات الحساب.', 'Account profile refreshed.'), { tone: 'success' });
    } catch {
      toast(t('تعذّر تحديث بيانات الحساب. راجع الاتصال وحاول تاني.', 'Couldn’t refresh the account profile. Check your connection and try again.'), { tone: 'warning' });
    } finally { setBusy(false); }
  };
  return <Group title={t('بيانات الحساب', 'Account data')}><Setting id="refresh-profile" icon="refresh" title={t('تحديث بيانات الحساب', 'Refresh account profile')} subtitle={last ? `${t('آخر تحديث ناجح', 'Last successful refresh')} · ${f.dateTime(last)}` : t('لا يوجد تحديث يدوي سابق', 'No previous manual refresh')} disabled={busy} onClick={() => void refresh()} trailing={busy ? <Spinner /> : undefined} /></Group>;
}
