import type { Metadata } from 'next';
import OrbitaExperience from './OrbitaExperience';

export const metadata: Metadata = {
  title: 'Órbita — Clima global en 3D',
  description:
    'Explorá las condiciones meteorológicas y el pronóstico de cualquier lugar en un globo 3D interactivo.',
};

export default function OrbitaPage() {
  return <OrbitaExperience />;
}
