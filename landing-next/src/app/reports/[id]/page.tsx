import type { Metadata } from 'next';
import ReportView from './ReportView';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return {
    title: 'Informe verificable | ByeBut',
    description:
      'Informe de mercado donde cada afirmación lleva una atestación BYEGlyph verificable criptográficamente.',
    robots: { index: false },
  };
}

export default async function ReportPage({ params }: Props) {
  const { id } = await params;
  return <ReportView reportId={decodeURIComponent(id)} />;
}
