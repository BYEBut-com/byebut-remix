import { notFound } from 'next/navigation';

interface PageProps {
  params: Promise<{
    org: string;
    lot: string;
  }>;
}

interface TraceEvent {
  event_type: string;
  occurred_at: string;
  notes?: string;
  data?: unknown;
}

interface LotDetailResponse {
  lot_code: string;
  org_name: string;
  event_count: number;
  issued_at: string;
  events: TraceEvent[];
  attestation: {
    lot_hash: string;
    signature: string;
    public_key: string;
    algorithm: string;
  };
}

async function fetchLotAttestation(org: string, lot: string): Promise<LotDetailResponse | null> {
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3102';
  try {
    const res = await fetch(`${backendUrl}/public/lot/${org}/${lot}`, {
      next: { revalidate: 60 },
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as LotDetailResponse;
    return data;
  } catch {
    return null;
  }
}

export default async function VerifyAgroLotPage({ params }: PageProps) {
  const resolvedParams = await params;
  const { org, lot } = resolvedParams;

  const lotData = await fetchLotAttestation(org, lot);

  if (!lotData) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="border-b border-neutral-800 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
                Trazabilidad Agropecuaria Verificada
              </span>
              <h1 className="text-3xl font-bold tracking-tight mt-1">Lote: {lotData.lot_code}</h1>
              <p className="text-neutral-400 mt-1">
                Organización:{' '}
                <span className="text-neutral-200 font-medium">{lotData.org_name}</span>
              </p>
            </div>
            <div className="inline-flex items-center gap-2 bg-emerald-950/60 border border-emerald-800/80 px-4 py-2 rounded-lg">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <div className="text-xs">
                <p className="font-semibold text-emerald-200 uppercase tracking-wide">Verificado</p>
                <p className="text-emerald-400/80">Algoritmo: {lotData.attestation.algorithm}</p>
              </div>
            </div>
          </div>
        </header>

        <section className="bg-neutral-900/50 border border-neutral-800 rounded-xl p-6 shadow-sm">
          <h2 className="text-xl font-semibold mb-4 text-neutral-200">Cronograma de Eventos</h2>
          {lotData.events.length === 0 ? (
            <p className="text-neutral-400">No hay eventos registrados para este lote.</p>
          ) : (
            <div className="relative border-l border-neutral-800 ml-3 space-y-6">
              {lotData.events.map((event, index) => (
                <div key={index} className="relative pl-6">
                  <span className="absolute -left-1.5 top-1.5 w-3 h-3 rounded-full bg-neutral-700 border-2 border-neutral-900" />
                  <div className="bg-neutral-900 border border-neutral-800/80 p-4 rounded-lg">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                      <span className="text-sm font-semibold uppercase tracking-wider text-emerald-400">
                        {event.event_type}
                      </span>
                      <time className="text-xs text-neutral-400">
                        {new Date(event.occurred_at).toLocaleString()}
                      </time>
                    </div>
                    {event.notes && <p className="text-sm text-neutral-300 mt-1">{event.notes}</p>}
                    {event.data !== undefined && event.data !== null && (
                      <div className="mt-3 bg-neutral-950 p-2.5 rounded border border-neutral-800/60 font-mono text-xs text-neutral-400 overflow-x-auto">
                        <pre>{JSON.stringify(event.data, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-neutral-900/50 border border-neutral-800 rounded-xl p-6 shadow-sm">
          <h2 className="text-xl font-semibold mb-4 text-neutral-200">
            Detalles Criptográficos de la Atestación
          </h2>
          <div className="space-y-4 text-sm font-mono">
            <div>
              <span className="block text-xs uppercase text-neutral-400 font-sans mb-1">
                Hash del Lote
              </span>
              <div className="bg-neutral-950 p-3 rounded border border-neutral-800 text-emerald-400 break-all">
                {lotData.attestation.lot_hash}
              </div>
            </div>
            <div>
              <span className="block text-xs uppercase text-neutral-400 font-sans mb-1">
                Firma Digital Ed25519
              </span>
              <div className="bg-neutral-950 p-3 rounded border border-neutral-800 text-neutral-300 break-all text-xs">
                {lotData.attestation.signature}
              </div>
            </div>
            <div>
              <span className="block text-xs uppercase text-neutral-400 font-sans mb-1">
                Clave Pública de Emisión
              </span>
              <div className="bg-neutral-950 p-3 rounded border border-neutral-800 text-neutral-400 break-all text-xs">
                {lotData.attestation.public_key}
              </div>
            </div>
            <div className="text-xs font-sans text-neutral-400 pt-2 flex justify-between">
              <span>Total de eventos atestados: {lotData.event_count}</span>
              <time>Emitido: {new Date(lotData.issued_at).toLocaleString()}</time>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
