'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { profileKey, useFormat, useProfile, useSession } from '@/app/providers';
import { Icon, type IconName, IconTile, type Tone } from '@/components/icon';
import { Page, Protected, WithDetails, stages } from '@/components/shell';
import { Stage } from '@/components/stage';
import { toast } from '@/components/toast';
import { Block, Button, ButtonLink, Card, Facts, Failure, Field, Group, IconButton, Input, Loading, Notice, Pill, Query, Select, Textarea, Toggle } from '@/components/ui';
import * as account from '@/lib/account';
import { cn } from '@/lib/cn';
import { FenError, errorText } from '@/lib/errors';
import { normalizedPhone, validPhone } from '@/lib/format';
import { fileKind } from '@/lib/images';
import { type Row, child, flag, list, num, txt } from '@/lib/row';
import { characters, degrees, isEmail } from '@/lib/validate';

const fileLimit = 5 * 1024 * 1024;
async function checkFile(file: File, kind: account.ApplicationFile) {
  if (!file.size || file.size > fileLimit) throw new FenError('FILE_SIZE');
  const type = await fileKind(file);
  if (!type || (type === 'application/pdf' && kind !== 'verification')) throw new FenError('FILE_TYPE');
  // The storage rules go by the declared type, so declare what the file really is.
  return new File([file], file.name, { type });
}

export function MerchantScreen() {
  const { t } = useFormat();
  const { active } = useSession();
  const profile = useProfile();
  return (
    <Page title={t('تسجيل المحل', 'Register your store')} back="/profile" width="form">
      <Protected icon="store" title={t('سجّل محلّك', 'Register your store')} message={t('سجّل دخولك عشان تسجّل محلك وتستقبل طلبات.', 'Sign in to register your store and receive requests.')}>
        <Query query={profile}>{(p) => p.deleting ? <Notice tone="warning">{t('بنحذف الحساب.', 'We are deleting your account.')}</Notice>
          : !p.name ? <WithDetails title={t('سجّل محلّك', 'Register your store')}>{null}</WithDetails>
          : active && <Application user={active.id} />}</Query>
      </Protected>
    </Page>
  );
}
function Application({ user }: { user: string }) {
  const { t } = useFormat();
  const application = useQuery({ queryKey: ['application', user], queryFn: account.getApplication, staleTime: 0, refetchOnWindowFocus: false });
  const categories = useQuery({ queryKey: ['categories'], queryFn: account.getCategories });
  if (application.error) return <Failure error={application.error} retry={() => void application.refetch()} />;
  if (application.data === undefined) return <Loading />;
  const row = application.data;
  if (row && !['draft', 'rejected'].includes(txt(row, 'status'))) return <Status row={row} refresh={() => application.refetch()} />;
  return <Query query={categories}>{(rows) => rows.length ? <ApplicationForm key={txt(row, 'updated_at')} row={row} categories={rows} user={user} /> : <Notice tone="warning">{t('تسجيل المحلات مش شغّال دلوقتي.', 'You cannot register a store right now.')}</Notice>}</Query>;
}

