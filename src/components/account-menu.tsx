'use client';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useFormat, useProfile, useSession } from '@/app/providers';
import * as account from '@/lib/account';
import { Avatar } from './brand';
import { confirm } from './dialogs';
import { Icon } from './icon';
import { Menu } from './menu';

export function useSignOut() {
  const { t } = useFormat();
  const router = useRouter();
  return async () => {
    const ok = await confirm({ icon: 'logout', title: t('تسجيل الخروج؟', 'Sign out?'), message: t('تقدر تسجّل دخولك تاني من الجهاز ده.', 'You can sign in again on this device.'), confirm: t('خروج', 'Sign out'), run: account.signOut });
    if (ok) router.push('/profile');
  };
}

/** The person's name at the top of wide screens. It holds everything that belongs to the account, so the sidebar doesn't have to. */
export function AccountMenu({ email }: { email: string | null | undefined }) {
  const { t } = useFormat();
  const router = useRouter();
  const signOut = useSignOut();
  const { active } = useSession();
  const profile = useProfile().data;
  if (!active) return null;
  const name = profile?.name ?? t('حسابي', 'Profile');
  const store = profile?.stores[0];
  return (
    <Menu label={t('حسابي', 'Profile')} items={[
      { icon: 'person', label: t('حسابي', 'Profile'), onSelect: () => router.push('/profile') },
      { icon: 'event', label: t('حجوزاتي', 'My bookings'), onSelect: () => router.push('/interaction/reservations') },
      store && { icon: 'store', label: store.name, onSelect: () => router.push(`/market/store/${store.id}`) },
      { icon: 'settings', label: t('الإعدادات', 'Settings'), onSelect: () => router.push('/settings') },
      { icon: 'support', label: t('المساعدة والدعم', 'Help & support'), onSelect: () => router.push('/settings/help') },
      'line',
      { icon: 'logout', label: t('تسجيل الخروج', 'Sign out'), onSelect: () => void signOut() },
    ]} trigger={
      <DropdownMenu.Trigger className="hidden items-center gap-2.5 rounded-control py-1 pe-2.5 ps-1 press [--press:.98] hover:bg-sunken data-[state=open]:bg-sunken lg:flex">
        <Avatar name={profile?.name ?? email} url={profile?.avatarUrl} size={34} />
        {profile?.name && <span className="sr-only">{t('حسابي', 'Profile')}</span>}
        <span className="max-w-36 truncate text-[14px] font-semibold">{name}</span>
        <Icon name="expandMore" size={13} className="text-muted in-data-[state=open]:rotate-180" />
      </DropdownMenu.Trigger>
    } />
  );
}
