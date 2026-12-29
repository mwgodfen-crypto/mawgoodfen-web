import { notFound } from 'next/navigation';
import { ProductEditorScreen } from '@/features/store-products';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  if (!isId(store)) notFound();
  return <ProductEditorScreen store={store} />;
}
