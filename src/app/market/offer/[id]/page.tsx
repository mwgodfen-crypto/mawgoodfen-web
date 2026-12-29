import { notFound } from 'next/navigation';
import { OfferScreen } from '@/features/offers';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <OfferScreen id={id} />;
}
