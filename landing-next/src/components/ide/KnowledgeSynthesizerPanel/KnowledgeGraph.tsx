'use client';

import React, { useState } from 'react';
import { Network, Database, Book, Shield, Zap } from 'lucide-react';
import type { IaeaPublication, NuclearProtocol } from './types';

interface KnowledgeGraphProps {
  publications?: IaeaPublication[];
  protocols?: NuclearProtocol[];
  category?: string;
}

export function KnowledgeGraph({
  publications = [],
  protocols = [],
  category = 'climate',
}: KnowledgeGraphProps) {
  const [selectedNode, setSelectedNode] = useState<{
    id: string;
    label: string;
    type: string;
    details: string;
  } | null>(null);

  // Nodes derivation
  const rootNode = {
    id: 'root-iaea',
    label: `IAEA: ${category.toUpperCase()}`,
    type: 'root',
    details: `Categoría central de conocimiento nuclear y estándares internacionales (${category})`,
  };

  const pubNodes = publications.slice(0, 6).map((p, idx) => ({
    id: `pub-${p.publication_id || idx}`,
    label: p.title.length > 28 ? p.title.slice(0, 25) + '...' : p.title,
    type: 'publication',
    details: `Autores: ${p.authors.join(', ')} | Confianza: ${(p.confidence_score * 100).toFixed(0)}%`,
  }));

  const protoNodes = protocols.slice(0, 4).map((pr, idx) => ({
    id: `proto-${pr.protocol_id || idx}`,
    label: pr.name.length > 26 ? pr.name.slice(0, 23) + '...' : pr.name,
    type: 'protocol',
    details: `${pr.description} | Efectividad: ${(pr.effectiveness_score * 100).toFixed(0)}%`,
  }));

  return (
    <div className="flex flex-col h-full bg-[#0B0F19] p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
        <div className="flex items-center gap-2">
          <Network className="text-purple-400" size={18} />
          <div>
            <h3 className="text-sm font-semibold text-white">IAEA Nuclear Knowledge Graph</h3>
            <p className="text-xs text-slate-400">
              Relaciones semánticas, publicaciones y protocolos isotópicos
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="flex items-center gap-1 text-purple-400">
            <span className="w-2 h-2 rounded-full bg-purple-500" /> Root
          </span>
          <span className="flex items-center gap-1 text-blue-400">
            <span className="w-2 h-2 rounded-full bg-blue-500" /> Publicaciones
          </span>
          <span className="flex items-center gap-1 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Protocolos
          </span>
        </div>
      </div>

      {/* SVG Interactive Canvas */}
      <div className="flex-1 min-h-[360px] bg-slate-950/70 border border-slate-800/80 rounded-xl relative overflow-hidden flex items-center justify-center">
        <svg className="w-full h-full absolute inset-0 pointer-events-none">
          <defs>
            <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.1" />
            </linearGradient>
          </defs>

          {/* Central radial lines */}
          <line
            x1="50%"
            y1="50%"
            x2="25%"
            y2="25%"
            stroke="url(#lineGrad)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <line
            x1="50%"
            y1="50%"
            x2="75%"
            y2="25%"
            stroke="url(#lineGrad)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <line
            x1="50%"
            y1="50%"
            x2="20%"
            y2="70%"
            stroke="url(#lineGrad)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <line
            x1="50%"
            y1="50%"
            x2="80%"
            y2="70%"
            stroke="url(#lineGrad)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <line
            x1="50%"
            y1="50%"
            x2="50%"
            y2="15%"
            stroke="url(#lineGrad)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <line
            x1="50%"
            y1="50%"
            x2="50%"
            y2="85%"
            stroke="url(#lineGrad)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        </svg>

        {/* Central Core Node */}
        <button
          onClick={() => setSelectedNode(rootNode)}
          className="absolute z-10 p-3.5 rounded-2xl bg-gradient-to-br from-purple-600/30 to-indigo-700/40 border border-purple-500/60 text-purple-200 shadow-xl shadow-purple-500/10 hover:scale-105 transition-all text-center group cursor-pointer"
          style={{ top: 'calc(50% - 35px)', left: 'calc(50% - 80px)', width: '160px' }}
        >
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-white mb-0.5">
            <Zap size={14} className="text-amber-400 animate-pulse" />
            {rootNode.label}
          </div>
          <div className="text-[10px] text-purple-300/80">Núcleo IAEA</div>
        </button>

        {/* Publication Nodes */}
        {pubNodes.map((node, i) => {
          const angles = [30, 90, 150, 210, 270, 330];
          const rad = (angles[i % angles.length] * Math.PI) / 180;
          const radius = 130;
          const left = `calc(50% + ${Math.cos(rad) * radius}px - 60px)`;
          const top = `calc(50% + ${Math.sin(rad) * radius}px - 25px)`;

          return (
            <button
              key={node.id}
              onClick={() => setSelectedNode(node)}
              className="absolute z-10 p-2 rounded-xl bg-blue-950/40 border border-blue-600/40 text-blue-200 shadow-md hover:border-blue-400 hover:scale-105 transition-all text-left cursor-pointer w-[120px]"
              style={{ left, top }}
            >
              <div className="flex items-center gap-1 text-[11px] font-medium text-white truncate">
                <Book size={11} className="text-blue-400 shrink-0" />
                <span className="truncate">{node.label}</span>
              </div>
              <div className="text-[9px] text-blue-300/70 truncate mt-0.5">Publicación</div>
            </button>
          );
        })}

        {/* Protocol Nodes */}
        {protoNodes.map((node, i) => {
          const angles = [60, 120, 240, 300];
          const rad = (angles[i % angles.length] * Math.PI) / 180;
          const radius = 175;
          const left = `calc(50% + ${Math.cos(rad) * radius}px - 65px)`;
          const top = `calc(50% + ${Math.sin(rad) * radius}px - 25px)`;

          return (
            <button
              key={node.id}
              onClick={() => setSelectedNode(node)}
              className="absolute z-10 p-2 rounded-xl bg-emerald-950/40 border border-emerald-600/40 text-emerald-200 shadow-md hover:border-emerald-400 hover:scale-105 transition-all text-left cursor-pointer w-[130px]"
              style={{ left, top }}
            >
              <div className="flex items-center gap-1 text-[11px] font-medium text-white truncate">
                <Shield size={11} className="text-emerald-400 shrink-0" />
                <span className="truncate">{node.label}</span>
              </div>
              <div className="text-[9px] text-emerald-300/70 truncate mt-0.5">Protocolo</div>
            </button>
          );
        })}

        {pubNodes.length === 0 && (
          <div className="text-center p-6 text-slate-500 text-xs">
            Haz clic en &quot;Scrap Publications&quot; o &quot;Extract Protocols&quot; en la pestaña
            IAEA para poblar nodos del grafo en tiempo real.
          </div>
        )}
      </div>

      {/* Node Inspector Drawer */}
      {selectedNode && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white">{selectedNode.label}</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-purple-950/60 text-purple-300 border border-purple-800/40">
                {selectedNode.type}
              </span>
            </div>
            <p className="text-xs text-slate-400">{selectedNode.details}</p>
          </div>
          <button
            onClick={() => setSelectedNode(null)}
            className="text-xs text-slate-500 hover:text-slate-300 px-2 py-1 rounded bg-slate-800"
          >
            Cerrar
          </button>
        </div>
      )}
    </div>
  );
}

export default KnowledgeGraph;
