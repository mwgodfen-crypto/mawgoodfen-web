import { notFound } from 'next/navigation';
import { PlansScreen } from '@/features/store-plans';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  if (!isId(store)) notFound();
  return <PlansScreen store={store} />;
}
