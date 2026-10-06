'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { signInWithFacebook } from '@/lib/supabase';

interface FacebookOAuthButtonProps {
  onSuccess?: (user: any) => void;
  onError?: (error: string) => void;
  mode?: 'login' | 'register';
  className?: string;
}

export default function FacebookOAuthButton({
  onSuccess,
  onError,
  mode = 'login',
  className = '',
}: FacebookOAuthButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleFacebookSignIn = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await signInWithFacebook();
      if (error) {
        onError?.(error.message || 'Error al iniciar sesión con Facebook');
        setIsLoading(false);
        return;
      }
      onSuccess?.(data);
    } catch {
      onError?.('Error al conectar con Facebook');
      setIsLoading(false);
    }
  };

  const isFacebookOAuthEnabled = process.env.NEXT_PUBLIC_FACEBOOK_OAUTH_ENABLED === 'true';
  if (!isFacebookOAuthEnabled) return null;

  return (
    <button
      type="button"
      onClick={handleFacebookSignIn}
      disabled={isLoading}
      className={`w-full py-2.5 px-4 bg-[#1877F2]/10 hover:bg-[#1877F2]/20 border border-[#1877F2]/40 text-[#1877F2] text-xs sm:text-sm font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${className}`}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin text-[#1877F2]" />
          <span>Conectando con Facebook...</span>
        </>
      ) : (
        <>
          <svg className="w-4 h-4 fill-[#1877F2]" viewBox="0 0 24 24">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
          </svg>
          <span>{mode === 'login' ? 'Continuar con Facebook' : 'Registrarse con Facebook'}</span>
        </>
      )}
    </button>
  );
}
