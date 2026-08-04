import { useState } from 'react';
import { ShieldCheck, FileText, Users, Mail, ChevronRight, ChevronDown, X, Check, ExternalLink } from 'lucide-react';

interface ConsentItem {
  id: string;
  type: 'privacy_policy' | 'terms_of_service' | 'parental_consent' | 'data_sharing' | 'marketing_emails';
  title: string;
  description: string;
  required: boolean;
  details: string[];
  documentRoute?: string; // Ruta al documento legal completo
}

const CONSENTS: ConsentItem[] = [
  {
    id: 'privacy_policy',
    type: 'privacy_policy',
    title: 'Política de Privacidad',
    description: 'Entiendo cómo ByeBut protege mis datos y los de mi familia',
    required: true,
    documentRoute: '/privacy',
    details: [
      'Solo almacenamos metadatos de dispositivos (no historial de navegación)',
      'Los datos de menores se guardan localmente en sus dispositivos',
      'Cumplimos con GDPR, COPPA y leyes de protección de datos',
      'Puedes exportar o eliminar tus datos en cualquier momento'
    ]
  },
  {
    id: 'terms_of_service',
    type: 'terms_of_service',
    title: 'Términos y Condiciones',
    description: 'Acepto los términos de uso del servicio ByeBut',
    required: true,
    documentRoute: '/terms',
    details: [
      'Uso responsable del sistema de control parental',
      'Respeto a la privacidad de los menores',
      'Compromiso de comunicación familiar transparente',
      'Actualizaciones periódicas de términos'
    ]
  },
  {
    id: 'parental_consent',
    type: 'parental_consent',
    title: 'Consentimiento Parental',
    description: 'Confirmo que soy padre/madre/tutor legal',
    required: true,
    documentRoute: '/consent-guide',
    details: [
      'Tengo autoridad legal sobre los menores que voy a monitorear',
      'Compartiré las reglas del sistema con mi familia',
      'Usaré ByeBut como herramienta de apoyo, no de control absoluto',
      'Promuevo el diálogo familiar sobre el uso de tecnología'
    ]
  },
  {
    id: 'data_sharing',
    type: 'data_sharing',
    title: 'Datos Anónimos',
    description: 'Permito compartir datos anónimos para mejorar el servicio',
    required: false,
    documentRoute: '/gdpr',
    details: [
      'Datos anonimizados para análisis de tendencias',
      'Nunca compartimos información personal identificable',
      'Contribuye a mejorar el algoritmo del Swarm',
      'Puedes desactivar esto en cualquier momento'
    ]
  },
  {
    id: 'marketing_emails',
    type: 'marketing_emails',
    title: 'Comunicaciones',
    description: 'Deseo recibir tips y novedades por email',
    required: false,
    details: [
      'Consejos de bienestar digital familiar',
      'Novedades y actualizaciones del servicio',
      'Invitaciones a webinars y talleres',
      'Puedes darte de baja en cualquier momento'
    ]
  }
];

interface ConsentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept: (acceptedConsents: string[]) => void;
  documentVersion?: string;
}

