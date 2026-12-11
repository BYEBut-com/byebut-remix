import type { Metadata } from 'next';
import ReportsIndex from './ReportsIndex';

export const metadata: Metadata = {
  title: 'Informes verificables | ByeBut',
  description:
    'Informes de mercado donde cada afirmación lleva una atestación BYEGlyph verificable criptográficamente.',
};

export default function ReportsPage() {
  return <ReportsIndex />;
}
