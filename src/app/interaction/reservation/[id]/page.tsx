import { notFound } from 'next/navigation';
import { BookingScreen } from '@/features/bookings';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <BookingScreen id={id} />;
}
