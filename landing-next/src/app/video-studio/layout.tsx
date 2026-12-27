import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/metadata';
import { resolvePublicBaseUrl } from '@/lib/socialChannels';
import { serializeJsonLd } from '@/lib/structured-data';

const baseUrl = resolvePublicBaseUrl();

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: 'Estudio de Video | Creación y distribución multi-canal',
    description:
      'Creá, editá y programá videos con el pipeline conectado al sidecar de medios de ByeBut y prepará tu distribución con tracking UTM para YouTube Shorts, Instagram Reels, Facebook y Telegram.',
    path: '/video-studio',
  }),
  keywords: [
    'estudio de video',
    'generador de video',
    'shorts',
    'reels',
    'distribución multi-canal',
    'byebut video studio',
    'uruguay',
    'latam',
  ],
};

const VIDEO_STUDIO_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ByeBut Estudio de Video',
  applicationCategory: 'MultimediaApplication',
  operatingSystem: 'Web',
  url: `${baseUrl}/video-studio`,
  description:
    'Herramienta web para crear, editar y preparar distribución de videos con enlaces UTM por red social.',
};

export default function VideoStudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(VIDEO_STUDIO_JSON_LD) }}
      />
      {children}
    </>
  );
}
