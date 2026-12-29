import { notFound } from 'next/navigation';
import { StoreLocationScreen } from '@/features/maps';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <StoreLocationScreen offer={id} />;
}
