'use client';

import { useState } from 'react';
import { Copy, CheckCircle2, ShieldCheck, Lock } from 'lucide-react';

interface MerkleRootDisplayProps {
  merkle_root: string;
  report_hash?: string;
  events_verified: number;
  is_auditable: boolean;
  onCopy?: () => void;
}

export default function MerkleRootDisplay({
  merkle_root,
  report_hash,
  events_verified,
  is_auditable,
  onCopy,
}: MerkleRootDisplayProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(merkle_root);
      setCopied(true);
      onCopy?.();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard not available (e.g. http)
    }
  };

  return (
    <div
      className="rounded-2xl p-6"
      style={{
        background: 'rgba(255,255,255,0.85)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.7)',
        boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
      }}
    >
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-700">Verificación Merkle Root</h3>
            <p className="text-xs text-slate-400">SHA-256 · Auditable por terceros</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {is_auditable ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Auditable
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0B0F19] text-slate-500 text-xs font-medium border border-white/[0.08]">
              <Lock className="w-3.5 h-3.5" />
              Solo demostración
            </span>
          )}
        </div>
      </div>

      {/* Hash box */}
      <div
        className="flex items-center gap-3 rounded-xl px-4 py-3.5 group"
        style={{
          background: 'rgba(15,23,42,0.04)',
          border: '1px solid rgba(15,23,42,0.08)',
        }}
      >
        <code className="flex-1 text-xs font-mono text-slate-700 break-all leading-relaxed select-all">
          {merkle_root}
        </code>
        <button
          onClick={handleCopy}
          aria-label="Copiar Merkle Root"
          className="flex-shrink-0 p-2 rounded-lg hover:bg-slate-100 transition-all duration-200"
        >
          {copied ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          ) : (
            <Copy className="w-4 h-4 text-slate-400 group-hover:text-slate-400" />
          )}
        </button>
      </div>

      <div className="flex flex-wrap gap-6 mt-4 text-xs">
        <div>
          <p className="text-slate-400 font-medium">Eventos verificados</p>
          <p className="font-bold text-slate-700 text-base mt-0.5">
            {events_verified.toLocaleString('es-AR')}
          </p>
        </div>
        {report_hash && (
          <div>
            <p className="text-slate-400 font-medium">Report Hash</p>
            <code className="font-mono text-slate-400 text-xs mt-0.5 block">
              {report_hash.slice(0, 20)}…
            </code>
          </div>
        )}
        <div>
          <p className="text-slate-400 font-medium">Protocolo</p>
          <p className="font-bold text-slate-700 mt-0.5">SHA-256 + ISO 14064</p>
        </div>
      </div>
    </div>
  );
}
