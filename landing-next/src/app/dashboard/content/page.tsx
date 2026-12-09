'use client';
import { TierBHubDashboard } from '@/components/verticals/TierBHubDashboard';

export default function ContentPage() {
  return (
    <TierBHubDashboard
      config={{
        verticalKey: 'content',
        title: 'Hub Contenido & Media',
        subtitle: 'Activos editoriales, piezas multimedia y calendario de publicaciones.',
        itemLabel: 'Piezas & Activos',
        categories: [
          { value: 'articulo', label: 'Artículo / Doc' },
          { value: 'video', label: 'Video' },
          { value: 'audio', label: 'Audio' },
        ],
        monetizationNote: 'Planes MediaForge & Content Studio disponibles en /pricing.',
      }}
    />
  );
}
