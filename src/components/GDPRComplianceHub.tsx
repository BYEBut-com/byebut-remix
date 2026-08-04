/**
 * GDPRComplianceHub.tsx
 *
 * Central GDPR compliance page that integrates:
 * - GDPRConsentManager (consent management)
 * - GDPRDataPortability (export + deletion)
 *
 * Can be embedded in the FamilyDashboard or as a standalone route.
 */

import { useState } from 'react';
import {
  ShieldCheck,
  FileText,
  Download,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Lock,
  Info,
  CheckCircle2,
} from 'lucide-react';
import GDPRConsentManager from './GDPRConsentManager';
import GDPRDataPortability from './GDPRDataPortability';

type TabId = 'consent' | 'portability';

export default function GDPRComplianceHub() {
  const [activeTab, setActiveTab] = useState<TabId>('consent');
  const [showLegalInfo, setShowLegalInfo] = useState(false);

  const tabs: { id: TabId; label: string; icon: any; description: string }[] = [
    {
      id: 'consent',
      label: 'Consentimientos',
      icon: FileText,
      description: 'Gestiona tus consentimientos versionados (GDPR Art. 7)',
    },
    {
      id: 'portability',
      label: 'Mis Datos',
      icon: Download,
      description: 'Exporta o elimina tus datos (GDPR Art. 17 & 20)',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <ShieldCheck className="w-5 h-5 text-orange-500" />
            <h2 className="text-xl font-black font-display text-white">
              Centro de Privacidad GDPR
            </h2>
          </div>
          <p className="text-sm text-slate-400 font-sans">
            Herramientas de gestión de datos en desarrollo. Implementación parcial de normas GDPR.
          </p>
        </div>

        <a
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold text-slate-300 transition-all flex items-center gap-1.5 shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Documentos legales
        </a>
      </div>

      {/* Architecture notice */}
      <div className="p-4 bg-amber-950/40 border border-amber-800/50 rounded-2xl flex items-start gap-3">
        <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-300 font-sans">
          <strong className="text-amber-200">Estado de Implementación:</strong> El sistema de gestión de datos está en desarrollo. 
          Actualmente ofrecemos herramientas básicas de exportación y eliminación de datos de cuenta. 
          La arquitectura LocalFirst para datos de actividad de menores está planificada pero no completamente implementada.
        </div>
      </div>

      {/* Tab navigation */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-1.5 flex gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                isActive
                  ? 'bg-orange-500 text-white shadow-md'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="text-[10px] opacity-70 hidden sm:inline">{tab.description}</span>
            </button>
          );
        })}
      </div>

      {/* Content area */}
      <div>
        {activeTab === 'consent' && <GDPRConsentManager />}
        {activeTab === 'portability' && <GDPRDataPortability />}
      </div>

      {/* Legal framework info (collapsible) */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden">
        <button
          onClick={() => setShowLegalInfo(!showLegalInfo)}
          className="w-full p-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-800/50 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-slate-400" />
            <h4 className="text-sm font-bold text-slate-300">Marco legal y cumplimiento</h4>
          </div>
          {showLegalInfo ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {showLegalInfo && (
          <div className="px-4 pb-4 space-y-3 text-xs text-slate-400 font-sans">
            <div className="p-3 bg-slate-800/50 rounded-xl space-y-2">
              <h5 className="font-bold text-slate-300">
                GDPR - Reglamento General de Protección de Datos (UE) 2016/679
              </h5>
              <p className="text-amber-400/80 italic mb-2">
                Nota: Implementación parcial en desarrollo. Los siguientes artículos están parcialmente implementados o planificados.
              </p>
              <ul className="space-y-1.5">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                  <span>
                    <strong>Art. 7</strong> - Condiciones para el consentimiento (versión, registro,
                    revocación) - <span className="text-amber-400">En desarrollo</span>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                  <span>
                    <strong>Art. 8</strong> - Consentimiento parental para servicios de la sociedad
                    de la información - <span className="text-amber-400">Planificado</span>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                  <span>
                    <strong>Art. 17</strong> - Derecho al olvido / supresión (con período de gracia
                    de 30 días) - <span className="text-emerald-400">Implementado básico</span>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                  <span>
                    <strong>Art. 20</strong> - Portabilidad de datos (exportación en formato JSON
                    estructurado) - <span className="text-emerald-400">Implementado básico</span>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                  <span>
                    <strong>Art. 25</strong> - Privacidad desde el diseño y por defecto
                    (arquitectura LocalFirst) - <span className="text-amber-400">En desarrollo</span>
                  </span>
                </li>
              </ul>
            </div>

            <div className="p-3 bg-slate-800/50 rounded-xl space-y-2">
              <h5 className="font-bold text-slate-300">Documentación de cumplimiento</h5>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/ropa"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-700/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  RoPA (Registro de Actividades)
                </a>
                <a
                  href="/dpia"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-700/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  DPIA (Evaluación de Impacto)
                </a>
                <a
                  href="/dpa"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-700/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  Subprocesadores
                </a>
                <a
                  href="/breach"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-700/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  Procedimiento de Brechas
                </a>
                <a
                  href="/transfers"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-700/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  Transferencias Internacionales
                </a>
                <a
                  href="/retention"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-slate-700/50 rounded-lg text-[11px] text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  Retención de Datos
                </a>
              </div>
            </div>

            <p className="text-[10px] text-slate-500">
              Versión 1.0 - 25 Julio 2026. Este es un centro de ejercicio de derechos. No
              constituye asesoramiento legal. Consulta con un abogado especializado para
              cuestiones específicas.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

