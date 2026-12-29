'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import Link from '@/components/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormat, useProfile, useSession } from '@/app/providers';
import { type IconName, IconTile } from '@/components/icon';
import { RowsState, useRows } from '@/components/market-ui';
import { Page, Protected } from '@/components/shell';
import { SettingsPage } from './settings/ui';
import { toast } from '@/components/toast';
import { Button, ButtonLink, Card, Empty, Group, IconButton, IconLink, Notice, Query, RowLink, Toggle } from '@/components/ui';
import { cn } from '@/lib/cn';
import { errorText } from '@/lib/errors';
import * as interaction from '@/lib/interaction';
import { isId } from '@/lib/paths';
import { type Row, flag, id, txt, when } from '@/lib/row';
import { daysAgo } from './chat';

/** Where a notification leads. Null when it only tells something. */
export function destination(row: Row): string | null {
  const [target, kind, to, store, offer] = ['target', 'kind', 'target_id', 'store_id', 'offer_id'].map((key) => txt(row, key)) as [string, string, string, string, string];
  if (target === 'verification') return '/account/merchant';
  if (target === 'support' && !to) return '/interaction/support';
  if (target === 'radar') return '/market/radar';
  if (target === 'billing' && isId(store)) return `/market/store/${store}/subscription`;
  if (!isId(to)) return null;
  switch (target) {
    case 'chat': case 'reservation': case 'support': return `/interaction/${target}/${to}`;
    case 'request': return isId(offer) ? `/market/offer/${offer}` : ['new_offer', 'offer_updated', 'offer_withdrawn', 'offer_expired'].includes(kind) ? `/market/request/${to}/offers` : `/market/request/${to}`;
    case 'merchant_request': return isId(store) ? `/market/store/${store}/request/${to}` : null;
    default: return null;
  }
}
const icons: Record<string, IconName> = {
  chat_message: 'chat', support_reply: 'support', admin_notice: 'campaign', new_offer: 'offer', offer_updated: 'offer', offer_withdrawn: 'offer', offer_expired: 'offer', matched_request: 'radar', part_radar: 'radar',
  boost_active: 'boost', boost_rejected: 'boost', seller_payment_approved: 'payments', seller_payment_rejected: 'payments', request_expired: 'timerOff', store_availability: 'store',
};
const iconFor = (kind: string): IconName => icons[kind] ?? (kind.startsWith('verification_') ? 'verified' : kind.startsWith('reservation_') ? 'event' : 'notification');

