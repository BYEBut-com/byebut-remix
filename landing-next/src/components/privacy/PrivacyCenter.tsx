/**
 * PrivacyCenter.tsx
 *
 * Centro de Privacidad Unificado - Dashboard GDPR completo
 * Integra todas las herramientas de privacidad y gestión de datos en un solo lugar.
 */

import { useState, useEffect, lazy, Suspense } from 'react';
import {
  ShieldCheck,
  Download,
  Trash2,
  FileText,
  Cookie,
  Settings,
  Users,
  Lock,
  Eye,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Clock,
  Database,
  Globe,
  BarChart3,
  Heart,
  Info,
  GitBranch,
} from 'lucide-react';
import { meApi, type DeletionRequest } from '@/lib/api';
import { translations, Language } from '@/data/i18n';

// Lazy-load archived components (only loaded when needed)
// const LegalVersionHistory = lazy(() => import('./archived/LegalVersionHistory'));
// const LegalLanguageSelector = lazy(() => import('./archived/LegalLanguageSelector'));

type PrivacyTab = 'overview' | 'consents' | 'data' | 'cookies' | 'gdpr' | 'history' | 'language';

interface PrivacyCenterProps {
  currentLang?: Language;
}

export default function PrivacyCenter({ currentLang = 'es' }: PrivacyCenterProps) {
  const t = (translations[currentLang] as Record<string, any>).privacy || {};
  const common = (translations[currentLang] as Record<string, any>).common || {};
  const [activeTab, setActiveTab] = useState<PrivacyTab>('overview');
  const [deletionRequest, setDeletionRequest] = useState<DeletionRequest | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Mock data - would come from API
  const consentStats = {
    total: 5,
    accepted: 3,
    pending: 2,
    lastUpdated: '2026-08-01',
  };

  const dataStats = {
    exportCount: 2,
    lastExport: '2026-07-28',
    dataCategories: 4,
  };

  useEffect(() => {
    loadDeletionStatus();
  }, []);

  const loadDeletionStatus = async () => {
    try {
      const res = await meApi.deletionStatus();
      if (!res.error) {
        setDeletionRequest(res.data?.deletionRequest || null);
      }
    } catch (err) {
      console.error('Error loading deletion status:', err);
    }
  };

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const tabs = [
    { id: 'overview' as PrivacyTab, label: t.overview, icon: ShieldCheck },
    { id: 'consents' as PrivacyTab, label: t.consents, icon: Users },
    { id: 'data' as PrivacyTab, label: t.data, icon: Database },
    { id: 'cookies' as PrivacyTab, label: t.cookies, icon: Cookie },
    { id: 'gdpr' as PrivacyTab, label: t.gdpr, icon: Globe },
    { id: 'history' as PrivacyTab, label: 'Historial', icon: GitBranch },
    { id: 'language' as PrivacyTab, label: 'Idioma', icon: Globe },
  ];

  const legalDocuments = [
    { title: 'Política de Privacidad', route: '/privacy', icon: Lock },
    { title: 'Términos y Condiciones', route: '/terms', icon: FileText },
    { title: t.cookies, route: '/cookies', icon: Cookie },
    { title: 'Información GDPR', route: '/gdpr', icon: Globe },
    { title: 'Política de Retención', route: '/retention', icon: Clock },
    { title: 'Guía Consentimiento', route: '/consent-guide', icon: Heart },
  ];

  const technicalDocuments = [
    { title: t.dataProcessing, route: '/ropa', icon: BarChart3 },
    { title: t.impactAssessment, route: '/dpia', icon: AlertTriangle },
    { title: t.processingAgreements, route: '/dpa', icon: FileText },
    { title: t.breachProcedure, route: '/breach', icon: AlertTriangle },
    { title: t.internationalTransfers, route: '/transfers', icon: Globe },
    { title: t.faqPrivacy, route: '/faq', icon: Info },
  ];

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-md overflow-hidden">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl border shadow-lg text-sm font-semibold max-w-sm ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Header */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-6 md:p-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-3 bg-orange-500/20 rounded-xl">
            <ShieldCheck className="w-6 h-6 text-orange-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">
              {currentLang === 'es'
                ? 'Centro de Privacidad'
                : currentLang === 'en'
                  ? 'Privacy Center'
                  : 'Centro de Privacidade'}
            </h1>
            <p className="text-slate-400 text-sm">
              {currentLang === 'es'
                ? 'Gestión completa de tus datos y consentimientos'
                : currentLang === 'en'
                  ? 'Complete management of your data and consents'
                  : 'Gerenciamento completo de seus dados e consentimentos'}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 bg-slate-50">
        <div className="flex overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'text-orange-600 border-b-2 border-orange-600 bg-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6 md:p-8">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 rounded-2xl p-5 border border-emerald-200">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-emerald-500/20 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  </div>
                  <span className="text-emerald-800 font-bold text-lg">
                    {consentStats.accepted}/{consentStats.total}
                  </span>
                </div>
                <p className="text-emerald-700 text-sm font-medium">Consentimientos activos</p>
                <p className="text-emerald-600 text-xs mt-1">
                  Actualizado: {consentStats.lastUpdated}
                </p>
              </div>

              <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl p-5 border border-blue-200">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-blue-500/20 rounded-lg">
                    <Download className="w-5 h-5 text-blue-600" />
                  </div>
                  <span className="text-blue-800 font-bold text-lg">{dataStats.exportCount}</span>
                </div>
                <p className="text-blue-700 text-sm font-medium">Exportaciones realizadas</p>
                <p className="text-blue-600 text-xs mt-1">Última: {dataStats.lastExport}</p>
              </div>

              <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-2xl p-5 border border-amber-200">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2 bg-amber-500/20 rounded-lg">
                    <Database className="w-5 h-5 text-amber-600" />
                  </div>
                  <span className="text-amber-800 font-bold text-lg">
                    {dataStats.dataCategories}
                  </span>
                </div>
                <p className="text-amber-700 text-sm font-medium">Categorías de datos</p>
                <p className="text-amber-600 text-xs mt-1">Almacenadas en tus dispositivos</p>
              </div>
            </div>

            {/* Quick Actions */}
            <div>
              <h3 className="text-lg font-bold text-slate-900 mb-4">Acciones Rápidas</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  onClick={() => setActiveTab('data')}
                  className="flex items-center gap-3 p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors text-left"
                >
                  <div className="p-2 bg-blue-500/20 rounded-lg">
                    <Download className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Exportar mis datos</p>
                    <p className="text-xs text-slate-600">
                      Descargar todos tus datos en formato JSON
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 ml-auto" />
                </button>

                <button
                  onClick={() => setActiveTab('consents')}
                  className="flex items-center gap-3 p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors text-left"
                >
                  <div className="p-2 bg-emerald-500/20 rounded-lg">
                    <Users className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Gestionar consentimientos</p>
                    <p className="text-xs text-slate-600">Revisar y cambiar tus preferencias</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 ml-auto" />
                </button>

                <button
                  onClick={() => setActiveTab('cookies')}
                  className="flex items-center gap-3 p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors text-left"
                >
                  <div className="p-2 bg-orange-500/20 rounded-lg">
                    <Cookie className="w-5 h-5 text-orange-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Configurar cookies</p>
                    <p className="text-xs text-slate-600">Gestionar preferencias de cookies</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 ml-auto" />
                </button>

                <button
                  onClick={() => setActiveTab('gdpr')}
                  className="flex items-center gap-3 p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors text-left"
                >
                  <div className="p-2 bg-purple-500/20 rounded-lg">
                    <Globe className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Derechos GDPR</p>
                    <p className="text-xs text-slate-600">
                      Ejercer tus derechos de protección de datos
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 ml-auto" />
                </button>
              </div>
            </div>

            {/* Legal Documents */}
            <div>
              <h3 className="text-lg font-bold text-slate-900 mb-4">Documentos Legales</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {legalDocuments.map((doc) => (
                  <a
                    key={doc.route}
                    href={doc.route}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors"
                  >
                    <div className="p-2 bg-slate-200 rounded-lg">
                      <doc.icon className="w-5 h-5 text-slate-600" />
                    </div>
                    <span className="font-medium text-slate-900">{doc.title}</span>
                    <ExternalLink className="w-4 h-4 text-slate-400 ml-auto" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'consents' && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-blue-900">Gestión de Consentimientos</p>
                  <p className="text-sm text-blue-700 mt-1">
                    Aquí puedes revisar y cambiar tus consentimientos en cualquier momento. Los
                    cambios se aplican inmediatamente.
                  </p>
                </div>
              </div>
            </div>

            <div className="text-center py-12">
              <Users className="w-16 h-16 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-slate-900 mb-2">Gestión de Consentimientos</h3>
              <p className="text-slate-600 mb-4">
                Esta sección se conectará con el componente ConsentModal
              </p>
              <button
                onClick={() => setActiveTab('overview')}
                className="px-6 py-2 bg-slate-900 text-white rounded-xl font-medium hover:bg-slate-800 transition-colors"
              >
                Volver al resumen
              </button>
            </div>
          </div>
        )}

        {activeTab === 'data' && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-blue-900">Portabilidad y Eliminación de Datos</p>
                  <p className="text-sm text-blue-700 mt-1">
                    Ejerce tus derechos GDPR para exportar tus datos o solicitar su eliminación.
                  </p>
                </div>
              </div>
            </div>

            <div className="text-center py-12">
              <Database className="w-16 h-16 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-slate-900 mb-2">Gestión de Datos</h3>
              <p className="text-slate-600 mb-4">
                Esta sección se conectará con GDPRDataPortability
              </p>
              <button
                onClick={() => setActiveTab('overview')}
                className="px-6 py-2 bg-slate-900 text-white rounded-xl font-medium hover:bg-slate-800 transition-colors"
              >
                Volver al resumen
              </button>
            </div>
          </div>
        )}

        {activeTab === 'cookies' && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-blue-900">Preferencias de Cookies</p>
                  <p className="text-sm text-blue-700 mt-1">
                    Gestiona qué cookies permitimos en el sitio web de ByeBut.
                  </p>
                </div>
              </div>
            </div>

            <div className="text-center py-12">
              <Cookie className="w-16 h-16 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-slate-900 mb-2">Configuración de Cookies</h3>
              <p className="text-slate-600 mb-4">Esta sección se conectará con CookieBanner</p>
              <button
                onClick={() => setActiveTab('overview')}
                className="px-6 py-2 bg-slate-900 text-white rounded-xl font-medium hover:bg-slate-800 transition-colors"
              >
                Volver al resumen
              </button>
            </div>
          </div>
        )}

        {activeTab === 'gdpr' && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-blue-900">Documentación Técnica GDPR</p>
                  <p className="text-sm text-blue-700 mt-1">
                    Accede a todos los documentos técnicos de cumplimiento GDPR.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900 mb-4">Documentos Técnicos</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {technicalDocuments.map((doc) => (
                  <a
                    key={doc.route}
                    href={doc.route}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors"
                  >
                    <div className="p-2 bg-slate-200 rounded-lg">
                      <doc.icon className="w-5 h-5 text-slate-600" />
                    </div>
                    <span className="font-medium text-slate-900">{doc.title}</span>
                    <ExternalLink className="w-4 h-4 text-slate-400 ml-auto" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-blue-900">Historial de Cambios Legales</p>
                  <p className="text-sm text-blue-700 mt-1">
                    Revisa el historial completo de versiones de todos los documentos legales de
                    ByeBut.
                  </p>
                </div>
              </div>
            </div>

            <Suspense fallback={null}>
              {/* <LegalVersionHistory /> */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-slate-600 text-sm">
                  Historial de versiones no disponible temporalmente
                </p>
              </div>
            </Suspense>
          </div>
        )}

        {activeTab === 'language' && (
          <div className="space-y-6">
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-blue-900">Configuración de Idioma</p>
                  <p className="text-sm text-blue-700 mt-1">
                    Selecciona el idioma preferido para los documentos legales. Esto ayuda a cumplir
                    con las leyes locales de cada región.
                  </p>
                </div>
              </div>
            </div>

            <Suspense fallback={null}>
              {/* <LegalLanguageSelector /> */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-slate-600 text-sm">
                  Selector de idioma no disponible temporalmente
                </p>
              </div>
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
}