function Status({ row, refresh }: { row: Row; refresh?: () => Promise<unknown> }) {
  const { t } = useFormat();
  const queries = useQueryClient();
  const { active } = useSession();
  const [busy, setBusy] = useState(false);
  const status = txt(row, 'status');
  const detail = child(row, 'store_verifications');
  const note = txt(detail, 'review_note');
  const labels: Record<string, [Tone, IconName, string, string]> = {
    verified: ['success', 'verifiedFill', t('موثّق', 'Verified'), t('محلك اتوثّق.', 'Your store is verified.')],
    pending: ['info', 'hourglass', t('بيتراجع', 'In review'), t('بنراجع طلبك.', 'We are checking your store form.')],
    rejected: ['danger', 'cancel', t('مرفوض', 'Rejected'), t('الطلب مرفوض. راجع السبب وعدّل البيانات.', 'We could not approve this form. Check the reason and update your details.')],
    suspended: ['warning', 'pause', t('معلّق', 'Suspended'), t('المحل اتوقف.', 'Your store has been paused.')],
  };
  const [tone, icon, label, text] = labels[status] ?? ['neutral', 'editNote', t('مسودة', 'Draft'), t('المسودة محفوظة.', 'Draft saved.')];
  const files = [['document_path', t('مستند التوثيق', 'Store papers')], ['logo_path', t('شعار المحل', 'Store logo')], ['photo_path', t('صورة المحل', 'Store photo')]] as const;
  return (
    <Card className="space-y-4 lg:p-6">
      <div className="flex flex-wrap items-center gap-3"><IconTile name="store" size={48} /><h2 className="min-w-0 flex-1 text-[20px]">{txt(row, 'name')}</h2><Pill tone={tone} icon={icon}>{label}</Pill></div>
      <p>{text}</p>
      {note && status !== 'rejected' && <Notice>{note}</Notice>}
      {detail && status !== 'rejected' && <Block title={t('ملفات التوثيق', 'Verification files')}><Facts rows={files.map(([key, name]) => [name, txt(detail, key) ? t('الملف اتسلّم', 'Received') : key === 'document_path' ? t('مطلوب للتوثيق', 'Required for verification') : t('ممكن تضيفه لو حابب', 'You can add this if you want')] as const)} /></Block>}
      {refresh && (
        <div className="flex flex-wrap gap-2">
          {status === 'verified' && <ButtonLink href="/account/merchant-mode" icon="store">{t('لوحة المحل', 'Store dashboard')}</ButtonLink>}
          <Button variant="outline" icon="refresh" busy={busy} onClick={() => { setBusy(true); void Promise.all([refresh(), queries.invalidateQueries({ queryKey: profileKey(active?.id) })]).finally(() => setBusy(false)); }}>{t('حدّث الحالة', 'Refresh status')}</Button>
        </div>
      )}
    </Card>
  );
}

