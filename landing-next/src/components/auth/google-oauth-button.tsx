'use client';

import { useState } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import { signInWithGoogle } from '@/lib/supabase';

interface GoogleOAuthButtonProps {
  onSuccess?: (user: any) => void;
  onError?: (error: string) => void;
  mode?: 'login' | 'register';
  className?: string;
}

export default function GoogleOAuthButton({
  onSuccess,
  onError,
  mode = 'login',
  className = '',
}: GoogleOAuthButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  // Error visible junto al botón: antes el fallo era silencioso si el
  // consumidor no pasaba onError (p.ej. provider OAuth no configurado
  // en Supabase → el botón parecía "no andar").
  const [localError, setLocalError] = useState<string | null>(null);

  const fail = (message: string) => {
    const friendly = /provider|not.*enabled|unsupported/i.test(message)
      ? 'El acceso con Google todavía no está disponible. Podés registrarte con tu email.'
      : message;
    setLocalError(friendly);
    onError?.(friendly);
    setIsLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setLocalError(null);
    try {
      const { data, error } = await signInWithGoogle();
      if (error) {
        fail(error.message || 'Error al iniciar sesión con Google');
        return;
      }
      onSuccess?.(data);
    } catch {
      fail('Error al conectar con Google');
    }
  };

  const isGoogleOAuthEnabled = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED !== 'false';
  if (!isGoogleOAuthEnabled) return null;

  return (
    <div>
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={isLoading}
        className={`w-full py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-zinc-600 text-zinc-200 text-xs sm:text-sm font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${className}`}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
            <span>Conectando con Google...</span>
          </>
        ) : (
          <>
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>{mode === 'login' ? 'Continuar con Google' : 'Registrarse con Google'}</span>
          </>
        )}
      </button>
      {localError && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-300/90 leading-snug">
          <AlertCircle className="w-3.5 h-3.5 mt-px shrink-0" />
          <span>{localError}</span>
        </p>
      )}
    </div>
  );
}
