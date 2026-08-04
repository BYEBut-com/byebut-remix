/**
 * LegalLanguageSelector.tsx
 *
 * Selector de idioma para documentos legales.
 * Permite cambiar el idioma de los documentos legales según la región.
 */

import { useState } from 'react';
import { Globe, Check, ChevronDown } from 'lucide-react';

interface Language {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  available: boolean;
}

const LEGAL_LANGUAGES: Language[] = [
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸', available: true },
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧', available: false },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '🇧🇷', available: false },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷', available: false },
];

interface LegalLanguageSelectorProps {
  currentLanguage?: string;
  onLanguageChange?: (languageCode: string) => void;
  compact?: boolean;
}

export default function LegalLanguageSelector({
  currentLanguage = 'es',
  onLanguageChange,
  compact = false
}: LegalLanguageSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState(currentLanguage);

  const handleLanguageSelect = (language: Language) => {
    if (!language.available) return;
    
    setSelectedLanguage(language.code);
    setIsOpen(false);
    onLanguageChange?.(language.code);
    
    // Store preference
    localStorage.setItem('legal_language', language.code);
  };

  const currentLang = LEGAL_LANGUAGES.find(l => l.code === selectedLanguage) || LEGAL_LANGUAGES[0];

  if (compact) {
    return (
      <div className="relative">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
        >
          <span className="text-lg">{currentLang.flag}</span>
          <span className="text-sm font-medium text-slate-700">{currentLang.code.toUpperCase()}</span>
          <ChevronDown className="w-4 h-4 text-slate-500" />
        </button>

        {isOpen && (
          <div className="absolute top-full right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-lg z-50 min-w-[200px]">
            {LEGAL_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                onClick={() => handleLanguageSelect(lang)}
                disabled={!lang.available}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                  !lang.available
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-slate-50'
                } ${selectedLanguage === lang.code ? 'bg-slate-100' : ''}`}
              >
                <span className="text-xl">{lang.flag}</span>
                <div className="flex-1">
                  <p className="font-medium text-slate-900">{lang.nativeName}</p>
                  <p className="text-xs text-slate-500">{lang.name}</p>
                </div>
                {!lang.available && (
                  <span className="text-xs text-slate-400">Próximamente</span>
                )}
                {selectedLanguage === lang.code && lang.available && (
                  <Check className="w-4 h-4 text-emerald-600" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-blue-500/20 rounded-xl">
          <Globe className="w-6 h-6 text-blue-600" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-slate-900">Idioma de Documentos Legales</h3>
          <p className="text-slate-600 text-sm">Selecciona el idioma para ver los documentos legales</p>
        </div>
      </div>

      <div className="space-y-3">
        {LEGAL_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            onClick={() => handleLanguageSelect(lang)}
            disabled={!lang.available}
            className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all ${
              !lang.available
                ? 'border-slate-200 opacity-50 cursor-not-allowed bg-slate-50'
                : selectedLanguage === lang.code
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <span className="text-3xl">{lang.flag}</span>
            <div className="flex-1 text-left">
              <p className="font-bold text-slate-900">{lang.nativeName}</p>
              <p className="text-sm text-slate-600">{lang.name}</p>
            </div>
            {!lang.available && (
              <span className="px-3 py-1 bg-slate-200 text-slate-600 text-xs font-bold rounded-full">
                Próximamente
              </span>
            )}
            {selectedLanguage === lang.code && lang.available && (
              <div className="p-2 bg-blue-500 rounded-full">
                <Check className="w-4 h-4 text-white" />
              </div>
            )}
          </button>
        ))}
      </div>

      <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-xl">
        <p className="text-amber-800 text-sm">
          <strong>Nota:</strong> Actualmente solo disponemos de documentos legales en español. 
          Estamos trabajando en traducirlos a otros idiomas para cumplir con las leyes locales de cada región.
        </p>
      </div>
    </div>
  );
}