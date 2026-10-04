'use client';

import { useState } from 'react';
import { Copy, CheckCircle2, ShieldCheck } from 'lucide-react';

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
    <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          Verificación Merkle Root (SHA-256)
        </h3>
        {is_auditable && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            Auditable
          </span>
        )}
      </div>

      {/* Hash box */}
      <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
        <code className="flex-1 text-xs font-mono text-gray-800 break-all leading-relaxed">
          {merkle_root}
        </code>
        <button
          onClick={handleCopy}
          aria-label="Copiar Merkle Root"
          className="flex-shrink-0 p-1.5 rounded hover:bg-gray-200 transition-colors"
        >
          {copied ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <Copy className="w-4 h-4 text-gray-500" />
          )}
        </button>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-gray-500">
        <span>
          <strong className="text-gray-700">{events_verified.toLocaleString('es-AR')}</strong>{' '}
          eventos verificados
        </span>
        {report_hash && (
          <span className="truncate max-w-xs">
            Report hash:{' '}
            <code className="font-mono text-gray-600">{report_hash.slice(0, 16)}…</code>
          </span>
        )}
      </div>
    </div>
  );
}
