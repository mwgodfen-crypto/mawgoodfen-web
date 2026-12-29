import { notFound } from 'next/navigation';
import { StoreReviewsScreen } from '@/features/reviews';
import { isId } from '@/lib/paths';
export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  if (!isId(store)) notFound();
  return <StoreReviewsScreen store={store} />;
}