export function NotificationsScreen() {
  const { t } = useFormat();
  return (
    <Page title={t('الإشعارات', 'Notifications')} lead={t('الرسائل والحجوزات والعروض', 'Messages, bookings and offers')} actions={<IconLink href="/interaction/notification-preferences" name="tune" label={t('إعدادات التنبيهات', 'Notification settings')} className="lg:hidden" />}>
      <Protected icon="notification">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
          <Center />
          <aside aria-label={t('إعدادات التنبيهات', 'Notification settings')} className="hidden lg:sticky lg:top-20 lg:block"><NotificationPreferences beside /></aside>
        </div>
      </Protected>
    </Page>
  );
}
function Center() {
  const f = useFormat();
  const { t } = f;
  const user = useSession().active!.id;
  const queries = useQueryClient();
  const query = useRows(['notifications', user], interaction.notifications);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const waiting = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const refresh = useCallback(() => { for (const key of ['notifications', 'badge']) void queries.invalidateQueries({ queryKey: [key] }); }, [queries]);
  const act = useCallback(async (action: 'read' | 'read_all' | 'delete', row?: string) => {
    try { await interaction.notificationAction(action, row ?? null); refresh(); } catch (e) {
      if (row) setRemoved((now) => new Set([...now].filter((key) => key !== row)));
      toast(errorText(f, e), { tone: 'danger' });
    }
  }, [f, refresh]);
  // Leaving the page is not "undo": what was deleted goes now.
  useEffect(() => {
    const timers = waiting.current;
    return () => { for (const [row, timer] of timers) { clearTimeout(timer); interaction.notificationAction('delete', row).then(refresh, () => {}); } timers.clear(); };
  }, [refresh]);
  // Hidden at once, and deleted for real when the time to undo has passed.
  const remove = (row: string) => {
    setRemoved((now) => new Set(now).add(row));
    waiting.current.set(row, setTimeout(() => { waiting.current.delete(row); void act('delete', row); }, 7000));
    toast(t('الإشعار اتمسح', 'Notification deleted'), { action: { label: t('تراجع', 'Undo'), run: () => {
      clearTimeout(waiting.current.get(row));
      waiting.current.delete(row);
      setRemoved((now) => new Set([...now].filter((key) => key !== row)));
    } } });
  };
  const day = (row: Row) => { const at = when(row, 'created_at'); const age = at ? daysAgo(at) : 99; return age <= 0 ? t('النهارده', 'Today') : age === 1 ? t('امبارح', 'Yesterday') : age < 7 ? t('الأسبوع ده', 'This week') : t('أقدم', 'Earlier'); };
  return (
    <RowsState query={query} empty={<Empty icon="notification" title={t('مفيش إشعارات لسه.', 'No notifications yet.')} action={<ButtonLink variant="outline" href="/interaction/notification-preferences">{t('إعدادات التنبيهات', 'Notification settings')}</ButtonLink>}>{t('كل عرض ورسالة وتحديث على حجزك هيوصلك هنا.', 'Every offer, message and booking update will show here.')}</Empty>}>{(all) => {
      const rows = all.filter((row) => !removed.has(id(row)));
      const groups = [...new Set(rows.map(day))];
      return (
        <div className="relative space-y-6">
          {rows.some((row) => !when(row, 'read_at')) && <div className="flex justify-end lg:absolute lg:-top-2 lg:end-0"><Button variant="ghost" size="sm" icon="doneAll" busy={busy} onClick={async () => { setBusy(true); await act('read_all'); setBusy(false); }}>{t('علّم الكل كمقروء', 'Mark all as read')}</Button></div>}
          {groups.map((name) => (
            <section key={name}><h2 className="mb-2.5 text-[15px] text-muted">{name}</h2>
              <ul className="space-y-2.5 lg:space-y-0 lg:divide-y lg:divide-line lg:overflow-hidden lg:rounded-card lg:border lg:border-line lg:bg-surface lg:shadow-soft"><AnimatePresence initial={false}>{rows.filter((row) => day(row) === name).map((row) => <motion.li key={id(row)} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0, overflow: 'hidden' }}><Item row={row} onRead={() => void act('read', id(row))} onDelete={() => remove(id(row))} /></motion.li>)}</AnimatePresence></ul>
            </section>
          ))}
        </div>
      );
    }}</RowsState>
  );
}
function Item({ row, onRead, onDelete }: { row: Row; onRead: () => void; onDelete: () => void }) {
  const f = useFormat();
  const { t } = f;
  const kind = txt(row, 'kind');
  const unread = !when(row, 'read_at');
  const to = destination(row);
  const title = cn('text-start text-[15px] after:absolute after:inset-0 after:rounded-card', unread ? 'font-bold' : 'font-medium text-muted');
  const read = () => { if (unread) onRead(); };
  const detail = ['admin_notice', 'part_radar'].includes(kind) ? t(txt(row, 'detail_ar'), txt(row, 'detail_en')) : '';
  return (
    <Card as="article" className={cn('relative flex items-start gap-3.5 transition-[border-color,box-shadow] max-lg:hover:border-line-strong max-lg:hover:shadow-raised lg:items-center lg:rounded-none lg:border-0 lg:px-5 lg:py-3.5 lg:shadow-none lg:transition-colors lg:hover:bg-sunken')}>
      <span className="relative flex-none"><IconTile name={iconFor(kind)} size={44} className={unread ? 'bg-[#0f1424] text-white dark:bg-white dark:text-[#0f1424]' : undefined} />{unread && <span aria-hidden className="absolute -end-0.5 -top-0.5 size-3 rounded-full border-2 border-surface bg-primary" />}</span>
      <div className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-6"><div className="min-w-0 flex-1">
        <h3>{to ? <Link href={to} onClick={read} className={title}>{f.event(kind)}</Link> : <button type="button" onClick={read} className={title}>{f.event(kind)}</button>}</h3>
        {detail && <p dir="auto" className="mt-0.5 text-[14.5px]">{detail}</p>}
        {txt(row, 'request_title') && <p className="mt-0.5 text-[14.5px]"><bdi>{txt(row, 'request_title')}</bdi></p>}
        </div><p className="mt-1 text-[13px] text-muted lg:mt-0">{[f.dateTime(when(row, 'created_at')), unread && t('جديد', 'Unread')].filter(Boolean).join(' · ')}</p>
      </div>
      <IconButton name="delete" size={18} label={t('حذف الإشعار', 'Delete notification')} onClick={onDelete} className="z-10 -me-1.5 -mt-1 text-muted hover:text-danger lg:mt-0" />
    </Card>
  );
}

