import { notFound } from 'next/navigation';
import { DashboardScreen } from '@/features/store';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  if (!isId(store)) notFound();
  return <DashboardScreen store={store} />;
}
