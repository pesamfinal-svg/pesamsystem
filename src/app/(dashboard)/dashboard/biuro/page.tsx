'use client';

import dynamic from 'next/dynamic';

const FintableApp = dynamic(() => import('@/components/fintable/FintableApp'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
      Ładowanie modułu FinTable AI...
    </div>
  ),
});

export default function BiuroFintablePage() {
  return <FintableApp />;
}
