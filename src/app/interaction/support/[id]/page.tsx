import { notFound } from 'next/navigation';
import { SupportThreadScreen } from '@/features/support';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <SupportThreadScreen ticket={id} />;
}
