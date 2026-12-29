import { notFound } from 'next/navigation';
import { MessagesScreen } from '@/features/chat';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <MessagesScreen room={id} />;
}
