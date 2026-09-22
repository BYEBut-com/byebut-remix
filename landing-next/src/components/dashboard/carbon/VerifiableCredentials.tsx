'use client';

import { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  FileText, 
  Download, 
  Trash2, 
  Loader2, 
  AlertCircle, 
  CheckCircle,
  BadgeCheck,
  Clock,
  XCircle,
  X
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/contexts/auth-store';

interface VerifiableCredential {
  vc_id: string;
  vc_type: string;
  credential_json: any;
  issuer_did: string;
  issuance_date: string;
  expiration_date: string;
  status: 'active' | 'revoked' | 'expired';
  merkle_root?: string;
  certificate_id?: string;
  created_at: string;
}

interface VerifiableCredentialsProps {
  userId?: string;
  organizationId?: string;
}

/**
 * VerifiableCredentials - Componente para gestión de credenciales verificables
 * 
 * NOTA: Este componente gestiona credenciales W3C VC para certificados ESG/carbono.
 * Las credenciales se almacenan en Supabase y se verifican criptográficamente.
 * 
 * Funcionalidades:
 * - Listar credenciales del usuario
 * - Emitir nuevas credenciales (VC issuance)
 * - Verificar credenciales (VC verification)
 * - Revocar credenciales (VC revocation)
 * - Descargar credenciales en formato JSON
 */
export default function VerifiableCredentials({
  userId,
  organizationId
}: VerifiableCredentialsProps) {
  const { user } = useAuthStore();
  const [credentials, setCredentials] = useState<VerifiableCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  // Cargar credenciales del usuario
  useEffect(() => {
    loadCredentials();
  }, [userId || user?.id]);

  const loadCredentials = async () => {
    const targetUserId = userId || user?.id;
    if (!targetUserId) {
      setError('Usuario no autenticado');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/v1/vc/my', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });

      if (!response.ok) {
        throw new Error('Error al cargar credenciales');
      }

      const data = await response.json();
      
      if (data.success && data.data) {
        setCredentials(data.data.credentials || []);
      } else {
        setCredentials([]);
      }
    } catch (err) {
      console.error('[VC] Error loading credentials:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  };

  // Emitir nueva credencial de carbono
  const issueCarbonCredential = async (
    co2SavedKg: number,
    energySavedKwh: number,
    merkleRoot: string,
    certificateId: string
  ) => {
    const targetUserId = userId || user?.id;
    if (!targetUserId) {
      setError('Usuario no autenticado');
      return;
    }

    setIssuing(true);
    setError(null);

    try {
      const response = await fetch('/api/v1/vc/carbon', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({
          user_id: targetUserId,
          organization_id: organizationId,
          co2_saved_kg: co2SavedKg,
          energy_saved_kwh: energySavedKwh,
          merkle_root: merkleRoot,
          certificate_id: certificateId
        })
      });

      if (!response.ok) {
        throw new Error('Error al emitir credencial');
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error('Emisión fallida en el servidor');
      }

      // Recargar credenciales
      await loadCredentials();
    } catch (err) {
      console.error('[VC] Error issuing credential:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setIssuing(false);
    }
  };

  // Verificar credencial
  const verifyCredential = async (vc: VerifiableCredential) => {
    setVerifying(vc.vc_id);
    setError(null);

    try {
      const response = await fetch('/api/v1/vc/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          verifiable_credential: vc.credential_json
        })
      });

      if (!response.ok) {
        throw new Error('Error al verificar credencial');
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error('Verificación fallida');
      }

      alert(`Credencial verificada: ${data.data.valid ? 'VÁLIDA' : 'INVÁLIDA'}`);
    } catch (err) {
      console.error('[VC] Error verifying credential:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setVerifying(null);
    }
  };

  // Revocar credencial
  const revokeCredential = async (vcId: string, reason: string = 'User requested') => {
    if (!confirm('¿Estás seguro de revocar esta credencial? Esta acción no se puede deshacer.')) {
      return;
    }

    setRevoking(vcId);
    setError(null);

    try {
      const response = await fetch('/api/v1/vc/revoke', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({
          vc_id: vcId,
          reason
        })
      });

      if (!response.ok) {
        throw new Error('Error al revocar credencial');
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error('Revocación fallida');
      }

      // Recargar credenciales
      await loadCredentials();
    } catch (err) {
      console.error('[VC] Error revoking credential:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setRevoking(null);
    }
  };

  // Descargar credencial como JSON
  const downloadCredential = (vc: VerifiableCredential) => {
    const dataStr = JSON.stringify(vc.credential_json, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `credential-${vc.vc_id}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Obtener icono según tipo de credencial
  const getVCIcon = (vcType: string) => {
    if (vcType === 'CarbonCredit') {
      return <BadgeCheck className="w-5 h-5 text-green-600" />;
    }
    return <FileText className="w-5 h-5 text-blue-600" />;
  };

  // Obtener estado de credencial
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded-full">
            <CheckCircle className="w-3 h-3" />
            Activa
          </span>
        );
      case 'revoked':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-red-100 text-red-700 rounded-full">
            <XCircle className="w-3 h-3" />
            Revocada
          </span>
        );
      case 'expired':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-700 rounded-full">
            <Clock className="w-3 h-3" />
            Expirada
          </span>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" />
            Credenciales Verificables
          </CardTitle>
          <CardDescription>
            Gestiona tus certificados ESG y créditos de carbono con credenciales W3C verificables
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Error */}
      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-700 font-medium">Error</p>
                <p className="text-sm text-red-600 mt-1">{error}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setError(null)}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lista de credenciales */}
      {credentials.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <FileText className="w-12 h-12 text-gray-400 mb-4" />
            <p className="text-gray-600 mb-2">No tienes credenciales verificables</p>
            <p className="text-sm text-gray-500">
              Las credenciales se generan automáticamente cuando alcanzas hitos de reducción de carbono
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {credentials.map((vc) => (
            <Card key={vc.vc_id} className="hover:shadow-md transition-shadow">
              <CardContent className="pt-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1">
                    {getVCIcon(vc.vc_type)}
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-gray-900">
                          {vc.vc_type === 'CarbonCredit' ? 'Crédito de Carbono' : vc.vc_type}
                        </h3>
                        {getStatusBadge(vc.status)}
                      </div>
                      <p className="text-sm text-gray-600 mb-2">
                        ID: {vc.vc_id}
                      </p>
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span>Emitido: {new Date(vc.issuance_date).toLocaleDateString()}</span>
                        {vc.expiration_date && (
                          <span>Expira: {new Date(vc.expiration_date).toLocaleDateString()}</span>
                        )}
                      </div>
                      {vc.merkle_root && (
                        <p className="text-xs text-gray-500 mt-1">
                          Merkle Root: {vc.merkle_root.substring(0, 16)}...
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => verifyCredential(vc)}
                      disabled={verifying === vc.vc_id}
                    >
                      {verifying === vc.vc_id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => downloadCredential(vc)}
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                    {vc.status === 'active' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => revokeCredential(vc.vc_id)}
                        disabled={revoking === vc.vc_id}
                        className="text-red-600 hover:text-red-700"
                      >
                        {revoking === vc.vc_id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Estado de emisión */}
      {issuing && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="flex items-center gap-3 py-4">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            <p className="text-sm text-blue-700">
              Emitiendo nueva credencial...
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
