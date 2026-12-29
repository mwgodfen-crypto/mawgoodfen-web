'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useConfig, useFormat } from '@/app/providers';
import { confirm } from '@/components/dialogs';
import { PhoneInput } from '@/components/fields';
import { Photo, RowsState, useRows } from '@/components/market-ui';
import { BlobImage, PhotoSlots } from '@/components/photo-slots';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Choices, Empty, Field, Input, Loading, Money, Notice, Pill, Query, Select, Textarea, Toggle } from '@/components/ui';
import { type VehicleLink, VehiclePicker, noVehicle } from '@/components/vehicle-picker';
import { cn } from '@/lib/cn';
import { FenError, errorText } from '@/lib/errors';
import { decimalMoney, normalizedPhone, parseMinor, validPhone } from '@/lib/format';
import * as market from '@/lib/market';
import { partGroups } from '@/lib/parts';
import { type Row, flag, id, list, num, photos, txt } from '@/lib/row';
import { ProductCard, groupIcon } from './products';
import { StorePage } from './store';

export function StoreProductsScreen({ store }: { store: string }) {
  const { t } = useFormat();
  return <StorePage store={store} width="wide" title={t('منتجاتي', 'My products')} actions={<ButtonLink href={`/market/store/${store}/product/new`} icon="add">{t('ضيف منتج', 'Add a product')}</ButtonLink>}><Products store={store} /></StorePage>;
}
function Products({ store }: { store: string }) {
  const { t } = useFormat();
  const query = useRows(['store-products', store], (offset) => market.storeProducts(store, offset));
  return (
    <RowsState grid query={query} empty={<Empty icon="bag" title={t('لسه مفيش منتجات', 'No products yet')}>{t('ضيف قطع عندك بسعرها وصورتها، وأي حد محتاجها هيكلمك.', 'Add parts you have with a price and photo, and buyers who need them will contact you.')}</Empty>}>{(rows) => (
      <ul className="stagger grid grid-cols-2 gap-(--gap) md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{rows.map((product) => <li key={id(product)}><ProductCard product={product} href={`/market/store/${store}/product/${id(product)}`} /></li>)}</ul>
    )}</RowsState>
  );
}

