import { notFound } from 'next/navigation';
import { StoreSettingsScreen } from '@/features/store-settings';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  if (!isId(store)) notFound();
  return <StoreSettingsScreen store={store} />;
}
