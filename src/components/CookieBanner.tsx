/**
 * CookieBanner.tsx
 *
 * Banner de consentimiento de cookies GDPR-compliant.
 * Muestra un banner para aceptar/rechazar cookies y guarda las preferencias.
 */

import { useState, useEffect } from 'react';
import { Cookie, X, Settings, ExternalLink } from 'lucide-react';

type CookiePreferences = {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
};

const DEFAULT_PREFERENCES: CookiePreferences = {
  necessary: true, // Siempre necesario
  analytics: false,
  marketing: false,
};

export default function CookieBanner() {
  const [isVisible, setIsVisible] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [preferences, setPreferences] = useState<CookiePreferences>(DEFAULT_PREFERENCES);

  useEffect(() => {
    // Check if user has already made a choice
    const saved = localStorage.getItem('cookie_preferences');
    if (!saved) {
      setIsVisible(true);
    } else {
      setPreferences(JSON.parse(saved));
    }
  }, []);

  const handleAcceptAll = () => {
    const newPrefs = { ...DEFAULT_PREFERENCES, analytics: true, marketing: true };
    setPreferences(newPrefs);
    localStorage.setItem('cookie_preferences', JSON.stringify(newPrefs));
    setIsVisible(false);
  };

  const handleRejectAll = () => {
    const newPrefs = DEFAULT_PREFERENCES;
    setPreferences(newPrefs);
    localStorage.setItem('cookie_preferences', JSON.stringify(newPrefs));
    setIsVisible(false);
  };

  const handleSavePreferences = () => {
    localStorage.setItem('cookie_preferences', JSON.stringify(preferences));
    setIsVisible(false);
    setShowSettings(false);
  };

  const handleToggle = (key: keyof CookiePreferences) => {
    if (key === 'necessary') return; // No se puede desactivar las necesarias
    setPreferences(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-slate-900 border-t border-slate-700 shadow-2xl">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {!showSettings ? (
          // Banner simple
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3 flex-1">
              <div className="p-2 bg-emerald-500/20 rounded-xl">
                <Cookie className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="flex-1">
                <p className="text-white font-semibold text-sm mb-1">
                  Usamos cookies para mejorar tu experiencia
                </p>
                <p className="text-slate-400 text-xs">
                  ByeBut utiliza cookies esenciales y opcionales para el funcionamiento del sitio. 
                  Puedes aceptar todas o configurar tus preferencias.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={() => setShowSettings(true)}
                className="px-4 py-2 text-slate-300 hover:text-white text-sm font-medium transition-colors flex items-center gap-2"
              >
                <Settings className="w-4 h-4" />
                Configurar
              </button>
              <button
                onClick={handleRejectAll}
                className="px-4 py-2 text-slate-400 hover:text-white text-sm font-medium transition-colors"
              >
                Rechazar
              </button>
              <button
                onClick={handleAcceptAll}
                className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl transition-colors text-sm"
              >
                Aceptar todas
              </button>
            </div>
          </div>
        ) : (
          // Panel de configuración
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 rounded-xl">
                  <Cookie className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-white font-bold">Configuración de Cookies</h3>
                  <p className="text-slate-400 text-xs">Selecciona qué cookies permites</p>
                </div>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Cookies necesarias */}
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-xl">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-white font-semibold text-sm">Cookies Necesarias</h4>
                    <span className="px-2 py-0.5 bg-red-500/20 text-red-400 text-xs font-bold rounded-full">
                      Siempre activas
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs">
                    Esenciales para el funcionamiento del sitio (autenticación, seguridad)
                  </p>
                </div>
                <div className="ml-4">
                  <div className="w-12 h-6 bg-orange-500 rounded-full relative cursor-not-allowed opacity-60">
                    <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full shadow-md" />
                  </div>
                </div>
              </div>

              {/* Cookies de analítica */}
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-xl">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-white font-semibold text-sm">Cookies de Analítica</h4>
                    <span className="px-2 py-0.5 bg-slate-700 text-slate-300 text-xs font-bold rounded-full">
                      Opcionales
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs">
                    Nos ayudan a mejorar el servicio entendiendo cómo lo usas
                  </p>
                </div>
                <div className="ml-4">
                  <button
                    onClick={() => handleToggle('analytics')}
                    className={`w-12 h-6 rounded-full relative transition-colors ${
                      preferences.analytics ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-md transition-all ${
                        preferences.analytics ? 'right-1' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Cookies de marketing */}
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-xl">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-white font-semibold text-sm">Cookies de Marketing</h4>
                    <span className="px-2 py-0.5 bg-slate-700 text-slate-300 text-xs font-bold rounded-full">
                      Opcionales
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs">
                    Para personalizar contenido y anuncios (ByeBut NO usa actualmente)
                  </p>
                </div>
                <div className="ml-4">
                  <button
                    onClick={() => handleToggle('marketing')}
                    className={`w-12 h-6 rounded-full relative transition-colors ${
                      preferences.marketing ? 'bg-emerald-500' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-md transition-all ${
                        preferences.marketing ? 'right-1' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-700">
              <a
                href="/cookies"
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 hover:text-emerald-400 text-sm flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                Política de Cookies
              </a>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleRejectAll}
                  className="px-4 py-2 text-slate-400 hover:text-white text-sm font-medium transition-colors"
                >
                  Rechazar todas
                </button>
                <button
                  onClick={handleSavePreferences}
                  className="px-6 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl transition-colors text-sm"
                >
                  Guardar preferencias
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}