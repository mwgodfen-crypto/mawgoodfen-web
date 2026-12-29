import { notFound } from 'next/navigation';
import { StoreRequestScreen } from '@/features/store';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string; id: string }> }) {
  const { store, id } = await params;
  if (!isId(store) || !isId(id)) notFound();
  return <StoreRequestScreen store={store} request={id} />;
}
