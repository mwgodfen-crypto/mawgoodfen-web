'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from '@/components/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { Avatar } from '@/components/brand';
import { Dialog, confirm, useReport } from '@/components/dialogs';
import { Icon, type IconName, IconTile } from '@/components/icon';
import { Gallery, More, useRows } from '@/components/market-ui';
import { Menu } from '@/components/menu';
import { directionsLink } from '@/components/share';
import { Shot } from '@/components/brand';
import { chatPoints, Page, Protected } from '@/components/shell';
import { toast } from '@/components/toast';
import { Badge, Button, ButtonLink, Chip, Empty, Failure, Field, IconButton, IconLink, Input, Money, Notice, Pill, Skeleton, Spinner, StatusPill, bookingTone } from '@/components/ui';
import { cn } from '@/lib/cn';
import { errorCode, errorText } from '@/lib/errors';
import type { Format } from '@/lib/format';
import { preparePhoto } from '@/lib/images';
import * as interaction from '@/lib/interaction';
import { type Row, child, flag, id, num, txt, when } from '@/lib/row';
import { watch } from '@/lib/supabase';
import { degrees } from '@/lib/validate';

/** A reply quotes its message on a first line that starts with "> ". */
export function splitQuote(body: string): [string | null, string] {
  const end = body.indexOf('\n');
  return body.startsWith('> ') && end > 0 ? [body.slice(2, end).trim(), body.slice(end + 1)] : [null, body];
}
const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
/** Whole days since the date, by the calendar and not by 24 hours. */
export const daysAgo = (date: Date) => Math.round((dayStart(new Date()) - dayStart(date)) / 86_400_000);

export function MessagesScreen({ room }: { room?: string }) {
  const { t } = useFormat();
  const { ready, active } = useSession();
  const guest = ready && !active;
  return (
    <Page title={t('الرسائل', 'Messages')} full={!guest} bare={!guest} width="wide">
      <Protected icon="chat" title={t('محادثاتك مع المحلات', 'Your chats with stores')} message={t('سجّل دخولك عشان تكلّم المحلات وتتابع ردودهم.', 'Sign in to message stores and follow their replies.')}>
        <div className="grid min-h-0 flex-1 lg:grid-cols-[360px_1fr] lg:border-x lg:border-line">
          <Inbox current={room ?? null} className={room ? 'hidden lg:flex' : 'flex'} />
          {room ? <Thread key={room} room={room} /> : (
            <NoRoom />
          )}
        </div>
      </Protected>
    </Page>
  );
}

/** Beside the list while no conversation is open. */
function NoRoom() {
  const { t } = useFormat();
  const query = useRows(['chats'], interaction.chats);
  const none = query.rows?.length === 0;
  return (
    <div className="night relative isolate hidden min-h-0 flex-col justify-end overflow-y-auto bg-[#0a0d18] lg:flex">
      <Shot art="intro-compare-parts" className="absolute inset-x-0 top-0 -z-10 h-[72%] [mask-image:linear-gradient(to_top,transparent,#000_55%)]!" />
      <div className="step-rows p-10 xl:p-14">
        <h2 className="text-[34px]">{none ? t('محادثاتك هتبدأ من هنا', 'Your chats will start here') : t('اختار محادثة', 'Choose a conversation')}</h2>
        <p className="mt-2 text-[17px] text-muted">{none ? t('افتح عرض على طلبك وابعت أول رسالة للمحل.', 'Open an offer on your request and send the store a first message.') : t('الرسائل هتظهر هنا.', 'Its messages will show here.')}</p>
        {none && <div className="mt-6 flex flex-wrap gap-2.5"><ButtonLink href="/requests" icon="box">{t('طلباتي', 'My requests')}</ButtonLink><ButtonLink href="/interaction/support" variant="outline" icon="support">{t('كلّم الدعم', 'Contact support')}</ButtonLink></div>}
        <ul className="mt-9 grid gap-x-8 gap-y-3.5 border-t border-line pt-6 xl:grid-cols-3">{chatPoints(t).map(([icon, text]) => <li key={icon} className="flex items-center gap-3 text-[14.5px] font-medium"><Icon name={icon} size={20} className="text-sky" />{text}</li>)}</ul>
      </div>
    </div>
  );
}

