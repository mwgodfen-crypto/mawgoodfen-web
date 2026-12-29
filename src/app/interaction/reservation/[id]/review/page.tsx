import { notFound } from 'next/navigation';
import { WriteReviewScreen } from '@/features/reviews';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <WriteReviewScreen reservation={id} />;
}
