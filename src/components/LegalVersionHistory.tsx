/**
 * LegalVersionHistory.tsx
 *
 * Historial de versiones de políticas legales.
 * Muestra el historial de cambios de todos los documentos legales.
 */

import { useState, useEffect } from 'react';
import { FileText, Calendar, GitBranch, ChevronDown, ChevronUp, ExternalLink, Filter } from 'lucide-react';

interface VersionEntry {
  id: string;
  documentType: 'privacy_policy' | 'terms_of_service' | 'cookies_policy' | 'gdpr_info';
  documentName: string;
  version: string;
  releaseDate: string;
  changeType: 'minor' | 'substantial';
  summary: string;
  changes: string[];
  documentRoute: string;
}

// Mock data - would come from backend API
const VERSION_HISTORY: VersionEntry[] = [
  {
    id: 'ver-001',
    documentType: 'privacy_policy',
    documentName: 'Política de Privacidad',
    version: '1.1',
    releaseDate: '2026-08-02',
    changeType: 'substantial',
    summary: 'Actualización importante sobre retención de datos y derechos del menor.',
    changes: [
      'Ampliación de período de retención de 30 a 90 días',
      'Detalles específicos sobre transferencia de control al cumplir 18 años',
      'Actualización de sección de cumplimiento legal internacional',
      'Clarificación del proceso de exportación de datos'
    ],
    documentRoute: '/privacy'
  },
  {
    id: 'ver-002',
    documentType: 'privacy_policy',
    documentName: 'Política de Privacidad',
    version: '1.0',
    releaseDate: '2026-07-22',
    changeType: 'minor',
    summary: 'Versión inicial de la política de privacidad LocalFirst.',
    changes: [
      'Definición de arquitectura LocalFirst',
      'Descripción de datos que permanecen en dispositivos',
      'Detalles de cumplimiento legal GDPR, COPPA, LGPD',
      'Procedimientos de portabilidad y eliminación'
    ],
    documentRoute: '/privacy'
  },
  {
    id: 'ver-003',
    documentType: 'terms_of_service',
    documentName: 'Términos y Condiciones',
    version: '1.0',
    releaseDate: '2026-07-22',
    changeType: 'minor',
    summary: 'Versión inicial de términos y condiciones para menores.',
    changes: [
      'Definición de responsabilidades de ByeBut y usuarios',
      'Modelo de consentimiento parental por edad',
      'Arquitectura LocalFirst y responsabilidades de datos',
      'Cumplimiento con leyes de protección de menores'
    ],
    documentRoute: '/terms'
  },
  {
    id: 'ver-004',
    documentType: 'cookies_policy',
    documentName: 'Política de Cookies',
    version: '1.0',
    releaseDate: '2026-08-02',
    changeType: 'minor',
    summary: 'Versión inicial de política de cookies GDPR-compliant.',
    changes: [
      'Definición de tipos de cookies utilizadas',
      'Gestión de preferencias de cookies',
      'Información sobre cookies de terceros',
      'Cumplimiento con normativa de cookies'
    ],
    documentRoute: '/cookies'
  },
  {
    id: 'ver-005',
    documentType: 'gdpr_info',
    documentName: 'Información GDPR',
    version: '1.0',
    releaseDate: '2026-08-02',
    changeType: 'minor',
    summary: 'Versión inicial de información completa GDPR.',
    changes: [
      'Derechos GDPR del usuario',
      'Protección especial para menores',
      'Responsable de tratamiento y contacto',
      'Medidas de seguridad implementadas'
    ],
    documentRoute: '/gdpr'
  }
];