const noBranch = { address: '', opening_hours: '', latitude: '', longitude: '' };
function ApplicationForm({ row, categories, user }: { row: Row | null; categories: Row[]; user: string }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const [uploads, setUploads] = useState<Partial<Record<account.ApplicationFile, File>>>({});
  const saved = useRef<Partial<Record<account.ApplicationFile, string>>>({ ...child(row, 'uploaded_files') });
  const [busy, setBusy] = useState<'save' | 'submit' | null>(null);
  const [failure, setFailure] = useState<unknown>(null);

  const text = (max: number, min = 2) => z.string().trim().refine((v) => characters(v) >= min && characters(v) <= max, t('راجع البيانات دي.', 'Check this field.'));
  const coordinates = t('اكتب الإحداثيين بشكل صحيح.', 'Enter both valid coordinates.');
  const branch = z.object({ address: text(300, 3), opening_hours: text(200), latitude: z.string(), longitude: z.string() }).superRefine((v, context) => {
    if (!v.latitude.trim() && !v.longitude.trim()) return;
    if (degrees(v.latitude, 90) === null) context.addIssue({ code: 'custom', path: ['latitude'], message: coordinates });
    if (degrees(v.longitude, 180) === null) context.addIssue({ code: 'custom', path: ['longitude'], message: coordinates });
  });
  const schema = z.object({
    name: text(100), category_id: z.string().min(1, t('اختار فئة.', 'Choose a category.')), specialization: text(160), description: text(1000),
    business_phone: z.string().refine((v) => validPhone(normalizedPhone(v)), t('اكتب رقم صحيح.', 'Enter a valid phone number.')),
    business_email: z.string().trim().refine(isEmail, t('اكتب بريد صحيح.', 'Enter an email like name@example.com.')),
    delivery: z.boolean(), branches: z.array(branch).min(1).max(10),
  });
  const known = txt(row, 'category_id');
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: txt(row, 'name'), category_id: categories.some((c) => c.id === known) ? known : categories.length === 1 ? txt(categories[0], 'id') : '',
      specialization: txt(row, 'specialization'), description: txt(row, 'description'), business_phone: txt(row, 'business_phone'), business_email: txt(row, 'business_email'), delivery: flag(row, 'delivery'),
      branches: list(row, 'store_branches').length
        ? list(row, 'store_branches').toSorted((a, b) => (num(a, 'position') ?? 0) - (num(b, 'position') ?? 0)).map((b) => ({ address: txt(b, 'address'), opening_hours: txt(b, 'opening_hours'), latitude: String(num(b, 'latitude') ?? ''), longitude: String(num(b, 'longitude') ?? '') }))
        : [noBranch],
    },
  });
  const { errors } = form.formState;
  const branches = useFieldArray({ control: form.control, name: 'branches' });
  const disabled = busy !== null;

  const save = (submit: boolean) => form.handleSubmit(async (v) => {
    setFailure(null);
    if (submit && !uploads.verification && !saved.current.verification) return setFailure(new FenError('DOCUMENT_REQUIRED'));
    setBusy(submit ? 'submit' : 'save');
    try {
      const store = await account.saveApplication(
        { name: v.name, category_id: v.category_id, specialization: v.specialization, description: v.description, business_email: v.business_email, business_phone: normalizedPhone(v.business_phone), delivery: v.delivery },
        v.branches.map((b) => ({ address: b.address, opening_hours: b.opening_hours, latitude: degrees(b.latitude, 90), longitude: degrees(b.longitude, 180) })),
      );
      // Each file has a fixed place, so trying again after a failure cannot create duplicates.
      for (const kind of account.applicationFiles) {
        const file = uploads[kind];
        if (!file) continue;
        saved.current[kind] = await account.uploadApplicationFile(store, kind, file);
        setUploads((all) => { const { [kind]: _done, ...rest } = all; return rest; });
      }
      if (submit) {
        await account.submitApplication(saved.current);
        await Promise.all([queries.invalidateQueries({ queryKey: ['application', user] }), queries.invalidateQueries({ queryKey: profileKey(user) })]);
        toast(t('طلبك اتبعت للمراجعة.', 'Your store form was sent for review.'), { tone: 'success' });
        window.scrollTo({ top: 0 });
      } else toast(t('طلب التسجيل اتحفظ.', 'Store form saved.'), { tone: 'success' });
    } catch (error) { setFailure(error); } finally { setBusy(null); }
  })();
  const pick = async (kind: account.ApplicationFile, file: File | undefined) => {
    if (!file) return;
    setFailure(null);
    try { const checked = await checkFile(file, kind); setUploads((all) => ({ ...all, [kind]: checked })); } catch (error) { setFailure(error); }
  };
  const files: [account.ApplicationFile, string, string][] = [['verification', t('ورق توثيق المحل', 'Store papers'), t('مطلوب للتوثيق', 'Required for verification')], ['logo', t('شعار المحل (اختياري)', 'Store logo (optional)'), t('ملف اختياري', 'Optional file')], ['photo', t('صورة المحل (اختياري)', 'Store photo (optional)'), t('ملف اختياري', 'Optional file')]];
  const note = txt(child(row, 'store_verifications'), 'review_note');

  return (
    <form noValidate className="space-y-8" onSubmit={(e) => { e.preventDefault(); void save(true); }}>
      {txt(row, 'status') === 'rejected' && row && <Status row={row} />}
      <Notice tone="brand" icon="info">{t('اكتب بيانات محلك. بنراجع كل طلب قبل ما المحل يبدأ يستقبل طلبات.', 'Add your store details. We check the form before your store gets any requests.')}</Notice>
      <Block title={t('بيانات المحل', 'Store details')}>
        <Card className="grid gap-4 sm:grid-cols-2">
          <Field label={t('اسم المحل', 'Store name')} error={errors.name?.message}><Input icon="store" maxLength={100} disabled={disabled} {...form.register('name')} /></Field>
          <Field label={t('فئة النشاط', 'Business category')} error={errors.category_id?.message}><Select disabled={disabled} {...form.register('category_id')}><option value="">{t('اختار فئة', 'Choose a category')}</option>{categories.map((c) => <option key={txt(c, 'id')} value={txt(c, 'id')}>{t(txt(c, 'name_ar'), txt(c, 'name_en'))}</option>)}</Select></Field>
          <Field className="sm:col-span-2" label={t('التخصص', 'Product specialization')} error={errors.specialization?.message}><Input maxLength={160} disabled={disabled} {...form.register('specialization')} /></Field>
          <Field className="sm:col-span-2" label={t('وصف المحل', 'Business description')} error={errors.description?.message}><Textarea maxLength={1000} disabled={disabled} {...form.register('description')} /></Field>
        </Card>
      </Block>
      <Block title={t('التواصل', 'Contact')}>
        <Card className="grid gap-4 sm:grid-cols-2">
          <Field label={t('رقم المحل', 'Business phone')} error={errors.business_phone?.message}><Input icon="phone" type="tel" dir="ltr" maxLength={24} disabled={disabled} {...form.register('business_phone')} /></Field>
          <Field label={t('بريد المحل', 'Business email')} error={errors.business_email?.message}><Input icon="mail" type="email" dir="ltr" maxLength={254} disabled={disabled} {...form.register('business_email')} /></Field>
        </Card>
      </Block>
      <Block title={t('الفروع', 'Branches')}>
        <div className="space-y-4">
          <Group><div className="px-4 py-1"><Controller control={form.control} name="delivery" render={({ field }) => <Toggle icon="delivery" label={t('المحل بيوفّر توصيل', 'Store offers delivery')} checked={field.value} disabled={disabled} onChange={field.onChange} />} /></div></Group>
          {branches.fields.map((item, i) => {
            const problem = errors.branches?.[i];
            return (
              <Card key={item.id} className="space-y-4">
                <div className="flex min-h-11 items-center justify-between"><h3 className="text-[16px]">{t(`الفرع ${n(i + 1)}`, `Branch ${i + 1}`)}</h3>{i > 0 && <Button variant="ghost" size="sm" icon="delete" disabled={disabled} onClick={() => branches.remove(i)}>{t('احذف الفرع', 'Remove branch')}</Button>}</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('العنوان', 'Address')} error={problem?.address?.message}><Input icon="place" maxLength={300} disabled={disabled} {...form.register(`branches.${i}.address`)} /></Field>
                  <Field label={t('مواعيد العمل', 'Opening hours')} error={problem?.opening_hours?.message}><Input icon="schedule" maxLength={200} disabled={disabled} {...form.register(`branches.${i}.opening_hours`)} /></Field>
                </div>
                <p className="text-[13.5px] text-muted">{t('مكان الفرع على الخريطة لو حابب', 'Store location on the map (optional)')}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('خط العرض', 'Latitude')} error={problem?.latitude?.message}><Input dir="ltr" inputMode="decimal" maxLength={32} disabled={disabled} {...form.register(`branches.${i}.latitude`)} /></Field>
                  <Field label={t('خط الطول', 'Longitude')} error={problem?.longitude?.message}><Input dir="ltr" inputMode="decimal" maxLength={32} disabled={disabled} {...form.register(`branches.${i}.longitude`)} /></Field>
                </div>
              </Card>
            );
          })}
          {branches.fields.length < 10 && <Button variant="outline" icon="addLocation" disabled={disabled} onClick={() => branches.append(noBranch)}>{t('أضف فرع', 'Add a branch')}</Button>}
        </div>
      </Block>
      <Block title={t('ملفات المحل', 'Store files')}>
        <div className="space-y-4">
          <p className="text-[14px] text-muted">{t(n('مستند التحقق مطلوب للإرسال وبيتراجع بشكل خاص. الحد الأقصى 5 ميجابايت لكل ملف.'), 'Add your store papers before sending the form. Only staff who check stores can see them. Each file must be 5 MB or less.')}</p>
          {txt(row, 'status') === 'rejected' && note && <Notice tone="warning" title={t('ملاحظات التوثيق', 'Verification notes')}>{note}</Notice>}
          <div className="grid gap-3 md:grid-cols-3">{files.map(([kind, label, hint]) => <FileBox key={kind} label={label} hint={hint} pdf={kind === 'verification'} file={uploads[kind]} uploaded={Boolean(saved.current[kind])} disabled={disabled} onPick={(file) => void pick(kind, file)} onClear={() => setUploads((all) => { const { [kind]: _gone, ...rest } = all; return rest; })} />)}</div>
        </div>
      </Block>
      {failure != null && <Notice tone="danger">{errorText(f, failure)}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" icon="send" busy={busy === 'submit'} disabled={disabled}>{t('ابعث للمراجعة', 'Send for review')}</Button>
        <Button size="lg" variant="outline" icon="bookmark" busy={busy === 'save'} disabled={disabled} onClick={() => void save(false)}>{t('احفظ كمسودة', 'Save as draft')}</Button>
      </div>
    </form>
  );
}
function FileBox({ label, hint, pdf, file, uploaded, disabled, onPick, onClear }: { label: string; hint: string; pdf: boolean; file: File | undefined; uploaded: boolean; disabled: boolean; onPick: (file: File | undefined) => void; onClear: () => void }) {
  const { t } = useFormat();
  const ready = file || uploaded;
  return (
    <div className="relative">
      <label className={cn('flex h-full min-h-40 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed p-4 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-primary', ready ? 'border-success/50 bg-success-bg' : 'border-line-strong bg-surface hover:bg-sunken', disabled && 'pointer-events-none opacity-60')}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!disabled) onPick(e.dataTransfer.files[0]); }}>
        <Icon name={ready ? 'checkCircle' : 'attach'} size={22} className={ready ? 'text-success' : 'text-primary'} />
        <span className="font-semibold">{label}</span>
        <span className="max-w-full text-[13px] text-muted [overflow-wrap:anywhere]">{file ? <><bdi>{file.name}</bdi> · {t('جاهز للرفع', 'Ready to upload')}</> : uploaded ? t('الملف اترفع', 'File uploaded') : hint}</span>
        <span className="text-[12.5px] text-muted">{pdf ? t('PNG أو JPG أو PDF', 'PNG, JPG or PDF') : t('PNG أو JPG', 'PNG or JPG')}</span>
        <input type="file" className="sr-only" disabled={disabled} accept={pdf ? 'image/png,image/jpeg,application/pdf' : 'image/png,image/jpeg'} onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {file && <IconButton name="close" size={15} label={t('شيل الملف', 'Remove file')} disabled={disabled} onClick={onClear} className="absolute end-1 top-1" />}
    </div>
  );
}

export function MerchantModeScreen() {
  const { t } = useFormat();
  const router = useRouter();
  const profile = useProfile();
  const store = profile.data?.deleting === false ? profile.data.stores[0]?.id : undefined;
  useEffect(() => { if (store) router.replace(`/market/store/${store}`); }, [store, router]);
  return (
    <Page title={t('وضع التاجر', 'Selling mode')} back="/profile">
      <Protected icon="store">
        {store ? <Loading /> : <Query query={profile}>{() => (
          <Stage art="onboarding-stores" title={t('بيع على موجود فين', 'Sell on Mawgood Fen')} text={t('محتاج محل موثّق الأول. سجّل محلك وارفع مستنداته، ولما نوثّقه لوحة المحل بتفتح هنا.', 'You need a verified store first. Register it and upload its documents. Once we verify it, your store dashboard opens here.')} points={stages.store!(t)[1]}
            actions={<><ButtonLink href="/account/merchant" size="lg" icon="addStore">{t('سجّل محلّك ووثّقه', 'Register or verify your store')}</ButtonLink><ButtonLink href="/profile" variant="navy" size="lg">{t('ارجع لوضع العميل', 'Back to buying')}</ButtonLink></>} />
        )}</Query>}
      </Protected>
    </Page>
  );
}
