'use client';

import Link from 'next/link';
import { ALL_SEGMENTS, SEGMENT_METADATA, type Segment } from '@/lib/segments';

interface SectorInfo {
  name: string;
  path: string;
  description: string;
  icon: string;
}

// COHESIÓN: Usa la única fuente de verdad de segmentos (lib/segments.ts)
const SECTORS: Record<Segment, SectorInfo> = {
  families: {
    name: SEGMENT_METADATA.families.label,
    path: '/family',
    description: SEGMENT_METADATA.families.description,
    icon: '👨‍👩‍👧‍👦',
  },
  enterprise: {
    name: SEGMENT_METADATA.enterprise.label,
    path: '/enterprise',
    description: SEGMENT_METADATA.enterprise.description,
    icon: '🏢',
  },
  schools: {
    name: SEGMENT_METADATA.schools.label,
    path: '/schools',
    description: SEGMENT_METADATA.schools.description,
    icon: '🎓',
  },
  government: {
    name: SEGMENT_METADATA.government.label,
    path: '/government',
    description: SEGMENT_METADATA.government.description,
    icon: '🏛️',
  },
  healthcare: {
    name: SEGMENT_METADATA.healthcare.label,
    path: '/healthcare',
    description: SEGMENT_METADATA.healthcare.description,
    icon: '🏥',
  },
  casino: {
    name: SEGMENT_METADATA.casino.label,
    path: '/casino',
    description: SEGMENT_METADATA.casino.description,
    icon: '🎰',
  },
  retail: {
    name: SEGMENT_METADATA.retail.label,
    path: '/retail',
    description: SEGMENT_METADATA.retail.description,
    icon: '🛒',
  },
  office: {
    name: SEGMENT_METADATA.office.label,
    path: '/office',
    description: SEGMENT_METADATA.office.description,
    icon: '💼',
  },
  'video-studio': {
    name: SEGMENT_METADATA['video-studio'].label,
    path: '/video-studio',
    description: SEGMENT_METADATA['video-studio'].description,
    icon: '🎬',
  },
  'tech-startups': {
    name: SEGMENT_METADATA['tech-startups'].label,
    path: '/tech-startups',
    description: SEGMENT_METADATA['tech-startups'].description,
    icon: '🚀',
  },
  web3: {
    name: SEGMENT_METADATA.web3.label,
    path: '/web3-dev',
    description: SEGMENT_METADATA.web3.description,
    icon: '🔗',
  },
  esg: {
    name: SEGMENT_METADATA.esg.label,
    path: '/carbon',
    description: SEGMENT_METADATA.esg.description,
    icon: '🌱',
  },
};

interface CrossSectorNavigationProps {
  currentSegment: Segment;
  title?: string;
  maxSectors?: number;
}

export default function CrossSectorNavigation({
  currentSegment,
  title = 'También te puede interesar',
  maxSectors = 4,
}: CrossSectorNavigationProps) {
  // COHESIÓN: Filtra usando los tipos estándar de lib/segments.ts
  const otherSectors = ALL_SEGMENTS.filter((segment) => segment !== currentSegment)
    .slice(0, maxSectors)
    .map((segment) => [segment, SECTORS[segment]] as [Segment, SectorInfo]);

  if (otherSectors.length === 0) return null;

  return (
    <section className="bg-gray-50 py-16">
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <h2 className="text-3xl font-bold text-gray-900 mb-8 text-center">{title}</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {otherSectors.map(([segment, info]) => (
            <Link
              key={segment}
              href={info.path}
              className="group bg-white rounded-xl p-6 shadow-md hover:shadow-lg transition-all duration-300 border border-gray-200 hover:border-indigo-300"
            >
              <div className="text-4xl mb-4 group-hover:scale-110 transition-transform duration-300">
                {info.icon}
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2 group-hover:text-indigo-600 transition-colors">
                {info.name}
              </h3>
              <p className="text-gray-600 text-sm">{info.description}</p>
              <div className="mt-4 text-indigo-600 font-medium text-sm group-hover:translate-x-2 transition-transform duration-300">
                Explorar →
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