export default function LegalVersionHistory() {
  const [versions, setVersions] = useState<VersionEntry[]>([]);
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'all' | 'substantial' | 'minor'>('all');
  const [selectedDocument, setSelectedDocument] = useState<string>('all');

  useEffect(() => {
    loadVersionHistory();
  }, []);

  const loadVersionHistory = async () => {
    try {
      // In production, this would fetch from API
      // const res = await fetch('/api/legal/versions');
      // const data = await res.json();
      
      setVersions(VERSION_HISTORY);
    } catch (error) {
      console.error('Error loading version history:', error);
    }
  };

  const toggleExpand = (versionId: string) => {
    const newExpanded = new Set(expandedVersions);
    if (newExpanded.has(versionId)) {
      newExpanded.delete(versionId);
    } else {
      newExpanded.add(versionId);
    }
    setExpandedVersions(newExpanded);
  };

  const filteredVersions = versions.filter(version => {
    const matchesFilter = filter === 'all' || version.changeType === filter;
    const matchesDocument = selectedDocument === 'all' || version.documentType === selectedDocument;
    return matchesFilter && matchesDocument;
  });

  const documentTypes = [
    { value: 'all', label: 'Todos los documentos' },
    { value: 'privacy_policy', label: 'Política de Privacidad' },
    { value: 'terms_of_service', label: 'Términos y Condiciones' },
    { value: 'cookies_policy', label: 'Política de Cookies' },
    { value: 'gdpr_info', label: 'Información GDPR' },
  ];

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-md overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-3 bg-purple-500/20 rounded-xl">
            <GitBranch className="w-6 h-6 text-purple-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">Historial de Versiones</h2>
            <p className="text-slate-400 text-sm">Seguimiento de cambios en documentos legales</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedDocument}
              onChange={(e) => setSelectedDocument(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              {documentTypes.map(type => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>
          
          <div className="flex items-center gap-2">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'all' | 'substantial' | 'minor')}
              className="bg-slate-800 border border-slate-700 text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="all">Todos los cambios</option>
              <option value="substantial">Solo importantes</option>
              <option value="minor">Solo menores</option>
            </select>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {filteredVersions.length === 0 ? (
          <div className="text-center py-12">
            <FileText className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-600">No se encontraron versiones con los filtros actuales</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredVersions.map((version) => (
              <div
                key={version.id}
                className="border border-slate-200 rounded-xl overflow-hidden hover:border-slate-300 transition-colors"
              >
                <div className="p-4 flex items-start gap-4">
                  <div className="p-2 bg-slate-100 rounded-lg shrink-0">
                    <FileText className="w-5 h-5 text-slate-600" />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h4 className="font-bold text-slate-900">{version.documentName}</h4>
                        <div className="flex items-center gap-3 mt-1">
                          <span className="text-slate-600 text-sm">v{version.version}</span>
                          <span className="text-slate-400 text-xs flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {version.releaseDate}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                            version.changeType === 'substantial'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}>
                            {version.changeType === 'substantial' ? 'Importante' : 'Menor'}
                          </span>
                        </div>
                      </div>
                      
                      <button
                        onClick={() => toggleExpand(version.id)}
                        className="p-2 hover:bg-slate-100 rounded-lg transition-colors text-slate-400"
                      >
                        {expandedVersions.has(version.id) ? (
                          <ChevronUp className="w-5 h-5" />
                        ) : (
                          <ChevronDown className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                    
                    <p className="text-slate-700 text-sm mt-2">{version.summary}</p>
                    
                    {expandedVersions.has(version.id) && (
                      <div className="mt-4 pt-4 border-t border-slate-200">
                        <h5 className="font-semibold text-slate-900 mb-2">Cambios específicos:</h5>
                        <ul className="space-y-1">
                          {version.changes.map((change, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-slate-700 text-sm">
                              <span className="w-1 h-1 bg-slate-400 rounded-full mt-2 shrink-0" />
                              {change}
                            </li>
                          ))}
                        </ul>
                        
                        <div className="mt-4 pt-4 border-t border-slate-200">
                          <a
                            href={version.documentRoute}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-purple-600 hover:text-purple-700 text-sm font-medium transition-colors"
                          >
                            <ExternalLink className="w-4 h-4" />
                            Ver documento v{version.version}
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 bg-slate-50 border-t border-slate-200">
        <p className="text-slate-600 text-sm text-center">
          Mostrando {filteredVersions.length} de {versions.length} versiones en el historial
        </p>
      </div>
    </div>
  );
}