/**
 * AgeGate.tsx
 *
 * GDPR Art. 8 - Consentimiento de menores
 * Verificación de edad según jurisdicción:
 * - GDPR (UE): 13-16 años (varía por país)
 * - COPPA (EE.UU.): < 13 años
 * - LGPD (Brasil): < 13 años
 */

import { useState, useEffect } from 'react';
import { ShieldCheck, AlertTriangle, ChevronRight, Globe, CheckCircle2, XCircle } from 'lucide-react';

interface AgeGateProps {
  onAgeVerified: (age: number, country: string) => void;
  onCancel?: () => void;
  minAge?: number;
  maxAge?: number;
}

// Países con diferentes umbrales de edad para consentimiento
const AGE_THRESHOLD_COUNTRIES = {
  // GDPR countries with variable age (13-16)
  'AT': 16, 'BE': 16, 'DK': 15, 'EE': 13, 'EL': 15, 
  'ES': 14, 'FI': 15, 'FR': 15, 'DE': 16, 'GR': 15,
  'HR': 16, 'IE': 16, 'IT': 14, 'LV': 13, 'LT': 16,
  'LU': 16, 'MT': 13, 'NL': 16, 'PT': 16, 'RO': 16,
  'SE': 13, 'SK': 16, 'SI': 16, 'CY': 16, 'CZ': 16,
  'HU': 16, 'PL': 16, 'BG': 16, 'IE': 16,
  // COPPA (EE.UU.) - 13 años
  'US': 13,
  // LGPD (Brasil) - 13 años
  'BR': 13,
  // Default (16 años - GDPR default)
  'DEFAULT': 16,
};

const COUNTRY_OPTIONS = [
  { value: 'AR', label: 'Argentina' },
  { value: 'BO', label: 'Bolivia' },
  { value: 'BR', label: 'Brasil' },
  { value: 'CL', label: 'Chile' },
  { value: 'CO', label: 'Colombia' },
  { value: 'CR', label: 'Costa Rica' },
  { value: 'CU', label: 'Cuba' },
  { value: 'DO', label: 'República Dominicana' },
  { value: 'EC', label: 'Ecuador' },
  { value: 'SV', label: 'El Salvador' },
  { value: 'GT', label: 'Guatemala' },
  { value: 'HN', label: 'Honduras' },
  { value: 'MX', label: 'México' },
  { value: 'NI', label: 'Nicaragua' },
  { value: 'PA', label: 'Panamá' },
  { value: 'PY', label: 'Paraguay' },
  { value: 'PE', label: 'Perú' },
  { value: 'PR', label: 'Puerto Rico' },
  { value: 'UY', label: 'Uruguay' },
  { value: 'VE', label: 'Venezuela' },
  { value: 'US', label: 'Estados Unidos' },
  { value: 'GB', label: 'Reino Unido' },
  { value: 'DE', label: 'Alemania' },
  { value: 'FR', label: 'Francia' },
  { value: 'IT', label: 'Italia' },
  { value: 'ES', label: 'España' },
  { value: 'NL', label: 'Países Bajos' },
  { value: 'BE', label: 'Bélgica' },
  { value: 'AT', label: 'Austria' },
  { value: 'SE', label: 'Suecia' },
  { value: 'FI', label: 'Finlandia' },
  { value: 'DK', label: 'Dinamarca' },
  { value: 'NO', label: 'Noruega' },
  { value: 'CH', label: 'Suiza' },
  { value: 'PT', label: 'Portugal' },
  { value: 'GR', label: 'Grecia' },
  { value: 'IE', label: 'Irlanda' },
  { value: 'PL', label: 'Polonia' },
  { value: 'CZ', label: 'República Checa' },
  { value: 'HU', label: 'Hungría' },
  { value: 'RO', label: 'Rumanía' },
  { value: 'BG', label: 'Bulgaria' },
  { value: 'HR', label: 'Croacia' },
  { value: 'SK', label: 'Eslovaquia' },
  { value: 'SI', label: 'Eslovenia' },
  { value: 'LT', label: 'Lituania' },
  { value: 'LV', label: 'Letonia' },
  { value: 'EE', label: 'Estonia' },
  { value: 'CY', label: 'Chipre' },
  { value: 'MT', label: 'Malta' },
  { value: 'LU', label: 'Luxemburgo' },
];

