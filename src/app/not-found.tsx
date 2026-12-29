'use client';
import { useFormat } from '@/app/providers';
import { Page } from '@/components/shell';
import { Stage } from '@/components/stage';
import { ButtonLink } from '@/components/ui';

export default function NotFound() {
  const { t } = useFormat();
  return (
    <Page title={t('الصفحة مش موجودة', 'Page not found')} bare>
      <Stage art="turbo" title={t('الصفحة دي مش موجودة', 'We could not find this page')} text={t('اللينك ده مش شغال أو الصفحة اتنقلت.', 'This link does not work or the page has moved.')}
        points={[['search', t('دوّر على القطعة بالاسم', 'Search for the part by name')], ['box', t('طلباتك وعروضها في «طلباتي»', 'Your requests and offers are in Requests')], ['support', t('كلّم الدعم لو محتاج مساعدة', 'Contact support if you need help')]]}
        actions={<><ButtonLink href="/home" size="lg" icon="home">{t('الرئيسية', 'Home')}</ButtonLink><ButtonLink href="/market/products" variant="navy" size="lg" icon="store">{t('قطع في المحلات', 'Parts in stores')}</ButtonLink></>} />
    </Page>
  );
}
