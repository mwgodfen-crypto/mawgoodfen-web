'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { Dialog, ask, confirm } from '@/components/dialogs';
import { Icon } from '@/components/icon';
import { useOwner } from '@/components/market-ui';
import { Button, Group, Input, Query } from '@/components/ui';
import { type Area, type Bookmark, carName, saveBookmark, saveSearch, searchPath, smartMatchPath, updateDiscovery } from '@/lib/discovery';
import { decimalMoney, parseMinor } from '@/lib/format';
import { matchesSearch, partGroups } from '@/lib/parts';
import { authPath } from '@/lib/paths';
import { id, txt } from '@/lib/row';
import { productPath, useAreas } from '../products';
import { Choice, Remove, Setting, SettingsPage, Switch } from './ui';

export function DiscoverySettings() {
  const f = useFormat();
  const { t, n } = f;
  const d = useOwner();
  const { active } = useSession();
  const router = useRouter();
  const [sheet, setSheet] = useState<'area' | 'travel' | 'radius' | null>(null);
  const name = (area: Area | null, missing: string) => (area ? t(area.ar, area.en) : missing);
  const choose = (which: 'area' | 'travel') => (active ? setSheet(which) : router.push(authPath('/settings/discovery')));
  const save = (area: Area | null) => {
    d.update(sheet === 'travel' ? { travelArea: area, travelUntil: area && new Date(Date.now() + 86_400_000).toISOString() } : { primaryArea: area });
    setSheet(null);
  };
  return (
    <SettingsPage title={t('الموقع والاستكشاف', 'Location & discovery')}>
      <Group title={t('منطقة البحث', 'Search area')}>
        <Setting id="discovery-area" icon="place" title={t('المنطقة الأساسية', 'Primary area')} subtitle={name(d.primaryArea, t('اختار مدينتك والمنطقة', 'Choose your city and district'))} onClick={() => choose('area')} />
        <Setting id="travel-mode" icon="map" title={t('وضع السفر', 'Travel mode')} subtitle={name(d.travelArea, t(n('استكشف منطقة تانية لمدة 24 ساعة'), 'Explore another area for 24 hours'))} onClick={() => choose('travel')} />
        <Setting id="discovery-radius" icon="radar" title={t('نطاق البحث الافتراضي', 'Default search radius')} subtitle={`${n(d.radius)} ${t('كم', 'km')}`} onClick={() => setSheet('radius')} />
      </Group>
      <Group title={t('توافق قطع الغيار', 'Parts compatibility')}>
        <Setting id="vehicle-default" icon="car" title={t('عربياتي', 'My cars')} subtitle={d.garage[0] ? n(carName(d.garage[0])) : t('احفظ عربيتك عشان تتملى في الطلبات الجديدة', 'Save your car to fill in new part requests')} href="/settings/cars" />
      </Group>
      {(sheet === 'area' || sheet === 'travel') && <AreaDialog travel={sheet === 'travel'} selected={sheet === 'travel' ? d.travelArea : d.primaryArea} onClose={() => setSheet(null)} onPick={save} />}
      {sheet === 'radius' && <RadiusDialog radius={d.radius} onClose={() => setSheet(null)} onSave={(radius) => { d.update({ radius }); setSheet(null); }} />}
    </SettingsPage>
  );
}
function AreaDialog({ travel, selected, onClose, onPick }: { travel: boolean; selected: Area | null; onClose: () => void; onPick: (area: Area | null) => void }) {
  const f = useFormat();
  const { t } = f;
  const areas = useAreas();
  const [query, setQuery] = useState('');
  return (
    <Dialog open onClose={onClose} icon={travel ? 'map' : 'place'} title={travel ? t('اختار منطقة للسفر', 'Choose a travel area') : t('اختار منطقة', 'Choose an area')}
      footer={selected && <Button variant="outline" icon="close" onClick={() => onPick(null)}>{travel ? t('أنهِ وضع السفر', 'End Travel Mode') : t('امسح المنطقة الأساسية', 'Remove primary area')}</Button>}>
      <Query query={areas}>{(rows) => {
        if (!rows.length) return <p className="py-6 text-center text-muted">{t('مفيش مناطق متاحة حاليًا.', 'There are no supported areas right now.')}</p>;
        const found = rows.filter((row) => matchesSearch(`${txt(row, 'city_ar')} ${txt(row, 'name_ar')} ${txt(row, 'city_en')} ${txt(row, 'name_en')}`, query));
        const join = (...parts: string[]) => parts.filter(Boolean).join(' · ');
        return (
          <>
            {rows.length > 8 && <Input type="search" icon="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('دوّر على منطقتك', 'Search areas')} aria-label={t('دوّر على منطقتك', 'Search areas')} className="mb-2" />}
            <ul>{found.map((row) => {
              const here = id(row) === selected?.id;
              return <li key={id(row)}><button type="button" aria-pressed={here} onClick={() => onPick({ id: id(row), ar: join(txt(row, 'city_ar'), txt(row, 'name_ar')), en: join(txt(row, 'city_en'), txt(row, 'name_en')) })} className={`flex min-h-12 w-full items-center gap-2 rounded-control px-3 text-start hover:bg-sunken ${here ? 'font-semibold text-primary' : ''}`}><span className="flex-1">{f.destination(row)}</span>{here && <Icon name="check" size={16} />}</button></li>;
            })}</ul>
          </>
        );
      }}</Query>
    </Dialog>
  );
}
function RadiusDialog({ radius, onClose, onSave }: { radius: number; onClose: () => void; onSave: (radius: number) => void }) {
  const { t, n } = useFormat();
  const [value, setValue] = useState(radius);
  const label = `${n(value)} ${t('كم', 'km')}`;
  return (
    <Dialog open onClose={onClose} icon="radar" title={t('نطاق البحث الافتراضي', 'Default search radius')} footer={<Button onClick={() => onSave(value)}>{t('احفظ', 'Save')}</Button>}>
      <p className="text-center text-[24px] font-bold text-primary">{label}</p>
      <input type="range" min={1} max={50} value={value} aria-label={t('نطاق البحث الافتراضي', 'Default search radius')} aria-valuetext={label} onChange={(e) => setValue(Number(e.target.value))} className="my-3 h-11 w-full accent-[var(--accent-fill)]" />
    </Dialog>
  );
}

function useClear() {
  const { t } = useFormat();
  return async (title: string, clear: () => void) => {
    if (await confirm({ title, message: t('العناصر دي هتتمسح من الجهاز ده.', 'These entries will be removed from this device.'), confirm: t('امسح', 'Clear'), icon: 'delete', danger: true })) clear();
  };
}
function CategoryChoice() {
  const f = useFormat();
  const d = useOwner();
  return <Choice id="store-category" icon="filter" title={f.t('الفئة المفضّلة', 'Preferred part category')} value={d.storeCategory ?? ''} onChange={(value) => d.update({ storeCategory: value || null })} options={[['', f.t('كل الفئات', 'All categories')], ...partGroups.map((group) => [group, f.choice(group)] as const)]} />;
}
export function StoreSettings() {
  const { t } = useFormat();
  const d = useOwner();
  const clear = useClear();
  const list = (items: Bookmark[], icon: 'bookmark' | 'history', settingId: string, empty: string, remove: (item: Bookmark) => void) =>
    items.length === 0 ? <Setting id={settingId} icon={icon} title={empty} /> : items.map((item, i) => (
      <Setting key={item.id} {...(i === 0 && { id: settingId })} icon={icon} title={item.title} href={productPath(item.id)} trailing={<Remove label={t('شيل المنتج من القائمة', 'Remove product from list')} onClick={() => remove(item)} />} />
    ));
  return (
    <SettingsPage title={t('المتجر والتسوّق', 'Store & shopping')}>
      <Group title={t('عرض المنتجات', 'Product browsing')}>
        <Choice id="store-sort" icon="nearMe" title={t('الترتيب الافتراضي', 'Default product sorting')} value={d.storeSort} onChange={(storeSort) => d.update({ storeSort })} options={[['newest', t('الأحدث أولًا', 'Newest first')], ['nearby', t('الأقرب لمنطقتك', 'Nearest to your area')]] as const} />
        {d.storeSort === 'nearby' && !d.activeArea && <Setting icon="place" title={t('حدّد منطقة البحث', 'Choose a search area')} subtitle={t('اختار منطقة عشان يظهر الأقرب أولًا', 'Choose an area to sort by distance')} href="/settings/discovery?setting=discovery-area" />}
        <CategoryChoice />
        <Switch id="store-display" icon="menu" title={t('عرض كقائمة', 'Show as a list')} subtitle={t('استخدم صفوف بدل شبكة الصور', 'Use rows for product results')} value={d.storeList} onChange={(storeList) => d.update({ storeList })} />
        <Setting icon="search" title={t('تصفّح قطع المحلات', 'Browse parts from stores')} href="/market/products" />
      </Group>
      <Group title={t('المنتجات المحفوظة', 'Saved products')}>{list(d.savedProducts, 'bookmark', 'store-saved', t('احفظ قطعة من صفحة تفاصيلها عشان ترجع لها.', 'Save a part from its details to find it here.'), (item) => saveBookmark(d.owner, item, false))}</Group>
      <Group title={t('شوفتها مؤخرًا', 'Recently viewed products')}>
        <Switch icon="history" title={t('سجّل المنتجات المفتوحة', 'Remember viewed products')} value={d.productHistory} onChange={(productHistory) => d.update({ productHistory })} />
        {list(d.recentProducts, 'history', 'store-recent', t('القطع اللي بتفتحها هتظهر هنا.', 'Products you open will appear here.'), (item) => updateDiscovery(d.owner, (c) => ({ recentProducts: c.recentProducts.filter((p) => p.id !== item.id) })))}
        {d.recentProducts.length > 0 && <Setting icon="delete" title={t('امسح المشاهدات الأخيرة', 'Clear recently viewed')} onClick={() => void clear(t('امسح المشاهدات الأخيرة؟', 'Clear recently viewed products?'), () => d.update({ recentProducts: [] }))} />}
      </Group>
      <Group title={t('الحجوزات والتنبيهات', 'Bookings & alerts')}>
        <Choice id="store-fulfillment" icon="delivery" title={t('طريقة الاستلام المفضّلة', 'Preferred fulfillment')} value={d.fulfillment} onChange={(fulfillment) => d.update({ fulfillment })} options={[['pickup', t('استلام من المحل', 'Store pickup')], ['delivery', t('توصيل', 'Delivery')]] as const} />
        <Setting id="store-bookings" icon="box" title={t('حجوزات القطع', 'Parts bookings')} subtitle={t('تابع الاستلام والتوصيل', 'Track pickup and delivery')} href="/interaction/reservations" />
        <Setting icon="radar" title={t('تنبيهات توفر القطع', 'Part availability alerts')} href="/market/radar" />
      </Group>
    </SettingsPage>
  );
}

export function SmartSettings() {
  const f = useFormat();
  const { t } = f;
  const d = useOwner();
  const clear = useClear();
  const budget = async () => {
    const text = await ask({
      icon: 'wallet', title: t('ميزانية المطابقة', 'Match budget'), confirm: t('احفظ', 'Save'),
      input: { kind: 'number', max: 12, value: d.matchBudget ? decimalMoney(d.matchBudget) : '', label: t('أقصى سعر بالجنيه المصري', 'Maximum price in EGP'), hint: t('سيبه فاضي لو مفيش حد أقصى.', 'Leave blank for no maximum.'), check: (value) => (value && (parseMinor(value) ?? 0) < 1 ? t('اكتب سعر صحيح.', 'Enter a valid price.') : undefined) },
    });
    if (text !== null) d.update({ matchBudget: text ? parseMinor(text) : null });
  };
  const searchLink = (term: string) => (d.searchTarget === 'store' ? `/market/products?${new URLSearchParams({ q: term })}` : `/new-request?${new URLSearchParams({ part: term })}`);
  return (
    <SettingsPage title={t('المزايا الذكية', 'Smart features')}>
      <Group title={t('الرئيسية', 'Home')}>
        <Choice id="fen-focus" icon="home" title={t('وضع التركيز', 'Focus Mode')} value={d.focus} onChange={(focus) => d.update({ focus })} options={[['balanced', t('كل الأقسام', 'All sections')], ['requests', t('ركّز على الطلبات', 'Focus on requests')], ['shopping', t('المتجر أولًا', 'Shopping first')]] as const} />
        <Choice id="fen-quick-action" icon="bolt" title={t('اختصار سريع', 'Quick action')} value={d.quickAction} onChange={(quickAction) => d.update({ quickAction })} options={[['none', t('بدون اختصار', 'No shortcut')], ['store', t('المتجر', 'Browse store')], ['radar', t('رادار القطع', 'Part Radar')], ['bookings', t('الحجوزات', 'Bookings')]] as const} />
      </Group>
      <Group title={t('مطابقة وتنبيهات', 'Matching & alerts')}>
        <Setting id="fen-match" icon="sparkles" title={t('المطابقة الذكية', 'Smart Match')} subtitle={t('منتجات من محلات حسب تفضيلاتك', 'Store listings filtered by your preferences')} href={smartMatchPath(d)} />
        <CategoryChoice />
        <Setting id="fen-budget" icon="wallet" title={t('ميزانية المطابقة', 'Match budget')} subtitle={d.matchBudget ? f.money(d.matchBudget) : t('بدون حد أقصى', 'No maximum')} onClick={() => void budget()} />
        <Setting id="fen-radar" icon="radar" title={t('رادار القطع', 'Part Radar')} subtitle={t('احفظ القطعة عشان يوصلك تنبيه بعرض مطابق', 'Watch a part to receive alerts for matching offers')} href="/market/radar" />
        <Setting icon="map" title={t('وضع السفر', 'Travel mode')} href="/settings/discovery?setting=travel-mode" />
      </Group>
      <Group title={t('البحث', 'Search')}>
        <Choice id="search-default" icon="search" title={t('طريقة البحث الافتراضية', 'Default search behavior')} value={d.searchTarget} onChange={(searchTarget) => d.update({ searchTarget })} options={[['request', t('ابدأ طلب قطعة', 'Start a part request')], ['store', t('دوّر في المتجر', 'Search the store')]] as const} />
        <Switch id="search-suggestions" icon="highlight" title={t('اقتراحات البحث', 'Search suggestions')} subtitle={t('اقترح أسماء من دليل قطع الغيار', 'Suggest names from the parts catalog')} value={d.suggestions} onChange={(suggestions) => d.update({ suggestions })} />
        <Switch id="search-history" icon="history" title={t('سجل البحث', 'Search history')} subtitle={t('احفظ عمليات البحث الجديدة على الجهاز ده', 'Remember new searches on this device')} value={d.searchHistory} onChange={(searchHistory) => d.update({ searchHistory })} />
        {d.recentSearches.map((term) => <Setting key={term} icon="history" title={term} href={searchLink(term)} trailing={<Remove label={t('احذف البحث', 'Remove search')} onClick={() => updateDiscovery(d.owner, (c) => ({ recentSearches: c.recentSearches.filter((r) => r !== term) }))} />} />)}
        {d.recentSearches.length > 0 && <Setting icon="delete" title={t('امسح سجل البحث', 'Clear search history')} onClick={() => void clear(t('امسح سجل البحث؟', 'Clear search history?'), () => d.update({ recentSearches: [] }))} />}
      </Group>
      <Group title={t('فلاتر المتجر المحفوظة', 'Saved store searches')}>
        <Setting id="search-saved" icon="bookmark" title={t('احفظ بحث من المتجر', 'Save a search from the store')} href="/market/products" />
        {d.savedSearches.map((s) => <Setting key={searchPath(s)} icon="filter" title={s.query || (s.group ? f.choice(s.group) : t('بحث حسب المنطقة', 'Area search'))} subtitle={[s.group && s.query ? f.choice(s.group) : '', s.area?.replaceAll('-', ' ')].filter(Boolean).join(' · ')} href={searchPath(s)} trailing={<Remove label={t('احذف الفلتر', 'Remove saved search')} onClick={() => saveSearch(d.owner, s, false)} />} />)}
      </Group>
    </SettingsPage>
  );
}
