'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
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
      // Usar directamente el SDK de Supabase para Facebook OAuth
      const { data, error } = await signInWithFacebook();
      
      if (error) {
        console.error('Facebook OAuth error:', error);
        onError?.(error.message || 'Error al iniciar sesión con Facebook');
        setIsLoading(false);
        return;
      }
      
      // Supabase maneja la redirección automáticamente
      // El callback se manejará en /auth/callback
      onSuccess?.(data);
    } catch (error) {
      console.error('Facebook OAuth error:', error);
      onError?.('Error al iniciar sesión con Facebook');
      setIsLoading(false);
    }
  };

  // Check if Facebook OAuth is configured
  const isFacebookOAuthEnabled = process.env.NEXT_PUBLIC_FACEBOOK_OAUTH_ENABLED !== 'false';

  if (!isFacebookOAuthEnabled) {
    return null; // Don't render button if Facebook OAuth is disabled
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleFacebookSignIn}
      disabled={isLoading}
      className={`w-full relative ${className}`}
      style={{
        backgroundColor: '#1877F2',
        color: 'white',
        borderColor: '#1877F2',
      }}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-5 h-5 mr-2 animate-spin" />
          Procesando...
        </>
      ) : (
        <>
          <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="white">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
          </svg>
          {mode === 'login' ? 'Iniciar sesión con Facebook' : 'Registrarse con Facebook'}
        </>
      )}
    </Button>
  );
}