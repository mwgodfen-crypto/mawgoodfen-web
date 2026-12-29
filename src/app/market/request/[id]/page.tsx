import { notFound } from 'next/navigation';
import { RequestDetailsScreen } from '@/features/request';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <RequestDetailsScreen id={id} />;
}