export default function ConsentModal({ isOpen, onClose, onAccept, documentVersion = '1.0' }: ConsentModalProps) {
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [acceptedConsents, setAcceptedConsents] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const toggleExpand = (id: string) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedItems(newExpanded);
  };

  const toggleConsent = (id: string, required: boolean) => {
    if (required) return; // Can't uncheck required consents
    
    const newAccepted = new Set(acceptedConsents);
    if (newAccepted.has(id)) {
      newAccepted.delete(id);
    } else {
      newAccepted.add(id);
    }
    setAcceptedConsents(newAccepted);
  };

  const handleAccept = async () => {
    setLoading(true);
    
    // Include all required consents
    const allAccepted = [
      ...CONSENTS.filter(c => c.required).map(c => c.id),
      ...Array.from(acceptedConsents)
    ];
    
    try {
      await onAccept(allAccepted);
      onClose();
    } catch (error) {
      console.error('Error accepting consents:', error);
    } finally {
      setLoading(false);
    }
  };

  const requiredConsents = CONSENTS.filter(c => c.required);
  const optionalConsents = CONSENTS.filter(c => !c.required);
  const allRequiredAccepted = requiredConsents.every(c => acceptedConsents.has(c.id) || c.required);

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-6 border-b border-slate-700 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-teal-600/20 border border-teal-600/30 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-teal-400" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Consentimientos</h2>
              <p className="text-slate-400 text-sm mt-1">
                Para usar ByeBut, necesitamos tu consentimiento sobre algunos aspectos importantes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh] space-y-6">
          {/* Required Consents */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="px-2 py-1 bg-red-600/20 border border-red-600/30 text-red-400 text-xs font-bold rounded">
                REQUERIDO
              </span>
              <h3 className="text-white font-semibold">Consentimientos obligatorios</h3>
            </div>
            
            <div className="space-y-3">
              {requiredConsents.map((consent) => (
                <div
                  key={consent.id}
                  className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden"
                >
                  <div className="p-4 flex items-start gap-3">
                    <div className="mt-1">
                      <div className="w-5 h-5 rounded bg-teal-600 border-2 border-teal-600 flex items-center justify-center">
                        <Check className="w-3 h-3 text-white" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="text-white font-medium">{consent.title}</h4>
                        <button
                          onClick={() => toggleExpand(consent.id)}
                          className="p-1 hover:bg-slate-700 rounded transition-colors text-slate-400"
                        >
                          {expandedItems.has(consent.id) ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <p className="text-slate-400 text-sm mt-1">{consent.description}</p>
                      
                      {expandedItems.has(consent.id) && (
                        <div className="mt-3 pt-3 border-t border-slate-700">
                          <ul className="space-y-2 mb-3">
                            {consent.details.map((detail, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-slate-300 text-sm">
                                <span className="w-1.5 h-1.5 bg-teal-400 rounded-full mt-1.5 shrink-0" />
                                {detail}
                              </li>
                            ))}
                          </ul>
                          {consent.documentRoute && (
                            <a
                              href={consent.documentRoute}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-teal-400 hover:text-teal-300 text-sm font-medium transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Ver documento completo
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Optional Consents */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="px-2 py-1 bg-slate-700 border border-slate-600 text-slate-300 text-xs font-bold rounded">
              OPCIONAL
              </span>
              <h3 className="text-white font-semibold">Consentimientos opcionales</h3>
            </div>
            
            <div className="space-y-3">
              {optionalConsents.map((consent) => (
                <div
                  key={consent.id}
                  className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden"
                >
                  <div className="p-4 flex items-start gap-3">
                    <div className="mt-1">
                      <button
                        onClick={() => toggleConsent(consent.id, consent.required)}
                        className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                          acceptedConsents.has(consent.id)
                            ? 'bg-teal-600 border-teal-600'
                            : 'border-slate-600 hover:border-slate-500'
                        }`}
                      >
                        {acceptedConsents.has(consent.id) && (
                          <Check className="w-3 h-3 text-white" />
                        )}
                      </button>
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="text-white font-medium">{consent.title}</h4>
                        <button
                          onClick={() => toggleExpand(consent.id)}
                          className="p-1 hover:bg-slate-700 rounded transition-colors text-slate-400"
                        >
                          {expandedItems.has(consent.id) ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <p className="text-slate-400 text-sm mt-1">{consent.description}</p>
                      
                      {expandedItems.has(consent.id) && (
                        <div className="mt-3 pt-3 border-t border-slate-700">
                          <ul className="space-y-2 mb-3">
                            {consent.details.map((detail, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-slate-300 text-sm">
                                <span className="w-1.5 h-1.5 bg-teal-400 rounded-full mt-1.5 shrink-0" />
                                {detail}
                              </li>
                            ))}
                          </ul>
                          {consent.documentRoute && (
                            <a
                              href={consent.documentRoute}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-teal-400 hover:text-teal-300 text-sm font-medium transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Ver documento completo
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Privacy Notice */}
          <div className="bg-teal-950/30 border border-teal-800/50 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-teal-200 text-sm font-medium">Tu privacidad es importante</p>
                <p className="text-teal-300/70 text-xs mt-1">
                  Puedes cambiar tus consentimientos en cualquier momento desde tu perfil. 
                  También puedes exportar todos tus datos o solicitar la eliminación de tu cuenta.
                </p>
                <div className="flex items-center gap-4 mt-2">
                  <a
                    href="/cookies"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-400 hover:text-teal-300 text-xs flex items-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Política de Cookies
                  </a>
                  <a
                    href="/gdpr"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-400 hover:text-teal-300 text-xs flex items-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Derechos GDPR
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-slate-700 flex items-center justify-between">
          <p className="text-slate-400 text-xs">
            Versión del documento: {documentVersion}
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-slate-400 hover:text-white text-sm font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={handleAccept}
              disabled={loading}
              className="px-6 py-2 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white font-bold rounded-xl transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  Aceptar todo
                  <Check className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}