'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useFormat } from '@/app/providers';
import { ask, useReport } from '@/components/dialogs';
import { Icon } from '@/components/icon';
import { Gallery, RowsState, useRows } from '@/components/market-ui';
import { BlobImage } from '@/components/photo-slots';
import { Page, Protected } from '@/components/shell';
import { Subject, SubjectLoading } from '@/components/subject';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Empty, Field, Notice, Query, Textarea } from '@/components/ui';
import { cn } from '@/lib/cn';
import { errorText } from '@/lib/errors';
import type { Format } from '@/lib/format';
import { preparePhoto } from '@/lib/images';
import * as interaction from '@/lib/interaction';
import { type Row, flag, id, list, num, txt, when } from '@/lib/row';

const scores = ({ t }: Format): [string, string][] => [
  ['rating', t('التقييم العام', 'Overall rating')], ['accuracy', t('دقة المنتج', 'Product accuracy')], ['communication', t('التواصل', 'Communication')],
  ['price_accuracy', t('دقة السعر', 'Price accuracy')], ['availability', t('القطعة كانت موجودة زي ما المحل قال؟', 'Was the part in stock?')],
];
function StarRow({ value, size = 20 }: { value: number; size?: number }) {
  const { t, n } = useFormat();
  return <span role="img" aria-label={n(t(`${value} من 5`, `${value} out of 5`))} className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name={i <= Math.round(value) ? 'starFill' : 'star'} size={size} className={i <= Math.round(value) ? 'text-[#E09A00]' : 'text-line-strong'} />)}</span>;
}

export function StoreReviewsScreen({ store }: { store: string }) {
  const { t } = useFormat();
  return <Page title={t('تقييمات المحل', 'Store reviews')} back quiet><Protected icon="star"><StoreReviews store={store} /></Protected></Page>;
}
function StoreReviews({ store }: { store: string }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const report = useReport();
  const summary = useQuery({ queryKey: ['store-reviews', store, 'summary'], queryFn: () => interaction.storeReviews(store, 0) });
  const reviews = useRows(['store-reviews', store], async (offset) => list(await interaction.storeReviews(store, offset), 'reviews'));
  const reply = (review: Row) => ask({
    title: t('رد المحل', 'Store reply'), icon: 'reply', confirm: t('ابعت الرد', 'Send reply'), input: { label: t('رد المحل', 'Store reply'), value: txt(review, 'reply'), min: 1, max: 1000, error: t('اكتب الرد الأول.', 'Write the reply first.') },
    run: async (text) => { await interaction.reviewAction(id(review), 'reply', text); await queries.invalidateQueries({ queryKey: ['store-reviews', store] }); },
  });
  return (
    <Query query={summary} loading={<SubjectLoading compact />}>{(stats) => {
      const score = num(stats, 'rating');
      return (
        <div className="space-y-6">
          <Subject compact art="intro-nearby-stores" title={t('رأي اللي اشتروا من المحل', 'What buyers say about this store')} lead={t('كل تقييم هنا من عميل حجز القطعة واستلمها.', 'Every review here is from someone who booked a part and collected it.')}
            figure={score === null ? undefined : { label: n(t(`تقييمات موثقة · ${num(stats, 'review_count') ?? 0}`, `Verified reviews · ${num(stats, 'review_count') ?? 0}`)), value: <span className="flex flex-wrap items-center gap-x-4 gap-y-1"><span className="ltr-text">{n(`${score.toFixed(1)} / 5`)}</span><StarRow value={score} size={24} /></span> }} />
          <div><RowsState query={reviews} empty={<Empty icon="star" title={t('لسه مفيش تقييمات.', 'No reviews yet.')} />}>{(rows) => (
            <ul className="stagger grid items-start gap-(--gap) xl:grid-cols-2">{rows.map((review) => (
              <li key={id(review)}><Card as="article" className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-3"><StarRow value={num(review, 'rating') ?? 0} /><span className="text-[13px] text-muted">{f.dateTime(when(review, 'created_at'))}</span></div>
                <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[13.5px] text-muted">{scores(f).slice(1).map(([key, label]) => <div key={key} className="flex gap-1.5"><dt>{label}</dt><dd className="font-semibold text-text"><span className="ltr-text">{n(`${num(review, key) ?? '—'} / 5`)}</span></dd></div>)}</dl>
                {txt(review, 'comment') && <p dir="auto" className="whitespace-pre-wrap">{txt(review, 'comment')}</p>}
                {txt(review, 'photo_path') && <div className="w-64 max-w-full"><Gallery paths={[txt(review, 'photo_path')]} load={interaction.reviewPhoto} kind="review" alt={t('صورة التقييم', 'Review photo')} /></div>}
                {txt(review, 'reply') && <div className="rounded-control border-s-4 border-primary bg-sunken p-3 text-[14.5px]"><strong className="text-[13px] text-primary">{t('رد المحل', 'Store reply')}</strong><p dir="auto" className="whitespace-pre-wrap">{txt(review, 'reply')}</p></div>}
                <div className="flex gap-1 empty:hidden">
                  {flag(stats, 'merchant') && <Button size="sm" variant="ghost" icon="reply" onClick={() => void reply(review)}>{t('رد', 'Reply')}</Button>}
                  {!flag(review, 'mine') && <Button size="sm" variant="ghost" icon="flag" onClick={async () => { if ((await report((reason) => interaction.reviewAction(id(review), 'report', reason))) !== null) toast(t('البلاغ اتبعت.', 'Report sent.')); }}>{t('بلّغ', 'Report')}</Button>}
                </div>
              </Card></li>
            ))}</ul>
          )}</RowsState></div>
        </div>
      );
    }}</Query>
  );
}

