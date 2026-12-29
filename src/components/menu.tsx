'use client';
import { DropdownMenu } from 'radix-ui';
import { useFormat } from '@/app/providers';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';
import { IconButton } from './ui';

export type MenuItem = { icon: IconName; label: string; onSelect: () => void; danger?: boolean };
export function Menu({ icon = 'tune', label, items, trigger, disabled, side = 'bottom', align = 'end' }: { icon?: IconName; label: string; items: (MenuItem | 'line' | false | null | undefined)[]; /** Replaces the round button that opens the menu. */ trigger?: React.ReactNode; disabled?: boolean; side?: 'bottom' | 'top'; align?: 'start' | 'end' }) {
  const { arabic } = useFormat();
  return (
    <DropdownMenu.Root dir={arabic ? 'rtl' : 'ltr'}>
      {trigger ?? <DropdownMenu.Trigger asChild><IconButton name={icon} label={label} disabled={disabled} /></DropdownMenu.Trigger>}
      <DropdownMenu.Portal>
        <DropdownMenu.Content side={side} align={align} sideOffset={6} collisionPadding={10} className="menu-in list-box z-50 min-w-56 p-1.5">
          {items.map((item, i) => item === 'line' ? <DropdownMenu.Separator key={i} className="mx-2.5 my-1.5 h-px bg-line" /> : item && (
            <DropdownMenu.Item key={item.label} onSelect={item.onSelect} className={cn('group flex min-h-11 cursor-pointer items-center gap-3 rounded-[11px] px-3 text-[14.5px] font-medium outline-none transition-colors duration-100', item.danger ? 'text-danger data-[highlighted]:bg-danger-bg' : 'data-[highlighted]:bg-sunken')}>
              <Icon name={item.icon} size={18} className={item.danger ? undefined : 'text-muted group-data-[highlighted]:text-primary'} />{item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
