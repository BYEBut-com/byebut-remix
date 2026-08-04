/**
 * LegalChangeNotifier.tsx
 *
 * Sistema de notificaciones de cambios en documentos legales.
 * Alerta a los usuarios cuando hay cambios importantes en políticas y requiere re-aceptación.
 */

import { useState, useEffect } from 'react';
import { AlertTriangle, FileText, Calendar, ExternalLink, X, Check, Clock } from 'lucide-react';

interface LegalChange {
  id: string;
  documentType: 'privacy_policy' | 'terms_of_service' | 'cookies_policy' | 'gdpr_info';
  documentName: string;
  version: string;
  previousVersion: string;
  changeDate: string;
  effectiveDate: string;
  changeType: 'minor' | 'substantial';
  summary: string;
  details: string[];
  requiresReacceptance: boolean;
  documentRoute: string;
}

// Mock data - would come from backend API
const MOCK_CHANGES: LegalChange[] = [
  {
    id: 'change-001',
    documentType: 'privacy_policy',
    documentName: 'Política de Privacidad',
    version: '1.1',
    previousVersion: '1.0',
    changeDate: '2026-08-02',
    effectiveDate: '2026-08-15',
    changeType: 'substantial',
    summary: 'Actualización importante sobre retención de datos y derechos del menor al cumplir 18 años.',
    details: [
      'Se amplía de 30 a 90 días el período de retención después de cerrar cuenta',
      'Se añaden detalles específicos sobre transferencia de control al cumplir 18 años',
      'Se actualiza la sección de cumplimiento legal internacional',
      'Se aclara el proceso de exportación de datos para menores adultos'
    ],
    requiresReacceptance: true,
    documentRoute: '/privacy'
  }
];

interface LegalChangeNotifierProps {
  currentDocumentVersions?: Record<string, string>;
  onAcknowledge?: (changeId: string) => void;
  onReacceptRequired?: (documentType: string) => void;
}

export default function LegalChangeNotifier({
  currentDocumentVersions = {},
  onAcknowledge,
  onReacceptRequired
}: LegalChangeNotifierProps) {
  const [changes, setChanges] = useState<LegalChange[]>([]);
  const [dismissedChanges, setDismissedChanges] = useState<Set<string>>(new Set());
  const [activeChange, setActiveChange] = useState<LegalChange | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadChanges();
  }, []);

  const loadChanges = async () => {
    setLoading(true);
    try {
      // In production, this would fetch from API
      // const res = await fetch('/api/legal/changes');
      // const data = await res.json();
      
      // Filter changes that require user attention
      const pendingChanges = MOCK_CHANGES.filter(
        change => !dismissedChanges.has(change.id)
      );
      
      setChanges(pendingChanges);
    } catch (error) {
      console.error('Error loading legal changes:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = (changeId: string) => {
    const newDismissed = new Set(dismissedChanges);
    newDismissed.add(changeId);
    setDismissedChanges(newDismissed);
    setChanges(prev => prev.filter(c => c.id !== changeId));
    onAcknowledge?.(changeId);
  };

  const handleViewChange = (change: LegalChange) => {
    setActiveChange(change);
  };

  const handleReaccept = () => {
    if (activeChange?.requiresReacceptance) {
      onReacceptRequired?.(activeChange.documentType);
      handleDismiss(activeChange.id);
      setActiveChange(null);
    }
  };

  if (loading) return null;

  // Show banner if there are pending changes
  if (changes.length === 0 && !activeChange) return null;

  return (
    <>
      {/* Change Banner */}
      {changes.length > 0 && !activeChange && (
        <div className="fixed top-20 left-4 right-4 md:left-auto md:right-4 md:w-96 z-50">
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl shadow-lg p-4 animate-slideDown">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-500/20 rounded-xl shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-bold text-amber-900 text-sm">
                  Actualización de Documentos Legales
                </h4>
                <p className="text-amber-700 text-xs mt-1">
                  {changes.length} cambio{changes.length > 1 ? 's' : ''} importante{changes.length > 1 ? 's' : ''} en políticas de ByeBut
                </p>
                <div className="flex items-center gap-2 mt-3">
                  <button
                    onClick={() => handleViewChange(changes[0])}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg transition-colors"
                  >
                    Ver cambios
                  </button>
                  <button
                    onClick={() => handleDismiss(changes[0].id)}
                    className="px-3 py-1.5 text-amber-700 hover:text-amber-900 text-xs font-medium transition-colors"
                  >
                    Descartar
                  </button>
                </div>
              </div>
              <button
                onClick={() => handleDismiss(changes[0].id)}
                className="text-amber-400 hover:text-amber-600 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Detail Modal */}
      {activeChange && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-6">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-amber-500/20 rounded-xl">
                    <FileText className="w-6 h-6 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-white">{activeChange.documentName}</h3>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-slate-400 text-xs flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {activeChange.changeDate}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        activeChange.changeType === 'substantial'
                          ? 'bg-red-500/20 text-red-400'
                          : 'bg-blue-500/20 text-blue-400'
                      }`}>
                        {activeChange.changeType === 'substantial' ? 'CAMBIO IMPORTANTE' : 'CAMBIO MENOR'}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setActiveChange(null)}
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              {/* Version Info */}
              <div className="bg-slate-50 rounded-xl p-4 mb-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 font-medium mb-1">Versión anterior</p>
                    <p className="text-slate-900 font-bold">{activeChange.previousVersion}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 font-medium mb-1">Nueva versión</p>
                    <p className="text-slate-900 font-bold">{activeChange.version}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 font-medium mb-1">Fecha de cambio</p>
                    <p className="text-slate-900 font-bold">{activeChange.changeDate}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 font-medium mb-1">Vigencia desde</p>
                    <p className="text-slate-900 font-bold">{activeChange.effectiveDate}</p>
                  </div>
                </div>
              </div>

              {/* Summary */}
              <div className="mb-6">
                <h4 className="font-bold text-slate-900 mb-2">Resumen del cambio</h4>
                <p className="text-slate-700 leading-relaxed">{activeChange.summary}</p>
              </div>

              {/* Details */}
              <div className="mb-6">
                <h4 className="font-bold text-slate-900 mb-3">Detalles específicos</h4>
                <ul className="space-y-2">
                  {activeChange.details.map((detail, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-slate-700">
                      <span className="w-1.5 h-1.5 bg-amber-500 rounded-full mt-2 shrink-0" />
                      {detail}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Reacceptance Notice */}
              {activeChange.requiresReacceptance && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-amber-600 mt-0.5" />
                    <div>
                      <p className="font-bold text-amber-900 text-sm">Requiere re-aceptación</p>
                      <p className="text-amber-700 text-xs mt-1">
                        Este cambio es sustancial y requiere que aceptes nuevamente los términos.
                        Tienes hasta el {activeChange.effectiveDate} para revisar y aceptar.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-slate-200 flex items-center justify-between">
              <a
                href={activeChange.documentRoute}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-600 hover:text-slate-900 text-sm flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Ver documento completo
              </a>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => handleDismiss(activeChange.id)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-900 text-sm font-medium transition-colors"
                >
                  Descartar
                </button>
                {activeChange.requiresReacceptance && (
                  <button
                    onClick={handleReaccept}
                    className="px-6 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition-colors text-sm flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Re-aceptar términos
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}