export function WriteReviewScreen({ reservation }: { reservation: string }) {
  const { t } = useFormat();
  return <Page title={t('قيّم المحل', 'Rate the store')} back={`/interaction/reservation/${reservation}`} quiet><Protected icon="star"><WriteReview reservation={reservation} /></Protected></Page>;
}
function WriteReview({ reservation }: { reservation: string }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [photoKey] = useState(() => crypto.randomUUID());
  const booking = useQuery({ queryKey: ['reservation', reservation], queryFn: () => interaction.reservation(reservation), retry: false });
  const [values, setValues] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<unknown>(null);
  const busy = state === 'busy';
  const back = <ButtonLink href={`/interaction/reservation/${reservation}`}>{t('العودة للحجز', 'Back to booking')}</ButtonLink>;
  if (state === 'sent') return <Empty icon="taskDone" title={t('تقييمك اتبعت.', 'Review sent.')} action={back} />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || Object.keys(values).length < 5) return;
    setState('busy'); setError(null);
    try {
      await interaction.submitReview(reservation, values, comment.trim(), photo, photoKey);
      void queries.invalidateQueries({ queryKey: ['reservation-review', reservation] });
      setState('sent');
    } catch (failure) { setError(failure); setState('idle'); }
  };
  const hold = booking.data;
  return (
    <div className="space-y-6">
    {hold ? <Subject compact art="intro-nearby-stores" title={txt(hold, 'store_name')} lead={t('رأيك بيساعد غيرك يختار، وبيساعد المحل يتحسّن.', 'Your review helps others choose and helps the store improve.')} facts={[['box', txt(hold, 'product_name')], ['payments', f.money(num(hold, 'total_minor'))]]} /> : booking.isPending && <SubjectLoading compact bare />}
    <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
    <Card className="p-5 sm:p-7"><h2 className="mb-3 text-[18px]">{t('قيّم من 1 لـ 5', 'Rate from 1 to 5')}</h2>
      {scores(f).map(([key, label]) => (
        <fieldset key={key} disabled={busy} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line py-3 last:border-0 last:pb-0">
          <legend className="float-start text-[15px] font-semibold">{label}</legend>
          <div className="flex">{[1, 2, 3, 4, 5].map((score) => (
            <label key={score} className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-sunken has-focus-visible:ring-3 has-focus-visible:ring-primary/40">
              <input type="radio" name={key} className="sr-only" checked={values[key] === score} aria-label={n(`${score} / 5`)} onChange={() => setValues({ ...values, [key]: score })} />
              <Icon name={score <= (values[key] ?? 0) ? 'starFill' : 'star'} size={26} className={cn(score <= (values[key] ?? 0) ? 'text-[#E09A00]' : 'text-muted')} />
            </label>
          ))}</div>
        </fieldset>
      ))}
    </Card>
    <div className="space-y-4 lg:sticky lg:top-20"><Card className="space-y-5 p-5 sm:p-6">
      <Field label={t('تقييم مكتوب', 'Write a review')} optional hint={n(`${comment.length} / 1000`)}><Textarea maxLength={1000} disabled={busy} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
      {photo ? <div className="space-y-2"><BlobImage file={photo} alt={t('صورة التقييم', 'Review photo')} className="max-h-72 rounded-control object-contain" /><Button variant="ghost" size="sm" icon="delete" disabled={busy} onClick={() => setPhoto(null)}>{t('احذف الصورة', 'Remove photo')}</Button></div>
        : <Button variant="outline" icon="image" disabled={busy} onClick={() => input.current?.click()}>{t('صورة (اختياري)', 'Add a photo (optional)')}</Button>}
      <input ref={input} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; setError(null); if (file) preparePhoto(file).then(setPhoto, setError); }} />
      </Card>
      {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
      <Button type="submit" size="lg" block icon="send" busy={busy} disabled={Object.keys(values).length < 5}>{t('ابعث التقييم', 'Send review')}</Button>
    </div></form>
    </div>
  );
}
