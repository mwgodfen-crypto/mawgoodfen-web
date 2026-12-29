'use client';
import { useFormat } from '@/app/providers';
import { cn } from '@/lib/cn';
import { type Row, id, txt } from '@/lib/row';
import { Icon, type IconName } from './icon';
import { toast } from './toast';
import { Button, buttonClass, Card, IconButton, Notice } from './ui';

const instaPay = /^https:\/\/ipn[.]eg\/S\/[A-Za-z0-9._-]+\/instapay\/[A-Za-z0-9_-]*(\?[A-Za-z0-9._~%=&+/-]+)?$/;

/** Choose one of the transfer methods the admins set up. */
export function PaymentMethods({ methods, value, onChange, disabled }: { methods: Row[]; value: string | null; onChange: (id: string) => void; disabled?: boolean }) {
  const { t } = useFormat();
  const kinds: Record<string, string> = { instapay: t('تحويل لحظي', 'Instant transfer'), bank: t('تحويل بنكي', 'Bank transfer'), wallet: t('محفظة موبايل', 'Mobile wallet') };
  if (!methods.length) return <Notice tone="warning">{t('الدفع لسه مش متاح. جرّب تاني بعدين.', 'Payments are not set up yet. Please try again later.')}</Notice>;
  return (
    <div role="radiogroup" aria-label={t('طريقة الدفع', 'Payment method')} className="grid gap-2 sm:grid-cols-2">
      {methods.map((method) => {
        const chosen = id(method) === value;
        const icon = ({ wallet: 'wallet', bank: 'bank' } as Record<string, IconName>)[txt(method, 'kind')] ?? 'bolt';
        return (
          <button key={id(method)} type="button" role="radio" aria-checked={chosen} disabled={disabled} onClick={() => onChange(id(method))}
            className={cn('press [--press:.985] flex min-h-14 items-center gap-3 rounded-control border px-4 text-start text-[15px] font-medium disabled:opacity-60', chosen ? 'border-primary bg-accent-soft' : 'border-line-strong hover:bg-sunken')}>
            <Icon name={icon} className="text-primary" />
            <span className="min-w-0 flex-1 py-2"><span className="block">{t(txt(method, 'label_ar'), txt(method, 'label_en'))}</span><span className="block text-[13px] font-normal text-muted">{kinds[txt(method, 'kind')] ?? kinds.wallet}</span></span>
            <Icon name={chosen ? 'radioOn' : 'radioOff'} className={chosen ? 'text-primary' : 'text-muted'} />
          </button>
        );
      })}
    </div>
  );
}

export function TransferDetails({ method, title }: { method: Row; title?: string }) {
  const { t } = useFormat();
  const account = txt(method, 'account').trim();
  const link = txt(method, 'payment_url');
  const url = txt(method, 'kind') === 'instapay' && link.length <= 500 && instaPay.test(link) ? link : null;
  const notes = t(txt(method, 'instructions_ar'), txt(method, 'instructions_en')).trim();
  const copy = (value: string) => navigator.clipboard.writeText(value).then(() => toast(t('اتنسخ.', 'Copied.')), () => toast(t('المتصفح منع النسخ.', 'The browser blocked copying.'), { tone: 'danger' }));
  return (
    <Card className="space-y-3 bg-sunken shadow-none">
      {title && <h3 className="text-[16px]">{title}</h3>}
      {url && (
        <div className="flex flex-wrap gap-2">
          <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClass()}><Icon name="link" size={18} />{t('افتح إنستاباي للدفع', 'Open InstaPay to pay')}</a>
          <Button variant="ghost" icon="copy" onClick={() => void copy(url)}>{t('انسخ لينك الدفع', 'Copy payment link')}</Button>
        </div>
      )}
      {account && account !== 'set-by-admin' && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><p className="text-[13px] text-muted">{t('حوّل على', 'Send to')}</p><p className="break-all text-[17px] font-bold"><span className="ltr-text select-all">{account}</span></p></div>
          <IconButton name="copy" label={t('انسخ حساب التحويل', 'Copy transfer account')} onClick={() => void copy(account)} />
        </div>
      )}
      {notes && <p className="whitespace-pre-line text-[13.5px] text-muted">{notes}</p>}
    </Card>
  );
}
