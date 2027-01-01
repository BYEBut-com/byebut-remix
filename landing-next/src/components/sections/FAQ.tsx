'use client';

import { useLandingContent } from '@/hooks/useLandingContent';
import { FaqEditorialV2 } from '@/components/sections/landing-v2/FaqEditorialV2';
import { FAQSchema } from '@/components/seo/StructuredData';

export function FAQ() {
  const { get } = useLandingContent(null);
  const content = get('faq');

  return (
    <>
      <FAQSchema content={content} />
      <FaqEditorialV2 content={content} />
    </>
  );
}
