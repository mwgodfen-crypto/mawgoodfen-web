'use client';
import { useState } from 'react';
import { useFormat } from '@/app/providers';
import { env } from '@/lib/env';
import { Dialog } from './dialogs';
import { toast } from './toast';
import { Button, type ButtonStyle, RowLink } from './ui';

export const publicLink = (path: string) => `${env.siteUrl || window.location.origin}${path}`;
export const whatsappLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?${new URLSearchParams({ text })}`;
export const directionsLink = (lat: number, lng: number) => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `${lat},${lng}` })}`;

/** Shares a link, or only the text when there is no link. */
export function ShareDialog({ message, link, onClose }: { message: string; link?: string | undefined; onClose: () => void }) {
  const { t } = useFormat();
  const whole = link ? `${message}\n${link}` : message;
  const copy = async () => {
    onClose();
    try {
      await navigator.clipboard.writeText(link ?? message);
      toast(link ? t('اللينك اتنسخ.', 'Link copied.') : t('اتنسخت التفاصيل', 'Details copied'));
    } catch {
      toast(t('المتصفح منع النسخ.', 'The browser blocked copying.'), { tone: 'danger' });
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('شارك', 'Share')} icon="share">
      <p className="mb-3 whitespace-pre-line rounded-control bg-sunken p-3.5 text-[14px]">{message}</p>
      <div className="divide-y divide-line pb-4">
        <RowLink icon="chat" title={t('واتساب', 'WhatsApp')} onClick={() => { onClose(); window.open(whatsappLink('', whole), '_blank', 'noopener'); }} />
        <RowLink icon="copy" title={link ? t('انسخ اللينك', 'Copy link') : t('انسخ التفاصيل', 'Copy details')} onClick={() => void copy()} />
        {'share' in navigator && <RowLink icon="share" title={t('طرق تانية', 'More options')} onClick={() => { onClose(); navigator.share({ text: message, ...(link && { url: link }) }).catch(() => {}); }} />}
      </div>
    </Dialog>
  );
}
export function ShareButton({ message, path, children, ...style }: { message: string; path?: string; children?: React.ReactNode } & ButtonStyle) {
  const { t } = useFormat();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" icon="share" {...style} onClick={() => setOpen(true)}>{children ?? t('شارك', 'Share')}</Button>
      {open && <ShareDialog message={message} link={path && publicLink(path)} onClose={() => setOpen(false)} />}
    </>
  );
}
