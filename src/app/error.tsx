'use client';
import { useEffect } from 'react';
import { useFormat } from '@/app/providers';
import { Page } from '@/components/shell';
import { Stage } from '@/components/stage';
import { Button, ButtonLink } from '@/components/ui';

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { t } = useFormat();
  useEffect(() => console.error(error), [error]);
  return (
    <Page title={t('حصلت مشكلة', 'Something went wrong')} bare>
      <Stage art="brake-assembly" title={t('الصفحة مافتحتش صح', 'This page did not load properly')} text={t('جرّب تاني. لو المشكلة فضلت، كلّم الدعم.', 'Please try again. If it keeps happening, contact support.')} points={[]}
        actions={<><Button size="lg" icon="refresh" onClick={reset}>{t('جرّب تاني', 'Try again')}</Button><ButtonLink href="/interaction/support" variant="navy" size="lg" icon="support">{t('كلّم الدعم', 'Contact support')}</ButtonLink></>} />
    </Page>
  );
}
