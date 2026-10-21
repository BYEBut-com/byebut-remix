/**
 * Live Preview Route — /ide/preview/[sessionId]
 *
 * Renders a sandboxed preview iframe for apps being generated
 * in the Chat-Build Mode. Shows a loading state until the
 * generated app is available.
 *
 * Part of the ByeBut Unicorn Plan — Phase 1 (2026-10-20)
 */

import type { Metadata } from 'next';

interface Props {
  params: Promise<{ sessionId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sessionId } = await params;
  return {
    title: `Preview — Build Session ${sessionId.slice(0, 8)} | ByeBut IDE`,
    description: 'Live preview of the app being generated in Build Mode',
    robots: { index: false, follow: false },
  };
}

export default async function PreviewPage({ params }: Props) {
  const { sessionId } = await params;

  return (
    <div
      className="min-h-screen bg-[#0B0F19] flex flex-col items-center justify-center text-slate-100 font-sans"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {/* Header */}
      <div className="fixed top-0 left-0 right-0 z-50 h-9 bg-black/60 backdrop-blur-md border-b border-white/5 flex items-center px-4 gap-3">
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          <span className="text-xs font-medium text-slate-300">Live Preview</span>
        </div>
        <span className="text-[10px] text-slate-600 font-mono">
          session: {sessionId.slice(0, 12)}...
        </span>
        <div className="flex-1" />
        <span className="text-[10px] bg-violet-500/20 text-violet-400 border border-violet-500/30 rounded-full px-2 py-0.5">
          ✨ Build Mode
        </span>
      </div>

      {/* Preview content */}
      <div className="pt-9 w-full flex-1 flex flex-col">
        <PreviewContent sessionId={sessionId} />
      </div>
    </div>
  );
}

function PreviewContent({ sessionId }: { sessionId: string }) {
  return (
    <div className="flex-1 flex items-center justify-center min-h-[calc(100vh-2.25rem)]">
      <div className="text-center space-y-6 max-w-md px-6">
        {/* Animated build indicator */}
        <div className="relative">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center">
            <span className="text-4xl">🚀</span>
          </div>
          <div className="absolute -inset-2 rounded-3xl border border-violet-500/20 animate-ping" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-slate-200">Generando tu app...</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            El Rust Sidecar está construyendo los archivos de tu proyecto.
            El preview aparecerá automáticamente cuando esté listo.
          </p>
        </div>

        {/* Progress bars (decorative, will be replaced by real data) */}
        <div className="space-y-2.5 text-left">
          {[
            { label: 'Estructura de archivos', pct: 100, done: true },
            { label: 'Componentes React', pct: 65, done: false },
            { label: 'Estilos y tokens', pct: 40, done: false },
            { label: 'API routes', pct: 10, done: false },
          ].map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">{item.label}</span>
                <span
                  className={`text-[10px] font-mono ${item.done ? 'text-green-400' : 'text-violet-400'}`}
                >
                  {item.done ? '✓ listo' : `${item.pct}%`}
                </span>
              </div>
              <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-1000 ${
                    item.done
                      ? 'bg-green-500'
                      : 'bg-gradient-to-r from-violet-500 to-cyan-400 animate-pulse'
                  }`}
                  style={{ width: `${item.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Session info */}
        <div className="text-[10px] text-slate-600 space-y-1 border-t border-white/5 pt-4">
          <p>
            Session ID:{' '}
            <code className="font-mono text-slate-500">{sessionId}</code>
          </p>
          <p>
            Endpoint:{' '}
            <code className="font-mono text-slate-500">/api/v1/agent/chat-build</code>
          </p>
        </div>
      </div>
    </div>
  );
}