export function ProductEditorScreen({ store, product }: { store: string; product?: string }) {
  const { t } = useFormat();
  return <StorePage store={store} back={`/market/store/${store}/products`} title={product ? t('تعديل المنتج', 'Edit product') : t('ضيف منتج', 'Add a product')}><EditorGate store={store} product={product} /></StorePage>;
}
function EditorGate({ store, product }: { store: string; product?: string | undefined }) {
  const { t } = useFormat();
  const config = useConfig();
  const query = useQuery({
    // Read afresh each time: the form copies these values once, when it opens.
    queryKey: ['product-editor', store, product ?? 'new'], gcTime: 0, staleTime: Infinity,
    queryFn: async () => {
      const [settings, record] = await Promise.all([market.storePreferences(store), product ? market.product(product) : null]);
      return { branches: list(settings, 'branches').filter((b) => num(b, 'latitude') !== null && num(b, 'longitude') !== null), record };
    },
  });
  if (!config.loaded) return <Loading />;
  if (!product && !config.productListing) return <Empty icon="pause" title={t('إضافة المنتجات متوقفة مؤقتًا.', 'New product listings are temporarily paused.')} />;
  return (
    <Query query={query}>{({ branches, record }) => branches.length ? <Editor store={store} branches={branches} product={record} /> : (
      <Notice tone="warning" title={t('حدد مكان الفرع الأول', 'Set a branch location first')} action={<ButtonLink href={`/market/store/${store}/settings`} size="sm" variant="outline">{t('إعدادات المحل', 'Store settings')}</ButtonLink>}>{t('المنتج لازم يكون له مكان. حدّد مكان فرع على الخريطة من إعدادات المحل، وبعدين ارجع هنا.', 'Every product needs a location. Pin one of your branches on the map in your store settings, then come back.')}</Notice>
    )}</Query>
  );
}
function Editor({ store, branches, product }: { store: string; branches: Row[]; product: Row | null }) {
  const f = useFormat();
  const { t, n } = f;
  const router = useRouter();
  const queries = useQueryClient();
  const price = num(product, 'price_minor');
  const [form, setForm] = useState({
    title: txt(product, 'title'), price: price === null ? '' : decimalMoney(price), description: txt(product, 'description'), group: txt(product, 'part_group', 'other'), condition: txt(product, 'condition', 'new'),
    originality: txt(product, 'originality', 'original'), branch: num(product, 'branch_position') ?? num(branches[0], 'position') ?? 0, phone: txt(product, 'contact_phone'),
    whatsapp: product ? flag(product, 'whatsapp') : true, publish: product ? txt(product, 'status') === 'active' : true,
  });
  const [car, setCar] = useState({ ...noVehicle, make: txt(product, 'make'), model: txt(product, 'model') });
  const [link, setLink] = useState<VehicleLink | null>(null);
  const [slots, setSlots] = useState(() => market.slotsFor(photos(product)));
  const [stored, setStored] = useState(() => photos(product));
  // Set after the first save, so a second try updates the same product.
  const [productId, setProductId] = useState(id(product) || null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const change = (next: Partial<typeof form>) => setForm((now) => ({ ...now, ...next }));
  const phone = normalizedPhone(form.phone);
  const problems = {
    title: form.title.trim().length < 2 && t('اكتب اسم المنتج.', 'Enter the product name.'),
    price: (parseMinor(form.price) ?? 0) < 1 && t('اكتب سعر صحيح.', 'Enter a valid price.'),
    phone: !validPhone(phone) && t('اكتب رقم موبايل صحيح.', 'Enter a valid mobile number.'),
  };
  const shown = (key: keyof typeof problems) => (tried && problems[key]) || undefined;
  const done = () => { for (const name of ['store-products', 'products', 'product']) void queries.invalidateQueries({ queryKey: [name] }); router.push(`/market/store/${store}/products`); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true); setError(null);
    if (busy || Object.values(problems).some(Boolean)) return;
    if (form.publish && !slots.some(Boolean)) return setError(new FenError('PRODUCT_PHOTO_REQUIRED'));
    const fields = (status: 'hidden' | 'active') => ({
      title: form.title.trim(), description: form.description.trim(), make: car.make.trim(), model: car.model.trim(), part_group: form.group, condition: form.condition, originality: form.originality,
      price_minor: String(parseMinor(form.price)), contact_phone: phone, whatsapp: form.whatsapp, branch_position: form.branch, status,
    });
    setBusy(true);
    try {
      // Saved hidden first, so buyers never see it before its photos are in place.
      const saved = id(await market.saveProduct(store, productId, fields('hidden')));
      setProductId(saved);
      const next = await market.syncPhotos(`product/${saved}`, slots, stored);
      setSlots(next);
      setStored(next.flatMap((slot) => slot?.path ?? []));
      if (form.publish) await market.saveProduct(store, saved, fields('active'));
      toast(form.publish ? t('المنتج ظاهر للمشترين دلوقتي.', 'Your product is now visible to buyers.') : t('اتحفظ ومخفي عن المشترين.', 'Saved and hidden from buyers.'), { tone: 'success' });
      done();
    } catch (failure) { setError(failure); setBusy(false); }
  };
  const remove = async () => {
    if (productId && await confirm({ title: t('تمسح المنتج؟', 'Remove this product?'), message: t('مش هيظهر للمشترين تاني. المحادثات القديمة هتفضل.', 'Buyers will no longer see it. Existing chats stay.'), confirm: t('امسح', 'Remove'), danger: true, icon: 'delete', run: () => market.removeProduct(productId) })) done();
  };
  const cover = slots.find(Boolean);
  const vehicle = [car.make, car.model].filter(Boolean).join(' ');
  const pick = (label: string, value: string, options: readonly string[], onChange: (value: string) => void) => <div><h3 className="mb-2 text-[14.5px]">{label}</h3><Choices label={label} value={value} disabled={busy} options={options.map((v) => [v, f.choice(v)] as const)} onChange={onChange} /></div>;
  return (
    <form noValidate onSubmit={save} className="grid items-start gap-6 lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_380px]">
      <Card className="space-y-5 p-5 sm:p-6">
        <div><h2 className="text-[17px]">{t('صور المنتج', 'Product photos')}</h2><p className="mb-3 text-[14px] text-muted">{n(t('صورة واحدة على الأقل، ولحد 3 صور.', 'At least one photo, up to 3.'))}</p>
          <PhotoSlots slots={slots} busy={busy} onWorking={setPreparing} alt={t('صورة المنتج', 'Product photo')} onError={setError} onAdd={(file) => setSlots((now) => { const at = now.findIndex((slot) => !slot); return now.map((slot, i) => (i === at ? { file } : slot)); })} onRemove={(index) => setSlots((now) => now.map((slot, i) => (i === index ? null : slot)))} />
        </div>
        <Field label={t('اسم المنتج', 'Product name')} error={shown('title')}><Input maxLength={120} disabled={busy} value={form.title} onChange={(e) => change({ title: e.target.value })} /></Field>
        <Field label={t('السعر بالجنيه', 'Price in EGP')} error={shown('price')}><Input icon="payments" inputMode="decimal" disabled={busy} value={form.price} onChange={(e) => change({ price: e.target.value })} /></Field>
        <VehiclePicker ask="model" optional reviewed={false} value={car} link={link} disabled={busy} onChange={(next, nextLink) => { setCar(next); setLink(nextLink); }} />
        {pick(t('نوع القطعة', 'Part type'), form.group, partGroups, (group) => change({ group }))}
        {pick(t('الحالة', 'Condition'), form.condition, ['new', 'used', 'refurbished'], (condition) => change({ condition }))}
        {pick(t('أصلي ولا بديل', 'Original or compatible'), form.originality, ['original', 'compatible'], (originality) => change({ originality }))}
        <Field label={t('وصف', 'Description')} optional hint={n(`${form.description.length} / 1000`)}><Textarea rows={3} maxLength={1000} disabled={busy} value={form.description} onChange={(e) => change({ description: e.target.value })} /></Field>
      </Card>
      <div className="space-y-4">
        <section className="hidden overflow-hidden rounded-card bg-surface shadow-soft lg:block" aria-label={t('شكل المنتج عند المشتري', 'How buyers will see it')}>
          <p className="border-b border-line px-6 py-3.5 text-[14px] font-medium text-muted">{t('كده المشتري هيشوف منتجك', 'How buyers will see it')}</p>
          {cover?.file ? <BlobImage file={cover.file} className="aspect-[4/3] w-full object-cover" /> : <Photo path={cover?.path ?? null} className="aspect-[4/3] w-full" />}
          <div className="space-y-3 p-6">
            <p className={cn('text-[20px] font-bold leading-snug', !form.title.trim() && 'text-muted')}><bdi>{form.title.trim() || t('اسم المنتج', 'Product name')}</bdi></p>
            <Money value={parseMinor(form.price) ?? 0} className="block text-[26px] font-bold" />
            <div className="flex flex-wrap gap-2"><Pill>{f.choice(form.condition)}</Pill><Pill>{f.choice(form.originality)}</Pill><Pill icon={groupIcon(form.group)}>{f.choice(form.group)}</Pill></div>
            {vehicle && <p className="text-[14.5px] text-muted"><bdi>{vehicle}</bdi></p>}
          </div>
        </section>
        <Card className="space-y-4">
          <Field label={t('مكان المنتج', 'Product location')}><Select disabled={busy} value={form.branch} onChange={(e) => change({ branch: Number(e.target.value) })}>{branches.map((b) => <option key={num(b, 'position')} value={num(b, 'position') ?? 0}>{txt(b, 'address')}</option>)}</Select></Field>
          <Field label={t('رقم الموبايل للتواصل', 'Contact mobile number')} error={shown('phone')}><PhoneInput large={false} disabled={busy} value={form.phone} onChange={(phone) => change({ phone })} /></Field>
          <Toggle label={t('الرقم ده عليه واتساب', 'This number has WhatsApp')} checked={form.whatsapp} disabled={busy} onChange={(whatsapp) => change({ whatsapp })} />
          <Toggle label={t('اعرضه للمشترين', 'Show to buyers')} hint={t('لو قفلته، المنتج يتحفظ ومحدش يشوفه.', 'When off, the product is saved but hidden.')} checked={form.publish} disabled={busy} onChange={(publish) => change({ publish })} />
        </Card>
        {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
        {tried && Object.values(problems).some(Boolean) && <Notice tone="danger">{t('راجع الخانات اللي عليها ملاحظة.', 'Check the highlighted fields.')}</Notice>}
        <Button type="submit" size="lg" block icon="check" busy={busy} disabled={preparing}>{t('احفظ المنتج', 'Save product')}</Button>
        {productId && <Button variant="ghost" block icon="delete" className="text-error" disabled={busy} onClick={() => void remove()}>{t('امسح المنتج', 'Remove product')}</Button>}
      </div>
    </form>
  );
}
