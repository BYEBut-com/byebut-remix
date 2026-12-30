'use client';

import { Studio3DGenerator } from '@/components/studio/Studio3DGenerator';
import { Header } from '@/components/sections/Header';

export default function Studio3DGeneratorPage() {
  return (
    <main className="min-h-screen bg-[#0B0F19]">
      <Header />
      <Studio3DGenerator />
    </main>
  );
}
