/**
 * PermissionRequestSystem for Requesting Exceptions
 *
 * Permission request system:
 * - Extra screen time requests
 * - Curfew extensions
 * - App/website access requests
 * - Bypass mode requests
 * - Parent approval workflow
 */

import { useState, useEffect, useCallback } from 'react';
import { Clock, Smartphone, Globe, Unlock, Send, Check, X, AlertCircle, Timer } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface PermissionRequest {
  id: string;
  requesting_child_id: string;
  child_name?: string;
  request_type:
    'extra_screen_time' | 'curfew_extension' | 'app_access' | 'website_access' | 'bypass_mode';
  reason: string;
  requested_duration_minutes: number;
  proposed_start_time: string;
  proposed_end_time: string;
  status: 'pending' | 'approved' | 'denied' | 'cancelled' | 'expired';
  created_at: string;
  expires_at: string;
}

export default function PermissionRequestSystem({
  familyId,
  userId,
}: {
  familyId?: string;
  userId?: string;
}) {
  const [requests, setRequests] = useState<PermissionRequest[]>([]);
  const [showNewRequest, setShowNewRequest] = useState(false);
  const [newRequestType, setNewRequestType] = useState<
    'extra_screen_time' | 'curfew_extension' | 'app_access' | 'website_access' | 'bypass_mode'
  >('extra_screen_time');

  const REQUEST_TYPES = [
    { id: 'extra_screen_time', label: 'Tiempo Extra', icon: Clock, color: 'blue' },
    { id: 'curfew_extension', label: 'Extensión Toque de Queda', icon: Timer, color: 'orange' },
    { id: 'app_access', label: 'Acceso a App', icon: Smartphone, color: 'purple' },
    { id: 'website_access', label: 'Acceso a Sitio Web', icon: Globe, color: 'green' },
    { id: 'bypass_mode', label: 'Modo Bypass', icon: Unlock, color: 'red' },
  ];

  // Tailwind no compila clases dinámicas — mapa estático de acentos.
  const REQUEST_COLORS: Record<string, string> = {
    blue: 'bg-blue-500/15 text-blue-300',
    orange: 'bg-amber-500/15 text-amber-300',
    purple: 'bg-purple-500/15 text-purple-300',
    green: 'bg-emerald-500/15 text-emerald-300',
    red: 'bg-red-500/15 text-red-300',
    gray: 'bg-white/[0.08] text-slate-300',
  };

  const fetchRequests = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/permission-requests');
      if (res.ok) {
        const data = await res.json();
        setRequests(Array.isArray(data?.requests) ? data.requests : []);
      } else {
        setRequests([]);
      }
    } catch {
      setRequests([]);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const respondToRequest = async (requestId: string, status: 'approved' | 'denied') => {
    try {
      const res = await authenticatedFetch(`/api/v1/permission-requests/${requestId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const data = await res.json();
        const updated = data?.request;
        if (updated) {
          setRequests((reqs) => reqs.map((r) => (r.id === requestId ? { ...r, ...updated } : r)));
        } else {
          await fetchRequests();
        }
      }
    } catch {
      // Error de red: no modificar el estado local para no mostrar datos falsos.
    }
  };

  const handleApprove = (requestId: string) => respondToRequest(requestId, 'approved');
  const handleDeny = (requestId: string) => respondToRequest(requestId, 'denied');

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="bg-gradient-to-r from-purple-600 to-pink-700 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Send className="w-5 h-5" />
            Solicitudes de Permiso
          </h3>
          <button
            disabled
            title="Próximamente: la creación de solicitudes la inician los hijos desde su dispositivo"
            className="bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
            Nueva Solicitud
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {requests.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <Send className="w-12 h-12 mx-auto mb-3 text-slate-600" />
            <p>No hay solicitudes pendientes</p>
          </div>
        ) : (
          requests
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
            .map((req) => (
              <RequestCard
                key={req.id}
                request={req}
                requestType={REQUEST_TYPES.find((t) => t.id === req.request_type)}
                iconClass={REQUEST_COLORS[req.request_type] ?? REQUEST_COLORS.gray}
                onApprove={() => handleApprove(req.id)}
                onDeny={() => handleDeny(req.id)}
              />
            ))
        )}
      </div>

      {showNewRequest && (
        <NewRequestModal
          requestType={newRequestType}
          onClose={() => setShowNewRequest(false)}
          onSubmit={() => setShowNewRequest(false)}
        />
      )}
    </div>
  );
}

function RequestCard({ request, requestType, iconClass, onApprove, onDeny }: any) {
  const Icon = requestType?.icon || Clock;

  return (
    <div
      className={`border rounded-xl p-4 ${
        request.status === 'pending'
          ? 'border-white/[0.08] bg-white/[0.02]'
          : 'border-white/[0.05] bg-white/[0.01]'
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-lg ${iconClass ?? 'bg-white/[0.08] text-slate-300'} flex items-center justify-center flex-shrink-0`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h4 className="font-semibold text-white">{request.child_name || 'Hijo/a'}</h4>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  request.status === 'pending'
                    ? 'bg-amber-500/15 text-amber-300'
                    : request.status === 'approved'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : request.status === 'denied'
                        ? 'bg-red-500/15 text-red-300'
                        : 'bg-white/[0.08] text-slate-300'
                }`}
              >
                {request.status === 'pending'
                  ? 'Pendiente'
                  : request.status === 'approved'
                    ? 'Aprobado'
                    : request.status === 'denied'
                      ? 'Denegado'
                      : request.status}
              </span>
            </div>
            <p className="text-sm text-slate-400 mb-2">{request.reason}</p>
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span>{requestType?.label}</span>
              <span>{request.requested_duration_minutes} min</span>
              <span>
                {new Date(request.expires_at).toLocaleTimeString('es-ES', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>
        </div>

        {request.status === 'pending' && (
          <div className="flex gap-2">
            <button
              onClick={onDeny}
              className="p-2 bg-red-500/15 text-red-300 rounded-lg hover:bg-red-500/25 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              onClick={onApprove}
              className="p-2 bg-emerald-500/15 text-emerald-300 rounded-lg hover:bg-emerald-500/25 transition-colors"
            >
              <Check className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function NewRequestModal({ requestType, onClose, onSubmit }: any) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-[#151B2E] rounded-2xl p-6 max-w-md w-full mx-4 border border-white/[0.08]">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-white">Nueva Solicitud</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2" htmlFor="fld-razon">
              Razón
            </label>
            <textarea
              id="fld-razon"
              className="w-full px-3 py-2 border border-white/[0.12] rounded-lg bg-white/[0.04] text-white placeholder:text-slate-500 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              rows={3}
              placeholder="¿Por qué necesitas este permiso?"
            />
          </div>
          <div>
            <label
              className="block text-sm font-medium text-slate-300 mb-2"
              htmlFor="fld-duracion-minutos"
            >
              Duración (minutos)
            </label>
            <input
              id="fld-duracion-minutos"
              type="number"
              className="w-full px-3 py-2 border border-white/[0.12] rounded-lg bg-white/[0.04] text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              defaultValue={30}
            />
          </div>
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-white/[0.12] rounded-lg text-slate-300 hover:bg-white/[0.06] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Enviar Solicitud
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