export default function AgeGate({ onAgeVerified, onCancel, minAge = 13, maxAge = 18 }: AgeGateProps) {
  const [step, setStep] = useState(1);
  const [country, setCountry] = useState('');
  const [age, setAge] = useState('');
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [selectedCountryName, setSelectedCountryName] = useState('');
  
  // Calcular edad máxima permitida según jurisdicción
  const getMaximumAllowedAge = (countryCode: string): number => {
    return AGE_THRESHOLD_COUNTRIES[countryCode as keyof typeof AGE_THRESHOLD_COUNTRIES] || AGE_THRESHOLD_COUNTRIES.DEFAULT;
  };

  const maximumAge = country ? getMaximumAllowedAge(country) : 16;

  const handleCountrySelect = (countryCode: string) => {
    setCountry(countryCode);
    const countryObj = COUNTRY_OPTIONS.find(c => c.value === countryCode);
    setSelectedCountryName(countryObj?.label || countryCode);
    setStep(2);
  };

  const handleAgeSubmit = () => {
    const ageNum = parseInt(age, 10);
    if (!isNaN(ageNum) && ageNum >= minAge && ageNum <= maxAge) {
      onAgeVerified(ageNum, country);
    }
  };

  const isAgeValid = () => {
    const ageNum = parseInt(age, 10);
    if (isNaN(ageNum)) return false;
    return ageNum >= minAge && ageNum <= maxAge;
  };

  // Show maximum age warning
  const showAgeWarning = () => {
    const ageNum = parseInt(age, 10);
    return ageNum && ageNum > maximumAge && ageNum <= maxAge;
  };

  return (
    <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-500 to-amber-600 p-6">
        <div className="flex items-center gap-3 mb-2">
          <ShieldCheck className="w-8 h-8 text-white" />
          <div>
            <h2 className="text-xl font-bold text-white">Verificación de Edad</h2>
            <p className="text-orange-100 text-sm">Protegiendo tu privacidad</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {step === 1 && (
          <div className="space-y-4 animate-fadeIn">
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <div className="flex items-start gap-3">
                <Globe className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-blue-900 text-sm mb-1">
                    ¿En qué país vives?
                  </p>
                  <p className="text-blue-700 text-xs">
                    La edad requerida para dar consentimiento varía según tu país.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Selecciona tu país
              </label>
              
              {/* Search input */}
              <div className="relative mb-3">
                <input
                  type="text"
                  placeholder="Buscar país..."
                  onChange={(e) => {
                    if (e.target.value) {
                      setShowAllCountries(true);
                    }
                  }}
                  className="w-full p-3 pl-10 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  onFocus={() => setShowAllCountries(true)}
                />
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>

              {/* Country selector */}
              <div className="max-h-64 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                {COUNTRY_OPTIONS.filter(c => 
                  showAllCountries || 
                  ['AR', 'BR', 'US', 'GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE'].includes(c.value)
                ).map(countryOption => (
                  <button
                    key={countryOption.value}
                    onClick={() => handleCountrySelect(countryOption.value)}
                    className="w-full text-left p-3 hover:bg-orange-50 rounded-xl transition-colors flex items-center justify-between group"
                  >
                    <span className="text-slate-700 font-medium">{countryOption.label}</span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-orange-600" />
                  </button>
                ))}
              </div>

              <button
                onClick={() => setShowAllCountries(!showAllCountries)}
                className="w-full mt-3 text-xs text-orange-600 hover:text-orange-700 font-medium"
              >
                {showAllCountries ? 'Mostrar países populares' : 'Ver todos los países'}
              </button>
            </div>

            {country && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl animate-fadeIn">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold text-emerald-900 text-sm mb-1">
                      Edad requerida en {selectedCountryName}
                    </p>
                    <p className="text-emerald-700 text-xs">
                      Debes tener <strong className="font-bold">al menos {getMaximumAllowedAge(country)} años</strong> para usar ByeBut.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 animate-fadeIn">
            <div className="text-center">
              <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <ShieldCheck className="w-8 h-8 text-orange-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Verificación de Edad
              </h3>
              <p className="text-slate-500 text-sm mt-1">
                Tú eres responsable de tu edad según las leyes de <strong>{selectedCountryName}</strong>
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                ¿Cuántos años tienes?
              </label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                min={minAge}
                max={maxAge}
                placeholder="Tu edad"
                className="w-full p-4 text-2xl text-center bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                autoFocus
              />
              
              {age && !isAgeValid() && (
                <p className="text-xs text-red-600 mt-2 text-center">
                  Ingresa una edad válida entre {minAge} y {maxAge} años
                </p>
              )}

              {showAgeWarning() && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl mt-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-semibold text-amber-900 text-sm">
                        Edad superior al umbral
                      </p>
                      <p className="text-amber-700 text-xs mt-1">
                        Tienes {age} años, pero en {selectedCountryName} el consentimiento parental es requerido hasta los {maximumAge} años. 
                        Un padre/madre/tutor deberá verificar su identidad para que puedas usar el servicio.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleAgeSubmit}
              disabled={!isAgeValid()}
              className="w-full py-3 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-orange-500/20"
            >
              Confirmar edad
            </button>

            <button
              onClick={() => setStep(1)}
              className="w-full py-2 text-slate-600 hover:text-slate-800 font-medium text-sm"
            >
              Volver a seleccionar país
            </button>
          </div>
        )}

        {/* Legal info */}
        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <p className="text-[10px] text-slate-400">
            Por tu seguridad, verificamos tu edad para cumplir con GDPR, COPPA y LGPD. 
            Tus datos están protegidos.
          </p>
        </div>
      </div>
    </div>
  );
}
