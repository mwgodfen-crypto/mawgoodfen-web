import { notFound } from 'next/navigation';
import { ProductScreen } from '@/features/products';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <ProductScreen id={id} />;
}
