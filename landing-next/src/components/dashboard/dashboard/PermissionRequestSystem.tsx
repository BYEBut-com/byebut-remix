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

import { useState } from 'react';
import { Clock, Smartphone, Globe, Unlock, Send, Check, X, AlertCircle, Timer } from 'lucide-react';

interface PermissionRequest {
  id: string;
  requesting_child_id: string;
  child_name: string;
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

  // Mock data
  useState(() => {
    setRequests([
      {
        id: 'req-1',
        requesting_child_id: 'child-1',
        child_name: 'Mateo',
        request_type: 'extra_screen_time',
        reason: 'Quiero terminar mi juego',
        requested_duration_minutes: 30,
        proposed_start_time: new Date().toISOString(),
        proposed_end_time: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        status: 'pending',
        created_at: new Date(Date.now() - 60000).toISOString(),
        expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      },
      {
        id: 'req-2',
        requesting_child_id: 'child-2',
        child_name: 'Sofía',
        request_type: 'curfew_extension',
        reason: 'Estudio para examen de matemáticas',
        requested_duration_minutes: 60,
        proposed_start_time: new Date(Date.now() + 3600000).toISOString(),
        proposed_end_time: new Date(Date.now() + 7200000).toISOString(),
        status: 'approved',
        created_at: new Date(Date.now() - 3600000).toISOString(),
        expires_at: new Date(Date.now() + 7200000).toISOString(),
      },
    ]);
  });

  const handleApprove = (requestId: string) => {
    setRequests((reqs) =>
      reqs.map((r) => (r.id === requestId ? { ...r, status: 'approved' as const } : r))
    );
  };

  const handleDeny = (requestId: string) => {
    setRequests((reqs) =>
      reqs.map((r) => (r.id === requestId ? { ...r, status: 'denied' as const } : r))
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-purple-500 to-pink-600 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Send className="w-5 h-5" />
            Solicitudes de Permiso
          </h3>
          <button
            onClick={() => setShowNewRequest(true)}
            className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            Nueva Solicitud
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {requests.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Send className="w-12 h-12 mx-auto mb-3 text-gray-300" />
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

function RequestCard({ request, requestType, onApprove, onDeny }: any) {
  const Icon = requestType?.icon || Clock;
  const color = requestType?.color || 'gray';

  return (
    <div
      className={`border rounded-xl p-4 ${
        request.status === 'pending' ? 'border-gray-200 bg-white' : 'border-gray-100 bg-gray-50'
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-lg bg-${color}-100 flex items-center justify-center flex-shrink-0`}
          >
            <Icon className={`w-5 h-5 text-${color}-600`} />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h4 className="font-semibold text-gray-900">{request.child_name}</h4>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  request.status === 'pending'
                    ? 'bg-yellow-100 text-yellow-700'
                    : request.status === 'approved'
                      ? 'bg-green-100 text-green-700'
                      : request.status === 'denied'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-gray-100 text-gray-700'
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
            <p className="text-sm text-gray-600 mb-2">{request.reason}</p>
            <div className="flex items-center gap-4 text-xs text-gray-500">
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
              className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              onClick={onApprove}
              className="p-2 bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition-colors"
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
      <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-gray-900">Nueva Solicitud</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Razón</label>
            <textarea
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              rows={3}
              placeholder="¿Por qué necesitas este permiso?"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Duración (minutos)
            </label>
            <input
              type="number"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              defaultValue={30}
            />
          </div>
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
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
