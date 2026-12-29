import { notFound } from 'next/navigation';
import { SharedRequestScreen } from '@/features/request';
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  return <SharedRequestScreen token={token} />;
}
