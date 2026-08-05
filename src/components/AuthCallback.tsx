/**
 * ByeBut - AuthCallback Component
 * 
 * Maneja el callback de OAuth después de la autenticación con Google.
 * Verifica la sesión y redirige al dashboard o muestra el modal de consentimientos.
 */

import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { acceptMultipleConsents, getUserConsents, type ConsentType } from '../lib/consent';

// Consent items que deben ser aceptados
const REQUIRED_CONSENTS: { id: string; type: ConsentType; title: string }[] = [
  { id: 'privacy_policy', type: 'privacy_policy', title: 'Política de Privacidad' },
  { id: 'terms_of_service', type: 'terms_of_service', title: 'Términos y Condiciones' },
  { id: 'parental_consent', type: 'parental_consent', title: 'Consentimiento Parental' },
];

interface AuthCallbackProps {
  onSuccess?: () => void;
  onConsentRequired?: () => void;
}

export default function AuthCallback({ onSuccess, onConsentRequired }: AuthCallbackProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showConsentPrompt, setShowConsentPrompt] = useState(false);
  const [acceptingConsents, setAcceptingConsents] = useState(false);

  // Check if user needs to accept consents
  const checkAndAcceptConsents = useCallback(async (userId: string) => {
    try {
      // Get current user consents
      const { consents } = await getUserConsents(userId);
      
      // Check which required consents are missing
      const missingConsents = REQUIRED_CONSENTS.filter(
        required => !consents.some(c => c.consent_type === required.type && c.status === 'accepted')
      );
      
      if (missingConsents.length > 0) {
        // User needs to accept consents - show prompt
        setShowConsentPrompt(true);
        setLoading(false);
        return false; // Consents not yet accepted
      }
      
      return true; // All consents accepted
    } catch (err) {
      console.warn('[AuthCallback] Could not check consents:', err);
      // Continue without consent check on error
      return true;
    }
  }, []);

  // Handle accepting all required consents
  const handleAcceptConsents = async () => {
    if (!acceptingConsents) {
      setAcceptingConsents(true);
    }
    
    try {
      // Get current session
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.user) {
        setError('No se encontró la sesión de usuario');
        setLoading(false);
        return;
      }
      
      // Accept all required consents
      const consentRequests = REQUIRED_CONSENTS.map(c => ({
        consentType: c.type
      }));
      
      const { data, errors } = await acceptMultipleConsents(consentRequests, '1.0');
      
      if (errors.length > 0) {
        console.warn('[AuthCallback] Some consents failed:', errors);
      }
      
      console.log('[AuthCallback] Consents accepted:', data);
      
      // Call success callback
      if (onSuccess) {
        onSuccess();
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      console.error('[AuthCallback] Error accepting consents:', err);
      // Still proceed to dashboard even if consent fails
      if (onSuccess) {
        onSuccess();
      } else {
        navigate('/dashboard', { replace: true });
      }
    }
  };

  // Handle skipping consent (for optional flow)
  const handleSkipConsent = () => {
    // Allow user to skip and go to dashboard anyway
    if (onSuccess) {
      onSuccess();
    } else {
      navigate('/dashboard', { replace: true });
    }
  };

  useEffect(() => {
    async function handleCallback() {
      try {
        // Check for error in URL params first
        const errorParam = searchParams.get('error');
        const errorDescription = searchParams.get('error_description');
        
        if (errorParam) {
          setError(errorDescription || 'Error durante la autenticación con Google');
          setLoading(false);
          return;
        }

        // Get current session
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.error('[AuthCallback] Session error:', sessionError);
          setError(sessionError.message);
          setLoading(false);
          return;
        }

        if (!session?.user) {
          setError('No se pudo iniciar sesión. Por favor intenta de nuevo.');
          setLoading(false);
          return;
        }

        // Session found - check consents
        const consentsOk = await checkAndAcceptConsents(session.user.id);
        
        if (!consentsOk) {
          // Consents needed - the component will show the prompt
          return;
        }

        // All good - redirect to dashboard
        console.log('[AuthCallback] Authentication complete, redirecting...');
        
        if (onSuccess) {
          onSuccess();
        } else {
          navigate('/dashboard', { replace: true });
        }
        
      } catch (err) {
        console.error('[AuthCallback] Unexpected error:', err);
        setError('Ocurrió un error inesperado durante la autenticación.');
        setLoading(false);
      }
    }

    handleCallback();
  }, [navigate, searchParams, checkAndAcceptConsents, onSuccess]);

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin text-orange-500 mx-auto mb-4" />
          <p className="text-white text-lg">Completando autenticación...</p>
          <p className="text-neutral-400 text-sm mt-2">Conectando con tu cuenta de Google</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a] p-4">
        <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center">
          <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Error de autenticación</h2>
          <p className="text-neutral-400 mb-6">{error}</p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-3 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-medium transition-colors"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  // Consent prompt state
  if (showConsentPrompt) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a] p-4">
        <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-orange-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl">📋</span>
            </div>
            <h2 className="text-xl font-bold text-white mb-2">Accept consent</h2>
            <p className="text-neutral-400 text-sm">
              Para completar tu registro, por favor acepta los siguientes documentos legales:
            </p>
          </div>
          
          <div className="space-y-3 mb-6">
            {REQUIRED_CONSENTS.map((consent) => (
              <div 
                key={consent.id}
                className="flex items-center gap-3 p-3 bg-neutral-800/50 rounded-xl"
              >
                <div className="w-5 h-5 rounded-full bg-orange-500/20 flex items-center justify-center">
                  <span className="text-xs">📄</span>
                </div>
                <span className="text-white text-sm">{consent.title}</span>
                <span className="text-red-400 text-xs ml-auto">Requerido</span>
              </div>
            ))}
          </div>
          
          <div className="space-y-3">
            <button
              onClick={handleAcceptConsents}
              disabled={acceptingConsents}
              className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {acceptingConsents ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Procesando...
                </>
              ) : (
                'Aceptar y continuar'
              )}
            </button>
            
            <button
              onClick={handleSkipConsent}
              className="w-full py-3 text-neutral-400 hover:text-white text-sm transition-colors"
            >
              Omitir por ahora
            </button>
          </div>
          
          <p className="text-xs text-neutral-500 text-center mt-4">
            Al continuar, aceptas nuestros términos y política de privacidad
          </p>
        </div>
      </div>
    );
  }

  return null;
}