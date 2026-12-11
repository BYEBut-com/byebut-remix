import type { Metadata } from 'next';
import TrackView from './TrackView';

interface Props {
  params: Promise<{ tracking_number: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tracking_number } = await params;
  const tn = decodeURIComponent(tracking_number);
  return {
    title: `Tracking ${tn} | ByeBut Custody`,
    description:
      'Cadena de custodia verificable criptográficamente: cada escaneo, cada traspaso y cada entrega quedan sellados en una cadena inmutable.',
    robots: { index: false },
  };
}

export default async function TrackPage({ params }: Props) {
  const { tracking_number } = await params;
  return <TrackView trackingNumber={decodeURIComponent(tracking_number)} />;
}