export function NotificationPreferencesScreen() {
  const { t } = useFormat();
  return <SettingsPage title={t('إعدادات التنبيهات', 'Notification settings')} back="/interaction/notifications"><Protected icon="notification"><NotificationPreferences /></Protected></SettingsPage>;
}
export function NotificationPreferences({ beside }: { /** Shown next to the inbox itself. */ beside?: boolean }) {
  const f = useFormat();
  const { t } = f;
  const queries = useQueryClient();
  const user = useSession().active!.id;
  const key = ['notification-preferences', user];
  // The account has no preferences until its details are saved.
  const profile = useProfile().data;
  const query = useQuery({ queryKey: key, queryFn: () => interaction.notificationPreferences(), enabled: Boolean(profile?.name) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const save = async (change: Parameters<typeof interaction.notificationPreferences>[0]) => {
    setBusy(true); setError(null);
    try { queries.setQueryData(key, await interaction.notificationPreferences(change)); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const kinds: ['chat' | 'reservations' | 'marketplace', IconName, string, string][] = [
    ['chat', 'chat', 'chat-alerts', t('الرسائل', 'Messages')], ['reservations', 'event', 'reservation-alerts', t('الحجوزات', 'Bookings')], ['marketplace', 'radar', 'market-alerts', t('الطلبات والعروض ورادار القطع', 'Requests, offers and Part Radar')],
  ];
  return (
    <div className="space-y-5">
      {error !== null && <Notice tone="danger">{errorText(f, error)}</Notice>}
      {!beside && <Group title={t('صندوق الإشعارات', 'Notification inbox')}><RowLink icon="inbox" title={t('افتح الإشعارات', 'Open inbox')} subtitle={t('الرسائل والحجوزات والعروض', 'Messages, bookings and offers')} href="/interaction/notifications" /></Group>}
      <Notice title={t('الإشعارات جوه الموقع شغّالة', 'Notifications in this website are on')}>{t('تنبيهات الجهاز بتوصل من تطبيق الموبايل، وبتتفعّل من هناك.', 'Device alerts come from the mobile app and are turned on there.')}</Notice>
      {/* These belong to the account, so they also apply to a phone that already has alerts on. */}
      {profile && !profile.name ? <Notice tone="warning" action={<ButtonLink href="/account/profile?continue=/interaction/notifications" size="sm">{t('كمّل بياناتك', 'Add your details')}</ButtonLink>}>{t('كمّل بيانات حسابك الأول.', 'Add your account details first.')}</Notice> : <Query query={query}>{(row) => flag(row, 'push_enabled') && (
        <section><h2 className="mb-2 px-1 text-[14px] text-muted">{t('أنواع تنبيهات الجهاز', 'Push categories')}</h2>
          <Card className="divide-y divide-line py-1">{kinds.map(([name, icon, control, label]) => <Toggle key={name} id={control} icon={icon} label={label} checked={flag(row, name)} disabled={busy} onChange={(value) => void save({ [name]: value })} />)}</Card>
        </section>
      )}</Query>}
    </div>
  );
}
