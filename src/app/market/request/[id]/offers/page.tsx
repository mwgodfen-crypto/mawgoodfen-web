import { notFound } from 'next/navigation';
import { OffersScreen } from '@/features/offers';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <OffersScreen request={id} />;
}
