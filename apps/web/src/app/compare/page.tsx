import { Suspense } from 'react';
import { CompareClient } from '@/components/compare/CompareClient';
import { LoadingBlock } from '@/components/ui/States';

export const metadata = { title: 'Compare repositories · RepoScope' };

// useSearchParams in the client component needs a Suspense boundary.
export default function ComparePage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <CompareClient />
    </Suspense>
  );
}
