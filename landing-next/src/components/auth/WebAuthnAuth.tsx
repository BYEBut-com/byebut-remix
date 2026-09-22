'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Fingerprint, Loader2, AlertCircle, CheckCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/contexts/auth-store';

type WebAuthnMode = 'register' | 'login';
type WebAuthnStatus = 'idle' | 'loading' | 'success' | 'error';

interface WebAuthnAuthProps {
  mode?: WebAuthnMode;
  deviceName?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

/**
 * WebAuthnAuth - Componente para autenticación con passkeys
 * 
 * NOTA: Este componente usa WebAuthn estándar del navegador.
 * Requiere HTTPS en producción y soporte del navegador.
 * 
 * Estados:
 * - idle: Esperando interacción del usuario
 * - loading: Procesando operación WebAuthn
 * - success: Operación completada exitosamente
 * - error: Error en la operación
 */
export default function WebAuthnAuth({
  mode = 'login',
  deviceName = 'Default Device',
  onSuccess,
  onCancel
}: WebAuthnAuthProps) {
  const router = useRouter();
  const { user } = useAuthStore();
  const [status, setStatus] = useState<WebAuthnStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  // Helper: Convertir ArrayBuffer a Base64URL
  const bufferToBase64URL = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  };

  // Helper: Convertir Base64URL a ArrayBuffer
  const base64URLToBuffer = (base64url: string): ArrayBuffer => {
    const base64 = base64url
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const padding = '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(base64 + padding);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  };

  // Iniciar registro de passkey
  const handleRegister = async () => {
    if (!user?.id) {
      setError('Usuario no autenticado');
      return;
    }

    setStatus('loading');
    setError(null);

    try {
      // Paso 1: Solicitar challenge del servidor
      const startResponse = await fetch('/api/v1/auth/webauthn/register/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({
          user_id: user.id,
          user_display_name: user.email || 'Unknown User',
          device_name: deviceName
        })
      });

      if (!startResponse.ok) {
        throw new Error('Error al iniciar registro WebAuthn');
      }

      const startData = await startResponse.json();
      
      if (!startData.success || !startData.data) {
        throw new Error('Respuesta inválida del servidor');
      }

      // Paso 2: Crear credencial con WebAuthn del navegador
      const publicKeyCredentialCreationOptions: CredentialCreationOptions = {
        publicKey: {
          challenge: base64URLToBuffer(startData.data.challenge),
          rp: {
            id: window.location.hostname,
            name: 'ByeBut'
          },
          user: {
            id: new TextEncoder().encode(user.id),
            name: user.email || 'unknown@byebut.com',
            displayName: user.email || 'Unknown User'
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' }, // ES256
            { alg: -257, type: 'public-key' } // RS256
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'preferred'
          },
          timeout: 60000,
          attestation: 'direct'
        }
      };

      const credential = await navigator.credentials.create(publicKeyCredentialCreationOptions) as PublicKeyCredential;

      if (!credential) {
        throw new Error('No se pudo crear la credencial');
      }

      const response = credential.response as AuthenticatorAttestationResponse;

