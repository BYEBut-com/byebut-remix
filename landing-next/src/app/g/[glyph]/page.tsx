import type { Metadata } from 'next';
import GlyphView from './GlyphView';

interface Props {
  params: Promise<{ glyph: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { glyph } = await params;
  const isGlyph = glyph.startsWith('BYG1.');
  return {
    title: isGlyph ? 'BYEGlyph — Credencial Verificable' : 'Glyph no válido | ByeBut',
    description: isGlyph
      ? 'Credencial visual densa BYEGlyph: verificá autenticidad, estado y alcance sin descargar el payload completo.'
      : 'El código escaneado no es un BYEGlyph válido.',
    robots: { index: false },
  };
}

export default async function GlyphPage({ params }: Props) {
  const { glyph } = await params;
  return <GlyphView glyph={decodeURIComponent(glyph)} />;
}
