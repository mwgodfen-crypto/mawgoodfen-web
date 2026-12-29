import { notFound } from 'next/navigation';
import { BookingsScreen } from '@/features/bookings';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  if (!isId(store)) notFound();
  return <BookingsScreen store={store} />;
}