// The list ------------------------------------------------------------------------------------
function Inbox({ current, className }: { current: string | null; className?: string }) {
  const { t } = useFormat();
  const queries = useQueryClient();
  const query = useRows(['chats'], interaction.chats);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const stop = watch([{ table: 'conversations' }], () => {
      clearTimeout(timer);
      timer = setTimeout(() => void queries.invalidateQueries({ queryKey: ['chats'] }), 200);
    });
    return () => { clearTimeout(timer); stop(); };
  }, [queries]);
  return (
    <section aria-label={t('المحادثات', 'Conversations')} className={cn('min-h-0 flex-col bg-surface', className)}>
      <h2 className="flex-none px-5 pb-3 pt-5 text-[22px]">{t('الرسائل', 'Messages')}</h2>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-26 lg:pb-4">
        {query.isPending ? <div role="status" className="space-y-2 px-2"><span className="sr-only">{t('بنحمّل', 'Loading')}</span>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-19" />)}</div>
          : !query.rows ? <Failure error={query.error} retry={() => void query.refetch()} />
          : <>
              {query.rows.length ? <ul className="space-y-0.5">{query.rows.map((room) => <li key={id(room)}><Conversation room={room} current={id(room) === current} /></li>)}</ul>
                : <p className="px-4 py-6 text-center text-muted">{t('مفيش محادثات لسه. افتح عرض علشان تبدأ محادثة.', 'No conversations yet. Open an offer to start a chat.')}</p>}
              <More query={query} />
              {query.rows.length < 3 && <HowItWorks className={current ? undefined : 'lg:hidden'} />}
            </>}
      </div>
    </section>
  );
}
function HowItWorks({ className }: { className?: string | undefined }) {
  const { t } = useFormat();
  return (
    <div className={cn('mx-2 mt-4 rounded-card border border-line p-4', className)}>
      <h3 className="text-[15px]">{t('إزاي المحادثات بتشتغل', 'How chats work')}</h3>
      <ul className="mt-3 space-y-3">{chatPoints(t).map(([icon, text]) => <li key={icon} className="flex items-center gap-3 text-[14px]"><IconTile name={icon} size={34} />{text}</li>)}</ul>
      <div className="mt-4 flex flex-wrap gap-2"><ButtonLink href="/requests" size="sm" variant="tonal" end="arrowForward">{t('طلباتي', 'My requests')}</ButtonLink><ButtonLink href="/interaction/support" size="sm" variant="ghost" icon="support">{t('كلّم الدعم', 'Contact support')}</ButtonLink></div>
    </div>
  );
}
function preview(f: Format, last: Row | null): [IconName | null, string] {
  const { t } = f;
  if (!last) return [null, t('ابدأ المحادثة', 'Start the chat')];
  switch (txt(last, 'kind')) {
    case 'image': return ['image', t('صورة', 'Photo')];
    case 'location': return ['place', t('موقع', 'Location')];
    case 'reservation': return ['event', t('حجز القطعة', 'Part reservation')];
    default: return [null, splitQuote(txt(last, 'body').trim())[1].trim().replace(/\s+/g, ' ')];
  }
}
function Conversation({ room, current }: { room: Row; current: boolean }) {
  const f = useFormat();
  const { t, n } = f;
  const queries = useQueryClient();
  const customer = flag(room, 'customer');
  const name = customer ? txt(room, 'store_name') : t('العميل', 'Customer');
  const unread = num(room, 'unread') ?? 0;
  const muted = flag(room, 'muted');
  const last = child(room, 'last_message');
  const at = when(last, 'at') ?? when(room, 'updated_at');
  const typing = flag(room, 'typing');
  const [icon, text] = preview(f, last);
  const age = at ? daysAgo(at) : 0;
  const stamp = !at ? '' : age <= 0 ? f.time(at) : age === 1 ? t('امبارح', 'Yesterday') : at.getFullYear() === new Date().getFullYear() ? n(new Intl.DateTimeFormat(`${f.arabic ? 'ar-EG' : 'en-GB'}-u-nu-latn`, { day: 'numeric', month: 'short' }).format(at)) : f.date(at);
  const mute = async () => {
    try {
      await interaction.chatAction(id(room), 'mute', { value: !muted });
      toast(muted ? t('التنبيهات رجعت', 'Notifications back on') : t(`كتمت تنبيهات ${name}`, `Muted ${name}`));
      void queries.invalidateQueries({ queryKey: ['chats'] });
    } catch { toast(t('مقدرناش نغيّرها. جرّب تاني.', 'Could not change it. Try again.'), { tone: 'danger' }); }
  };
  return (
    <div className={cn('group relative flex items-center gap-3 rounded-control p-3 transition-colors', current ? 'bg-accent-soft' : 'hover:bg-sunken')}>
      {customer ? <Avatar name={name} size={48} /> : <span className="grid size-12 flex-none place-items-center rounded-full bg-raised text-muted"><Icon name="person" size={22} /></span>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Link href={`/interaction/chat/${id(room)}`} aria-current={current ? 'page' : undefined} className={cn('min-w-0 truncate text-[15px] after:absolute after:inset-0 after:rounded-control', unread ? 'font-bold' : 'font-semibold')}><bdi>{name}</bdi></Link>
          {customer && flag(room, 'verified') && <Icon name="verifiedFill" size={14} className="flex-none text-primary" label={t('محل متوثّق', 'Verified store')} />}
          {muted && <Icon name="bellOff" size={13} className="flex-none text-muted" label={t('مكتومة', 'Muted')} />}
          <span className="ms-auto flex-none text-[12px] text-muted">{stamp}</span>
        </div>
        {txt(room, 'title') && <p className="truncate text-[13px] font-medium text-muted"><bdi>{txt(room, 'title')}</bdi></p>}
        <div className={cn('flex items-center gap-1.5 text-[13.5px]', typing ? 'text-primary' : unread ? 'font-semibold' : 'text-muted')}>
          {!typing && flag(last, 'mine') && <Icon name="check" size={14} />}
          {!typing && icon && <Icon name={icon} size={14} />}
          <span className="min-w-0 flex-1 truncate"><bdi>{typing ? t('بيكتب…', 'Typing…') : text}</bdi></span>
          <Badge value={unread} className="bg-accent-fill" />
        </div>
      </div>
      <IconButton name={muted ? 'notification' : 'bellOff'} label={muted ? t(`شغّل تنبيهات ${name}`, `Unmute ${name}`) : t(`اكتم ${name}`, `Mute ${name}`)} onClick={() => void mute()} className="z-10 hidden bg-surface shadow-soft group-focus-within:grid group-hover:grid" />
    </div>
  );
}

// One conversation ----------------------------------------------------------------------------
type Outgoing = { key: string; at: Date; kind: 'text' | 'location' | 'image'; typed?: string; body?: string; data?: Row; image?: Blob };
const pageLength = 40;
const buyerReplies: [string, string][] = [
  ['القطعة لسه متاحة؟', 'Is the part still available?'], ['ممكن صورة للقطعة؟', 'Can you share a photo of the part?'], ['أصلي ولا بديل؟', 'Is it original or compatible?'],
  ['فيه ضمان؟', 'Does it come with a warranty?'], ['ممكن توصيل؟', 'Can you deliver?'],
];
const sellerReplies: [string, string][] = [
  ['متاحة، أصلي وبضمان ٣ شهور.', 'Available, original, 3-month warranty.'], ['متاحة عندنا، تقدر تعدّي تستلمها النهارده.', 'In stock, you can pick it up today.'],
  ['ممكن رقم القطعة؟', 'Can you share the part number?'], ['ابعتلي رقم الشاسيه عشان أتأكد إنها مظبوطة.', 'Send me the VIN so I can check it fits.'], ['للأسف مش متاحة دلوقتي.', 'Sorry, it is not available right now.'],
];

function Thread({ room: roomId }: { room: string }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: ['chat', roomId], refetchInterval: 6000, staleTime: 0,
    queryFn: async () => { const [room, latest] = await Promise.all([interaction.chatDetails(roomId), interaction.messages(roomId)]); return { room, latest }; },
  });
  const refetch = query.refetch;
  // Every message seen so far, kept by its number: older pages, and what the polls bring.
  const [kept, setKept] = useState<Row[]>([]);
  // Only what arrives while the conversation is open moves in.
  const [opened] = useState(() => Date.now());
  const [more, setMore] = useState<boolean | null>(null);
  const [older, setOlder] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState<Outgoing | null>(null);
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<Row | null>(null);
  const [text, setText] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const typedAt = useRef(0);
  const latest = query.data?.latest;
  const [merged, setMerged] = useState(latest);
  if (latest && latest !== merged) {
    setMerged(latest);
    setKept((now) => merge(now, latest));
    if (more === null) setMore(latest.length === pageLength);
  }
  const room = query.data?.room;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const stop = watch([{ table: 'messages', column: 'conversation_id', value: roomId }, { table: 'chat_typing', column: 'conversation_id', value: roomId }], () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refetch(), 220);
    });
    return () => { clearTimeout(timer); stop(); };
  }, [roomId, refetch]);
  const newest = num(latest?.[0], 'sequence');
  const unread = num(room, 'unread') ?? 0;
  useEffect(() => {
    if (newest === null || unread < 1) return;
    interaction.chatAction(roomId, 'read', { read: newest }).then(() => {
      void queries.invalidateQueries({ queryKey: ['chats'] });
      void queries.invalidateQueries({ queryKey: ['badge', 'chats'] });
    }, () => {});
  }, [newest, unread, roomId, queries]);

  const toLatest = () => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
  const send = useCallback(async (outgoing: Outgoing) => {
    setSending(true); setPending(outgoing); setError(null);
    toLatest();
    try {
      if (outgoing.kind === 'image') await interaction.sendPhoto(roomId, outgoing.key, outgoing.image!);
      else await interaction.sendMessage(roomId, outgoing.key, outgoing.kind, outgoing.body ?? null, outgoing.data);
      // Fetch the real message first so the bubble never blinks out.
      await refetch();
      setPending(null);
      void queries.invalidateQueries({ queryKey: ['chats'] });
    } catch (e) { setError(e); } finally { setSending(false); }
  }, [roomId, refetch, queries]);
  const compose = (kind: Outgoing['kind'], rest: Partial<Outgoing>): Outgoing => ({ key: crypto.randomUUID(), at: new Date(), kind, ...rest });

  if (!room || errorCode(query.error) === 'MARKET_FORBIDDEN') {
    return <section className="flex min-h-0 flex-col border-s border-line"><div className="p-3 lg:hidden"><IconLink href="/messages" name="back" label={t('الرسائل', 'Messages')} /></div>
      {query.error ? <Failure error={query.error} retry={() => void refetch()} /> : <div role="status" className="space-y-3 p-5"><span className="sr-only">{t('بنحمّل', 'Loading')}</span>{[60, 45, 70, 40].map((w, i) => <Skeleton key={w} className={cn('h-14', i % 2 && 'ms-auto')} {...{ style: { width: `${w}%` } }} />)}</div>}</section>;
  }
  const customer = flag(room, 'customer');
  const blocked = flag(room, 'blocked');
  const writable = !blocked && !sending && !pending;
  const replies = customer ? buyerReplies : sellerReplies;
  const loadOlder = async () => {
    const first = num(kept[0], 'sequence');
    if (older || first === null) return;
    setOlder(true);
    try { const page = await interaction.messages(roomId, first); setKept((now) => merge(now, page)); setMore(page.length === pageLength); } catch (e) { setError(e); } finally { setOlder(false); }
  };
  const quoteOf = (message: Row) => {
    if (txt(message, 'kind') === 'image') return t('📷 صورة', '📷 Photo');
    const body = splitQuote(txt(message, 'body'))[1].replaceAll('\n', ' ');
    return body.length > 80 ? `${body.slice(0, 80)}…` : body;
  };
  const type = (value: string) => {
    setText(value);
    if (!value.trim() || blocked || Date.now() - typedAt.current < 3000) return;
    typedAt.current = Date.now();
    interaction.chatAction(roomId, 'typing').catch(() => {});
  };
  const sendText = () => {
    const typed = text.trim();
    if (!writable || !typed) return;
    const body = replyTo ? `> ${quoteOf(replyTo)}\n${typed}` : typed;
    // The bubble shows at once, so the box empties at once too.
    setText(''); setReplyTo(null);
    void send(compose('text', { typed, body: body.slice(0, 2000) }));
  };
  const useReply = (reply: string) => { type(reply); box.current?.focus(); };
  const rows: (Row & { state?: 'pending' | 'failed' })[] = pending?.kind === 'text'
    ? [...kept, { id: `pending-${pending.key}`, kind: 'text', body: pending.body, mine: true, created_at: pending.at.toISOString(), state: sending ? 'pending' : 'failed' }] : kept;
  return (
    <section aria-label={t('المحادثة', 'Conversation')} className="flex min-h-0 min-w-0 flex-col border-s border-line">
      <ThreadHeader room={room} onError={setError} onChanged={() => { void refetch(); void queries.invalidateQueries({ queryKey: ['chats'] }); }} />
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
        {rows.length ? (
          <div className="mx-auto w-full max-w-4xl px-4 py-4 lg:px-6">
            {more && <div className="mb-3 text-center"><Button size="sm" variant="ghost" busy={older} onClick={() => void loadOlder()}>{t('رسائل أقدم', 'Older messages')}</Button></div>}
            <ol aria-label={t('الرسائل', 'Messages')} aria-live="polite" aria-relevant="additions" className="space-y-1.5">
              {rows.map((message, i) => {
                const [at, before] = [when(message, 'created_at'), when(rows[i - 1], 'created_at')];
                return (
                  <li key={id(message) || i} className={message.state || (!flag(message, 'mine') && (at?.getTime() ?? 0) > opened) ? 'enter' : undefined}>
                    {at && (!before || dayStart(at) !== dayStart(before)) && <p className="mx-auto my-3 w-fit rounded-full bg-raised px-3.5 py-1 text-[12.5px] font-medium text-muted">{daysAgo(at) <= 0 ? t('النهارده', 'Today') : daysAgo(at) === 1 ? t('امبارح', 'Yesterday') : f.date(at, true)}</p>}
                    <Bubble message={message} onReply={writable && num(message, 'sequence') !== null && ['text', 'image'].includes(txt(message, 'kind')) ? () => { setReplyTo(message); box.current?.focus(); } : undefined} />
                  </li>
                );
              })}
            </ol>
            {flag(room, 'typing') && !blocked && <p role="status" className="mt-2 flex w-fit items-center gap-1 rounded-card bg-raised px-4 py-3.5"><span className="sr-only">{t('بيكتب…', 'Typing…')}</span>{[0, 1, 2].map((i) => <span key={i} aria-hidden className="size-1.5 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 0.15}s` }} />)}</p>}
          </div>
        ) : (
          <div className="my-auto"><Empty icon="forum" title={t('قول أهلاً', 'Say hello')} action={writable && replies.slice(0, 3).map(([ar, en]) => <Chip key={en} onClick={() => useReply(t(ar, en))}>{t(ar, en)}</Chip>)}>{t('ابدأ المحادثة برسالة.', 'Start the conversation with a message.')}</Empty></div>
        )}
      </div>
      <div className="flex-none border-t border-line bg-surface">
        <div className="mx-auto max-w-4xl space-y-2 px-3 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))] lg:px-6">
          {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
          {pending && !sending && (
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" icon="refresh" onClick={() => void send(pending)}>{t('أعد إرسال الرسالة', 'Retry message')}</Button>
              <Button size="sm" variant="ghost" onClick={() => { if (pending.typed && !text) setText(pending.typed); setPending(null); setError(null); }}>{t('تجاهل المحاولة', 'Dismiss')}</Button></div>
          )}
          {blocked ? <Notice icon="block" tone="neutral">{t('المحادثة مقفولة.', 'This chat is closed.')}</Notice> : (
            <>
              {writable && !text && rows.length > 0 && <div className="no-bar -mx-3 flex gap-2 overflow-x-auto px-3">{replies.map(([ar, en]) => <Chip key={en} className="min-h-9 text-[13px]" onClick={() => useReply(t(ar, en))}>{t(ar, en)}</Chip>)}</div>}
              {replyTo && (
                <div className="flex items-center gap-2 rounded-control border-s-4 border-primary bg-sunken py-1.5 pe-1 ps-3"><div className="min-w-0 flex-1 text-[13.5px]"><strong className="block text-primary">{flag(replyTo, 'mine') ? t('بترد على رسالتك', 'Replying to yourself') : t('بترد على', 'Replying to')}</strong><p className="truncate text-muted"><bdi>{quoteOf(replyTo)}</bdi></p></div>
                  <IconButton name="close" size={15} label={t('إلغاء الرد', 'Cancel reply')} onClick={() => setReplyTo(null)} /></div>
              )}
              <Composer value={text} box={box} writable={writable} sending={sending} onType={type} onSend={sendText} onError={setError} onPhoto={(image) => void send(compose('image', { image }))} onLocation={(latitude, longitude) => void send(compose('location', { data: { latitude, longitude } }))} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
function merge(now: Row[], next: Row[]) {
  const all = new Map(now.map((row) => [num(row, 'sequence'), row]));
  for (const row of next) all.set(num(row, 'sequence'), row);
  return [...all.values()].sort((a, b) => (num(a, 'sequence') ?? 0) - (num(b, 'sequence') ?? 0));
}
function ThreadHeader({ room, onError, onChanged }: { room: Row; onError: (error: unknown) => void; onChanged: () => void }) {
  const f = useFormat();
  const { t } = f;
  const router = useRouter();
  const report = useReport();
  const customer = flag(room, 'customer');
  const name = customer ? txt(room, 'store_name') : t('العميل', 'Customer');
  const product = txt(room, 'product_id');
  const subject = product ? `/market/product/${product}` : customer ? `/market/offer/${txt(room, 'offer_id')}` : `/market/store/${txt(room, 'store_id')}/request/${txt(room, 'request_id')}`;
  const price = num(room, 'offer_price_minor') ?? num(room, 'product_price_minor');
  const booking = txt(room, 'reservation_status');
  const [tone, icon] = bookingTone(booking);
  const [muted, mine] = [flag(room, 'muted'), flag(room, 'blocked_by_me')];
  const act = async (work: () => Promise<unknown>) => { try { await work(); onChanged(); } catch (e) { onError(e); } };
  return (
    <header className="flex-none border-b border-line bg-surface px-3 py-2.5 lg:px-6">
      <div className="flex items-center gap-2.5">
        <IconLink href="/messages" name="back" label={t('الرسائل', 'Messages')} className="-ms-2 lg:hidden" />
        {customer ? <Avatar name={name} size={42} /> : <span className="grid size-10.5 flex-none place-items-center rounded-full bg-raised text-muted"><Icon name="person" /></span>}
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-1.5 text-[16.5px]"><bdi className="truncate">{name}</bdi>{customer && flag(room, 'verified') && <Icon name="verifiedFill" size={16} className="flex-none text-primary" label={t('محل متوثّق', 'Verified store')} />}</h2>
          <p className="truncate text-[13px] text-muted"><bdi>{txt(room, 'title')}</bdi></p>
        </div>
        <Menu label={t('خيارات المحادثة', 'Chat options')} items={[
          { icon: product ? 'box' : 'offer', label: product ? t('شوف المنتج', 'View product') : t('شوف العرض', 'View offer'), onSelect: () => router.push(subject) },
          !product && { icon: 'place', label: t('موقع المحل', 'Store location'), onSelect: () => router.push(`/interaction/location/${txt(room, 'offer_id')}`) },
          { icon: muted ? 'notification' : 'bellOff', label: muted ? t('شغّل الإشعارات', 'Unmute') : t('اكتم الإشعارات', 'Mute'), onSelect: () => void act(() => interaction.chatAction(id(room), 'mute', { value: !muted })) },
          flag(room, 'can_block') && { icon: 'block', danger: !mine, label: mine ? t('فك الحظر', 'Unblock') : t('حظر التواصل', 'Block'), onSelect: async () => {
            if (await confirm({ title: mine ? t('تفك الحظر؟', 'Unblock conversation?') : t('حظر التواصل؟', 'Block this conversation?'), icon: 'block', danger: !mine, confirm: t('تأكيد', 'Confirm'), message: t('سجل المحادثة هيفضل ظاهر للمشاركين.', 'Participants can still see the chat history.') })) await act(() => interaction.chatAction(id(room), 'block', { value: !mine }));
          } },
          { icon: 'flag', label: t('بلّغ عن المحادثة', 'Report chat'), onSelect: async () => { if ((await report((reason) => interaction.chatAction(id(room), 'report', { reason }))) !== null) toast(t('البلاغ اتبعت.', 'Report sent.')); } },
        ]} />
      </div>
      <Link href={subject} className="mt-2 flex items-center gap-3 rounded-control border border-line px-3 py-2 hover:bg-sunken">
        <IconTile name="offer" size={32} />
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium"><bdi>{txt(room, 'title')}</bdi></span>
        {price !== null && <Money value={price} className="text-[15px] text-primary" />}
        {booking ? <Pill tone={tone} icon={icon} className="max-sm:hidden">{f.booking(booking)}</Pill> : txt(room, 'offer_status') && <span className="max-sm:hidden"><StatusPill status={txt(room, 'offer_status')} /></span>}
        <Icon name="chevronForward" size={14} className="text-muted" />
      </Link>
    </header>
  );
}
function Bubble({ message, onReply }: { message: Row & { state?: 'pending' | 'failed' }; onReply?: (() => void) | undefined }) {
  const f = useFormat();
  const { t } = f;
  const mine = flag(message, 'mine');
  const kind = txt(message, 'kind');
  const data = child(message, 'data');
  if (kind === 'reservation') {
    return <p className="my-2 text-center"><Link href={`/interaction/reservation/${txt(data, 'reservation_id')}`} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-[13.5px] font-medium hover:bg-sunken"><Icon name="event" size={17} className="text-primary" />{f.event(txt(data, 'kind'))}</Link></p>;
  }
  const [quote, body] = splitQuote(txt(message, 'body'));
  const [icon, label] = ({ failed: ['error', t('ما اتبعتتش', 'Not sent')], pending: ['schedule', t('بتتبعت', 'Sending')], read: ['doneAll', t('اتقرت', 'Read')], sent: ['check', t('اترسلت', 'Sent')] } as const)[message.state ?? (flag(message, 'read') ? 'read' : 'sent')];
  return (
    <div className={cn('group flex items-center gap-1', mine && 'flex-row-reverse')}>
      <div className={cn('max-w-[78%] rounded-card px-3.5 py-2.5 text-[15px] sm:max-w-[440px]', mine ? 'rounded-ee-[6px] bg-accent-fill text-white' : 'rounded-es-[6px] bg-raised')}>
        {kind === 'image' && <div className="mb-1 w-60 max-w-full"><Gallery paths={[txt(data, 'path')]} load={interaction.chatPhoto} kind="chat" alt={t('صورة في المحادثة', 'Chat photo')} /></div>}
        {kind === 'location' && num(data, 'latitude') !== null && <a href={directionsLink(num(data, 'latitude')!, num(data, 'longitude')!)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"><Icon name="place" />{t('افتح الموقع', 'Open shared location')}</a>}
        {quote && <p dir="auto" className={cn('mb-1.5 line-clamp-2 rounded-[8px] border-s-3 px-2.5 py-1 text-[13px]', mine ? 'border-white/80 bg-black/15' : 'border-primary bg-surface text-muted')}>{quote}</p>}
        {body && <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{body}</p>}
        <p className={cn('mt-0.5 flex items-center justify-end gap-1 text-[11.5px]', mine ? 'text-white' : 'text-muted')}>{f.time(when(message, 'created_at'))}{mine && <Icon name={icon} size={14} label={label} />}</p>
      </div>
      {onReply && <IconButton name="reply" size={17} label={t('رد', 'Reply')} onClick={onReply} className="text-muted opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60" />}
    </div>
  );
}
function Composer({ value, box, writable, sending, onType, onSend, onPhoto, onLocation, onError }: { value: string; box: React.RefObject<HTMLTextAreaElement | null>; writable: boolean; sending: boolean; onType: (value: string) => void; onSend: () => void; onPhoto: (image: Blob) => void; onLocation: (lat: number, lng: number) => void; onError: (error: unknown) => void }) {
  const { t } = useFormat();
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [locating, setLocating] = useState(false);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) preparePhoto(file).then(onPhoto, onError);
  };
  const files = useMemo(() => ({ type: 'file', accept: 'image/png,image/jpeg', hidden: true }) as const, []);
  return (
    <form className="flex items-end gap-1.5" onSubmit={(e) => { e.preventDefault(); onSend(); }}>
      <Menu icon="attach" label={t('ضيف ملف', 'Attach')} disabled={!writable} side="top" align="start" items={[
        { icon: 'image', label: t('صورة', 'Photo'), onSelect: () => gallery.current?.click() }, { icon: 'camera', label: t('الكاميرا', 'Camera'), onSelect: () => camera.current?.click() },
        { icon: 'place', label: t('موقع', 'Location'), onSelect: () => setLocating(true) },
      ]} />
      <input ref={gallery} data-testid="chat-photo" {...files} onChange={pick} /><input ref={camera} {...files} capture="environment" onChange={pick} />
      <textarea ref={box} rows={1} maxLength={2000} dir="auto" value={value} readOnly={!writable} aria-label={t('اكتب رسالة', 'Write a message')} placeholder={t('اكتب رسالة', 'Write a message')}
        onChange={(e) => onType(e.target.value)} onPaste={(e) => { const file = e.clipboardData.files[0]; if (file?.type.startsWith('image/') && writable) { e.preventDefault(); preparePhoto(file).then(onPhoto, onError); } }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.shiftKey) return;
          // A physical keyboard sends with Enter; on a phone Enter starts a new line, as in the app.
          if (e.ctrlKey || e.metaKey || matchMedia('(pointer: fine)').matches) { e.preventDefault(); onSend(); }
        }}
        className="field-sizing-content max-h-36 min-h-11 flex-1 resize-none rounded-[22px] bg-sunken px-4 py-2.5 text-[15px] leading-6 placeholder:text-muted focus:outline-none focus:ring-3 focus:ring-primary/20" />
      <button type="submit" aria-label={t('إرسال', 'Send')} title={t('إرسال', 'Send')} disabled={!writable || !value.trim()} className="grid size-11 flex-none place-items-center rounded-full bg-accent-fill text-white press [--press:.86] disabled:bg-raised disabled:text-muted">{sending ? <Spinner /> : <Icon name="send" size={19} />}</button>
      {locating && <ShareLocation onClose={() => setLocating(false)} onShare={(lat, lng) => { setLocating(false); onLocation(lat, lng); }} />}
    </form>
  );
}
function ShareLocation({ onClose, onShare }: { onClose: () => void; onShare: (lat: number, lng: number) => void }) {
  const { t } = useFormat();
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [tried, setTried] = useState(false);
  const [y, x] = [degrees(lat, 90), degrees(lng, 180)];
  const wrong = t('اكتب إحداثيات صحيحة.', 'Enter valid coordinates.');
  return (
    <Dialog open onClose={onClose} icon="place" title={t('شارك موقع', 'Share a location')} description={t('المشاركون في المحادثة هيشوفوا الإحداثيات.', 'Conversation participants will see the coordinates.')}
      footer={<><Button variant="outline" onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button onClick={() => { setTried(true); if (y !== null && x !== null) onShare(y, x); }}>{t('شارك', 'Share')}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('خط العرض', 'Latitude')} error={tried && y === null && wrong}><Input dir="ltr" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} /></Field>
        <Field label={t('خط الطول', 'Longitude')} error={tried && x === null && wrong}><Input dir="ltr" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
