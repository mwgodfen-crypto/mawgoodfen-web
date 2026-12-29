'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useFormat } from '@/app/providers';
import { IconTile, type Tone } from '@/components/icon';
import { Page, Protected, WithDetails } from '@/components/shell';
import { toast } from '@/components/toast';
import { Button, Card, Empty, Field, Group, IconButton, Input, Notice, Pill, Query, RowLink, Textarea } from '@/components/ui';
import { cn } from '@/lib/cn';
import { env } from '@/lib/env';
import { errorText } from '@/lib/errors';
import type { Format } from '@/lib/format';
import * as interaction from '@/lib/interaction';
import { flag, id, list, num, txt, when } from '@/lib/row';

const statusOf = ({ t }: Format, status: string): [string, Tone] => (status === 'resolved' ? [t('المشكلة اتحلّت', 'Resolved'), 'success'] : status === 'waiting' ? [t('بانتظار ردك', 'Waiting for you'), 'warning'] : [t('مفتوح', 'Open'), 'info']);
const pageLength = 30;

export function SupportScreen() {
  const { t } = useFormat();
  return <Page title={t('المساعدة والدعم', 'Help and support')} lead={t('لو عندك مشكلة أو سؤال، افتح طلب دعم وهنرد عليك.', 'Have a problem or question? Open a ticket and we will reply.')}><Protected icon="support" message={t('سجّل دخولك عشان تكلّم فريق الدعم.', 'Sign in to contact the support team.')}><WithDetails icon="support" title={t('كلّم فريق الدعم', 'Talk to the support team')}><Support /></WithDetails></Protected></Page>;
}
function Support() {
  const f = useFormat();
  const { t } = f;
  const topic = useSearchParams().get('topic');
  const prefilled = topic === 'report' ? t('إبلاغ عن مشكلة', 'Report a problem') : topic === 'feedback' ? t('اقتراح لموجود فين', 'Mawgood Fen feedback') : '';
  const query = useQuery({ queryKey: ['support'], queryFn: interaction.supportHome });
  const [open, setOpen] = useState(prefilled !== '');
  return (
    <Query query={query}>{(home) => {
      const tickets = list(home, 'tickets');
      const accepting = flag(home, 'accepting');
      const start = accepting && !open && <Button icon="addComment" size="lg" block onClick={() => setOpen(true)}>{t('طلب دعم جديد', 'New support ticket')}</Button>;
      return (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4 empty:hidden lg:sticky lg:top-20 lg:order-1">
          {tickets.length > 0 && start}
          {txt(home, 'hours') && <Notice icon="schedule">{t(txt(home, 'hours_ar') || txt(home, 'hours'), txt(home, 'hours'))}</Notice>}
          {flag(home, 'suspended') && <Notice tone="warning">{t('حسابك موقوف من الطلبات. تقدر تكلم الدعم من هنا.', 'Your account cannot place orders right now. You can contact support here.')}</Notice>}
          {!accepting && <Notice tone="warning">{t('فتح طلبات جديدة متوقف مؤقتًا.', 'New support tickets are temporarily paused.')}</Notice>}
          </div>
          <div className="space-y-6">
          {open && accepting && <TicketForm subject={prefilled} onClose={() => setOpen(false)} />}
          {tickets.length ? (
              <Group title={t('طلبات الدعم', 'Support tickets')}>{tickets.map((ticket) => {
                const [label, tone] = statusOf(f, txt(ticket, 'status'));
                return <RowLink key={id(ticket)} icon="support" href={`/interaction/support/${id(ticket)}`} title={<bdi>{txt(ticket, 'subject')}</bdi>} subtitle={f.dateTime(when(ticket, 'updated_at'))} trailing={<Pill tone={tone}>{label}</Pill>} />;
              })}</Group>
          ) : !open && <Empty icon="support" title={t('مفيش طلبات دعم حتى الآن.', 'No support tickets yet.')} action={start}>{t('اكتب مشكلتك وهنرد عليك في نفس الطلب.', 'Write your problem and we will reply on the same ticket.')}</Empty>}
          </div>
        </div>
      );
    }}</Query>
  );
}
const tooShort = ({ t, n }: Format, value: string, minimum: number) => (value.trim().length < minimum ? n(t(`اكتب ${minimum} حروف على الأقل.`, `Enter at least ${minimum} characters.`)) : undefined);
function TicketForm({ subject: initial, onClose }: { subject: string; onClose: () => void }) {
  const f = useFormat();
  const { t } = f;
  const router = useRouter();
  const queries = useQueryClient();
  const [key] = useState(() => crypto.randomUUID());
  const [subject, setSubject] = useState(initial);
  const [body, setBody] = useState('');
  const [diagnostics, setDiagnostics] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [first, second] = [tooShort(f, subject, 5), tooShort(f, body, 2)];
  const addDiagnostics = () => {
    const browser = /(Edg|OPR|Firefox|Chrome|Version)\/([\d]+)/.exec(navigator.userAgent);
    const name = browser ? `${{ Edg: 'Edge', OPR: 'Opera', Version: 'Safari' }[browser[1]!] ?? browser[1]} ${browser[2]}` : 'web';
    const report = t(`بيانات التشخيص: الموقع إصدار ${env.version}، المتصفح ${name}`, `Diagnostics: website version ${env.version}, browser ${name}`);
    const next = body.trim() ? `${body.trimEnd()}\n\n${report}` : report;
    if (next.length > 2000) return toast(t('تعذّر إضافة بيانات التشخيص.', 'Could not add diagnostics.'), { tone: 'danger' });
    setBody(next); setDiagnostics(true);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (busy || first || second) return;
    setBusy(true); setError(null);
    try {
      const ticket = await interaction.openTicket(key, subject.trim(), body.trim());
      void queries.invalidateQueries({ queryKey: ['support'] });
      onClose();
      router.push(`/interaction/support/${ticket}`);
    } catch (failure) { setError(failure); setBusy(false); }
  };
  return (
    <form noValidate onSubmit={submit}><Card className="space-y-4 p-5">
      <h2 className="text-[18px]">{t('طلب دعم جديد', 'New support ticket')}</h2>
      <Field label={t('الموضوع', 'Subject')} error={tried && first}><Input maxLength={120} disabled={busy} value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
      <Field label={t('الرسالة', 'Message')} error={tried && second}><Textarea maxLength={2000} rows={5} disabled={busy} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
      <Button variant="ghost" size="sm" icon="devices" disabled={busy || diagnostics} onClick={addDiagnostics}>{t('أضف إصدار الموقع والمتصفح للرسالة', 'Add website version and browser to the message')}</Button>
      {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
      <div className="flex gap-2"><Button type="submit" icon="send" busy={busy}>{t('ابعث الطلب', 'Send ticket')}</Button><Button variant="outline" disabled={busy} onClick={onClose}>{t('إلغاء', 'Cancel')}</Button></div>
    </Card></form>
  );
}

export function SupportThreadScreen({ ticket }: { ticket: string }) {
  const { t } = useFormat();
  return <Page title={t('طلب الدعم', 'Support ticket')} back="/interaction/support" width="form"><Protected icon="support"><Conversation ticket={ticket} /></Protected></Page>;
}
function Conversation({ ticket: ticketId }: { ticket: string }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const [before, setBefore] = useState<number | null>(null);
  const query = useQuery({ queryKey: ['support', ticketId, before], queryFn: () => interaction.supportThread(ticketId, before) });
  const [body, setBody] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const short = tooShort(f, body, 2);
  const reply = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (busy || short) return;
    setBusy(true); setError(null);
    try { await interaction.replyTicket(ticketId, body.trim()); setBody(''); setTried(false); await queries.invalidateQueries({ queryKey: ['support'] }); } catch (failure) { setError(failure); } finally { setBusy(false); }
  };
  return (
    <Query query={query}>{(ticket) => {
      const messages = list(ticket, 'messages');
      const [label, tone] = statusOf(f, txt(ticket, 'status'));
      return (
        <div className="space-y-4">
          <Card className="flex items-center gap-3"><IconTile name="support" size={44} /><div className="min-w-0 flex-1"><h2 className="text-[17px]"><bdi>{txt(ticket, 'subject')}</bdi></h2><Pill tone={tone} className="mt-1">{label}</Pill></div>
            <IconButton name="refresh" label={t('أحدث الرسائل', 'Latest messages')} disabled={busy || query.isFetching} onClick={() => (before === null ? void query.refetch() : setBefore(null))} /></Card>
          {messages.length === pageLength && <div className="text-center"><Button variant="ghost" size="sm" onClick={() => setBefore(num(messages.at(-1), 'id'))}>{t('رسائل أقدم', 'Older messages')}</Button></div>}
          <ol className="space-y-3">{[...messages].reverse().map((message) => {
            const staff = flag(message, 'from_staff');
            return (
              <li key={num(message, 'id')} className={cn('flex items-start gap-3', !staff && 'flex-row-reverse')}>
                <IconTile name={staff ? 'support' : 'person'} size={38} {...(!staff && { tone: 'neutral' as const })} />
                <div className={cn('max-w-[80%] rounded-card border p-3.5', staff ? 'border-line bg-surface' : 'border-transparent bg-accent-soft')}><p className="text-[13px] text-muted"><strong className="text-text">{staff ? t('الدعم', 'Support') : t('أنت', 'You')}</strong> · {f.dateTime(when(message, 'created_at'))}</p><p dir="auto" className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{txt(message, 'body')}</p></div>
              </li>
            );
          })}</ol>
          {txt(ticket, 'status') !== 'resolved' && before === null && (
            <form noValidate onSubmit={reply}><Card className="space-y-3">
              <Field label={t('ردك', 'Your reply')} error={tried && short}><Textarea maxLength={2000} disabled={busy} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
              {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
              <Button type="submit" icon="send" busy={busy}>{t('ابعث الرد', 'Send reply')}</Button>
            </Card></form>
          )}
        </div>
      );
    }}</Query>
  );
}
