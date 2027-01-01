'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LabEditor } from '@/components/studio-3d/LabEditor';

function isAllowedModelUrl(url: string): boolean {
  return url.startsWith('/api/') || /^https?:\/\//.test(url);
}

function Studio3DInner() {
  const searchParams = useSearchParams();
  const modelParam = searchParams.get('model');
  const presetParam = searchParams.get('preset') || 'modelo_lab';
  const initialModelUrl = modelParam && isAllowedModelUrl(modelParam) ? modelParam : undefined;

  return <LabEditor initialModelUrl={initialModelUrl} initialName={presetParam} />;
}

export default function Studio3DPage() {
  return (
    <Suspense fallback={null}>
      <Studio3DInner />
    </Suspense>
  );
}
