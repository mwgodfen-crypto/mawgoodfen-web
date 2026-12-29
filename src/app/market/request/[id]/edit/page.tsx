import { notFound } from 'next/navigation';
import { RequestScreen } from '@/features/request-form';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <RequestScreen id={id} />;
}