      // Paso 3: Enviar credencial al servidor
      const finishResponse = await fetch('/api/v1/auth/webauthn/register/finish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({
          user_id: user.id,
          credential_id: bufferToBase64URL(credential.rawId),
          attestation_object: bufferToBase64URL(response.attestationObject),
          client_data_json: bufferToBase64URL(response.clientDataJSON),
          device_name: deviceName
        })
      });

      if (!finishResponse.ok) {
        throw new Error('Error al completar registro WebAuthn');
      }

      const finishData = await finishResponse.json();

      if (!finishData.success) {
        throw new Error('Registro fallido en el servidor');
      }

      setStatus('success');
      setTimeout(() => {
        onSuccess?.();
      }, 1500);

    } catch (err) {
      console.error('[WebAuthn] Registration error:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
      setStatus('error');
    }
  };

  // Iniciar autenticación con passkey
  const handleLogin = async () => {
    if (!user?.id) {
      setError('Usuario no identificado');
      return;
    }

    setStatus('loading');
    setError(null);

    try {
      // Paso 1: Solicitar challenge del servidor
      const startResponse = await fetch('/api/v1/auth/webauthn/login/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          user_id: user.id
        })
      });

      if (!startResponse.ok) {
        throw new Error('Error al iniciar autenticación WebAuthn');
      }

      const startData = await startResponse.json();
      
      if (!startData.success || !startData.data) {
        throw new Error('Respuesta inválida del servidor');
      }

      // Paso 2: Autenticar con WebAuthn del navegador
      const publicKeyCredentialRequestOptions: CredentialRequestOptions = {
        publicKey: {
          challenge: base64URLToBuffer(startData.data.challenge),
          rpId: window.location.hostname,
          userVerification: 'preferred',
          timeout: 60000,
          allowCredentials: startData.data.allowCredentials?.map((cred: any) => ({
            id: base64URLToBuffer(cred.id),
            type: 'public-key'
          })) || []
        }
      };

      const credential = await navigator.credentials.get(publicKeyCredentialRequestOptions) as PublicKeyCredential;

      if (!credential) {
        throw new Error('No se pudo autenticar la credencial');
      }

      const response = credential.response as AuthenticatorAssertionResponse;

      // Paso 3: Enviar respuesta al servidor
      const finishResponse = await fetch('/api/v1/auth/webauthn/login/finish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          user_id: user.id,
          credential_id: bufferToBase64URL(credential.rawId),
          authenticator_data: bufferToBase64URL(response.authenticatorData),
          client_data_json: bufferToBase64URL(response.clientDataJSON),
          signature: bufferToBase64URL(response.signature),
          user_handle: response.userHandle ? bufferToBase64URL(response.userHandle) : undefined
        })
      });

      if (!finishResponse.ok) {
        throw new Error('Error al completar autenticación WebAuthn');
      }

      const finishData = await finishResponse.json();

      if (!finishData.success) {
        throw new Error('Autenticación fallida en el servidor');
      }

      setStatus('success');
      setTimeout(() => {
        onSuccess?.();
        router.push('/dashboard');
      }, 1500);

    } catch (err) {
      console.error('[WebAuthn] Login error:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
      setStatus('error');
    }
  };

  // Verificar soporte WebAuthn
  const isWebAuthnSupported = typeof window !== 'undefined' && 
    window.navigator && 
    window.navigator.credentials;

  if (!isWebAuthnSupported) {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-red-700">
            <AlertCircle className="w-5 h-5" />
            WebAuthn No Soportado
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-red-600">
            Tu navegador no soporta WebAuthn/Passkeys. Por favor usa un navegador moderno 
            (Chrome, Safari, Firefox, Edge) en HTTPS.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Fingerprint className="w-5 h-5" />
          {mode === 'register' ? 'Registrar Passkey' : 'Iniciar con Passkey'}
        </CardTitle>
        <CardDescription>
          {mode === 'register' 
            ? 'Agrega un método de autenticación sin contraseña para tu cuenta'
            : 'Usa tu huella digital, Face ID o PIN para iniciar sesión'
          }
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {status === 'idle' && (
          <div className="space-y-3">
            <Button
              onClick={mode === 'register' ? handleRegister : handleLogin}
              className="w-full"
              size="lg"
            >
              <Fingerprint className="w-4 h-4 mr-2" />
              {mode === 'register' ? 'Registrar Passkey' : 'Usar Passkey'}
            </Button>
            {onCancel && (
              <Button
                onClick={onCancel}
                variant="outline"
                className="w-full"
              >
                Cancelar
              </Button>
            )}
          </div>
        )}

        {status === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-4">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            <p className="text-sm text-gray-600">
              {mode === 'register' 
                ? 'Registrando passkey... sigue las instrucciones de tu dispositivo'
                : 'Autenticando... usa tu método biométrico'
              }
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="flex flex-col items-center gap-3 py-4">
            <CheckCircle className="w-8 h-8 text-green-600" />
            <p className="text-sm text-green-600 font-medium">
              {mode === 'register' 
                ? 'Passkey registrado exitosamente'
                : 'Autenticación exitosa'
              }
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-3">
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-700 font-medium">Error</p>
                <p className="text-sm text-red-600 mt-1">{error}</p>
              </div>
            </div>
            <Button
              onClick={() => {
                setStatus('idle');
                setError(null);
              }}
              variant="outline"
              className="w-full"
            >
              Reintentar
            </Button>
            {onCancel && (
              <Button
                onClick={onCancel}
                variant="ghost"
                className="w-full"
              >
                Cancelar
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
