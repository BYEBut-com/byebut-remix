'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Package, Download, CheckCircle, AlertTriangle, RefreshCw, Info } from 'lucide-react';

interface Pack {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  installed: boolean;
  capabilities: string[];
}

const PACKS: Pack[] = [
  {
    id: 'byebut-core',
    name: 'ByeBut Core',
    description: 'Pack esencial con capacidades base del sistema',
    version: '1.0.0',
    author: 'ByeBut',
    installed: true,
    capabilities: ['identity', 'carbon', 'security'],
  },
  {
    id: 'byebut-ide',
    name: 'ByeBut IDE',
    description: 'Herramientas de desarrollo integradas',
    version: '1.0.0',
    author: 'ByeBut',
    installed: false,
    capabilities: ['code_analysis', 'inline_hints', 'smart_hover'],
  },
  {
    id: 'byebut-esg',
    name: 'ByeBut ESG',
    description: 'Capacidades de reporting ESG y MRV',
    version: '1.0.0',
    author: 'ByeBut',
    installed: false,
    capabilities: ['carbon_tracking', 'esrs_export', 'audit_log'],
  },
];

export default function MarketplacePage() {
  const { user } = useAuth();
  const [packs] = useState<Pack[]>(PACKS);

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <Package className="w-16 h-16 mx-auto mb-4 text-slate-400" />
          <p className="text-slate-300">Autenticación requerida</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-12">
          <h1 className="text-4xl font-bold text-white mb-4 flex items-center gap-3">
            <Package className="w-10 h-10 text-emerald-400" />
            Marketplace de Packs
          </h1>
          <p className="text-slate-400 text-lg">
            Packs de capacidades para extender el sistema ByeBut
          </p>
        </div>



        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {packs.map((pack) => (
            <div
              key={pack.id}
              className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-6"
            >
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono text-slate-400">{pack.version}</span>
                  {pack.installed && (
                    <div className="flex items-center gap-1 text-emerald-400">
                      <CheckCircle className="w-4 h-4" />
                      <span className="text-xs">Instalado</span>
                    </div>
                  )}
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">{pack.name}</h3>
                <p className="text-sm text-slate-400 mb-2">{pack.description}</p>
                <p className="text-xs text-slate-500">Por {pack.author}</p>
              </div>

              <div className="mb-4">
                <h4 className="text-xs font-semibold text-slate-400 mb-2">Capacidades</h4>
                <div className="flex flex-wrap gap-2">
                  {pack.capabilities.map((cap) => (
                    <span
                      key={cap}
                      className="text-xs px-2 py-1 rounded-full bg-white/10 text-slate-300"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-sm">
                {pack.installed ? (
                  <div className="flex items-center gap-2 text-emerald-400">
                    <CheckCircle className="w-4 h-4" />
                    <span>Instalado</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-slate-400">
                    <Info className="w-4 h-4" />
                    <span>Disponible</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
