import { notFound } from 'next/navigation';
import { ProductEditorScreen } from '@/features/store-products';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string; id: string }> }) {
  const { store, id } = await params;
  if (!isId(store) || !isId(id)) notFound();
  return <ProductEditorScreen store={store} product={id} />;
}
