import { useState, useEffect } from 'react';
import {
  Calendar,
  CheckCircle,
  XCircle,
  Link as LinkIcon,
  RefreshCw,
  Plus,
  ExternalLink,
  Clock,
  AlertCircle,
} from 'lucide-react';

interface CalendarIntegrationProps {
  tenantId?: string;
  onCalendarEvent?: (event: any) => void;
}

interface CalendarProvider {
  id: string;
  name: string;
  icon: React.ReactNode;
  color: string;
  connected: boolean;
  lastSync?: string;
  features: string[];
}

export default function CalendarIntegration({
  tenantId,
  onCalendarEvent,
}: CalendarIntegrationProps) {
  const [providers, setProviders] = useState<CalendarProvider[]>([
    {
      id: 'google',
      name: 'Google Calendar',
      icon: <Calendar className="w-5 h-5" />,
      color: 'from-blue-500/20 to-blue-600/20 border-blue-500/30',
      connected: false,
      features: [
        'Sincronización bidireccional',
        'Eventos familiares',
        'Recordatorios',
        'Invitaciones',
      ],
    },
    {
      id: 'outlook',
      name: 'Microsoft Outlook',
      icon: <Calendar className="w-5 h-5" />,
      color: 'from-red-500/20 to-red-600/20 border-red-500/30',
      connected: false,
      features: [
        'Sincronización con Office 365',
        'Calendario de trabajo',
        'Eventos familiares',
        'Recordatorios',
      ],
    },
    {
      id: 'apple',
      name: 'Apple Calendar',
      icon: <Calendar className="w-5 h-5" />,
      color: 'from-gray-500/20 to-gray-600/20 border-gray-500/30',
      connected: false,
      features: [
        'Sincronización iCloud',
        'Eventos del iPhone',
        'Recordatorios',
        'Calendario compartido',
      ],
    },
    {
      id: 'calDAV',
      name: 'CalDAV Genérico',
      icon: <Calendar className="w-5 h-5" />,
      color: 'from-purple-500/20 to-purple-600/20 border-purple-500/30',
      connected: false,
      features: [
        'Soporte estándar CalDAV',
        'Compatibilidad amplia',
        'Sincronización personalizada',
      ],
    },
  ]);

  const [connectingProvider, setConnectingProvider] = useState<string | null>(null);
  const [syncing, setSyncing] = useState<string | null>(null);
  const [upcomingEvents, setUpcomingEvents] = useState<any[]>([]);
  const [showAddEvent, setShowAddEvent] = useState(false);

  useEffect(() => {
    loadCalendarIntegrations();
    loadUpcomingEvents();
  }, [tenantId]);

  const loadCalendarIntegrations = async () => {
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');

      if (!token) return;

      const response = await fetch(`${backendUrl}/api/calendar/integrations`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        const connectedProviders = data.integrations || [];

        setProviders((prev) =>
          prev.map((provider) => ({
            ...provider,
            connected: connectedProviders.includes(provider.id),
            lastSync: data.lastSync?.[provider.id],
          }))
        );
      }
    } catch (err) {
      console.error('Failed to load calendar integrations:', err);
    }
  };

  const loadUpcomingEvents = async () => {
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');

      if (!token) return;

      const response = await fetch(`${backendUrl}/api/calendar/events/upcoming`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setUpcomingEvents(data.events || []);
      }
    } catch (err) {
      console.error('Failed to load upcoming events:', err);
    }
  };

  const handleConnectProvider = async (providerId: string) => {
    setConnectingProvider(providerId);

    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');

      if (!token) return;

      // Simulate OAuth flow - in production, this would redirect to OAuth provider
      const response = await fetch(`${backendUrl}/api/calendar/connect/${providerId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();

        if (data.authUrl) {
          // Redirect to OAuth provider
          window.location.href = data.authUrl;
        } else {
          // Connection successful
          setProviders((prev) =>
            prev.map((p) =>
              p.id === providerId
                ? { ...p, connected: true, lastSync: new Date().toISOString() }
                : p
            )
          );
        }
      }
    } catch (err) {
      console.error('Failed to connect calendar provider:', err);
    } finally {
      setConnectingProvider(null);
    }
  };

  const handleDisconnectProvider = async (providerId: string) => {
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');

      if (!token) return;

      const response = await fetch(`${backendUrl}/api/calendar/disconnect/${providerId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        setProviders((prev) =>
          prev.map((p) =>
            p.id === providerId ? { ...p, connected: false, lastSync: undefined } : p
          )
        );
      }
    } catch (err) {
      console.error('Failed to disconnect calendar provider:', err);
    }
  };

  const handleSyncProvider = async (providerId: string) => {
    setSyncing(providerId);

    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');

      if (!token) return;

      const response = await fetch(`${backendUrl}/api/calendar/sync/${providerId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();

        setProviders((prev) =>
          prev.map((p) => (p.id === providerId ? { ...p, lastSync: new Date().toISOString() } : p))
        );

        // Reload events after sync
        await loadUpcomingEvents();
      }
    } catch (err) {
      console.error('Failed to sync calendar provider:', err);
    } finally {
      setSyncing(null);
    }
  };

  const formatEventDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = date.getTime() - now.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 0) return 'Ya ocurrió';
    if (diffMins < 60) return `En ${diffMins} minutos`;
    if (diffHours < 24) return `En ${diffHours} horas`;
    if (diffDays < 7) return `En ${diffDays} días`;

    return date.toLocaleDateString('es-ES', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white mb-1">Integración de Calendarios</h2>
          <p className="text-slate-400 text-sm">
            Conecta tus calendarios para sincronizar eventos familiares
          </p>
        </div>
        <button
          onClick={() => setShowAddEvent(true)}
          className="px-4 py-2 bg-brand-teal-600 hover:bg-brand-teal-700 rounded-lg text-sm font-medium text-white transition-colors flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Agregar Evento
        </button>
      </div>

      {/* Connected Providers */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {providers.map((provider) => (
          <div
            key={provider.id}
            className={`bg-gradient-to-br ${provider.color} border rounded-2xl p-5 transition-all hover:scale-105`}
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-800/50 border border-slate-700 flex items-center justify-center">
                  {provider.icon}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{provider.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    {provider.connected ? (
                      <>
                        <CheckCircle className="w-4 h-4 text-green-400" />
                        <span className="text-green-400 text-xs">Conectado</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-slate-400" />
                        <span className="text-slate-400 text-xs">No conectado</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {provider.connected && (
                <button
                  onClick={() => handleSyncProvider(provider.id)}
                  disabled={syncing === provider.id}
                  className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors"
                  title="Sincronizar"
                >
                  <RefreshCw
                    className={`w-4 h-4 text-slate-400 ${syncing === provider.id ? 'animate-spin' : ''}`}
                  />
                </button>
              )}
            </div>

            {provider.lastSync && (
              <div className="flex items-center gap-2 mb-3 text-xs text-slate-400">
                <Clock className="w-3 h-3" />
                Última sincronización: {new Date(provider.lastSync).toLocaleString('es-ES')}
              </div>
            )}

            <div className="flex flex-wrap gap-2 mb-4">
              {provider.features.map((feature, index) => (
                <span
                  key={index}
                  className="px-2 py-1 bg-slate-800/50 rounded-md text-xs text-slate-300"
                >
                  {feature}
                </span>
              ))}
            </div>

            <div className="flex gap-2">
              {provider.connected ? (
                <>
                  <button
                    onClick={() => handleDisconnectProvider(provider.id)}
                    className="flex-1 px-3 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 rounded-lg text-sm text-red-400 transition-colors"
                  >
                    Desconectar
                  </button>
                  <button
                    onClick={() => window.open('https://calendar.google.com', '_blank')}
                    className="p-2 bg-slate-800/50 hover:bg-slate-700/50 border border-slate-700 rounded-lg transition-colors"
                    title="Abrir calendario"
                  >
                    <ExternalLink className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              ) : (
                <button
                  onClick={() => handleConnectProvider(provider.id)}
                  disabled={connectingProvider === provider.id}
                  className="flex-1 px-3 py-2 bg-brand-teal-600 hover:bg-brand-teal-700 rounded-lg text-sm text-white transition-colors flex items-center justify-center gap-2"
                >
                  {connectingProvider === provider.id ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Conectando...
                    </>
                  ) : (
                    <>
                      <LinkIcon className="w-4 h-4" />
                      Conectar
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Upcoming Events */}
      {upcomingEvents.length > 0 && (
        <div className="bg-slate-900/50 border border-slate-700 rounded-2xl p-6">
          <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-brand-teal-400" />
            Próximos Eventos Sincronizados
          </h3>
          <div className="space-y-3">
            {upcomingEvents.map((event, index) => (
              <div
                key={index}
                className="flex items-center gap-4 p-4 bg-slate-800/50 rounded-xl hover:bg-slate-800 transition-colors"
              >
                <div className="w-12 h-12 rounded-xl bg-brand-teal-500/20 border border-brand-teal-500/30 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-brand-teal-400" />
                </div>
                <div className="flex-1">
                  <h4 className="text-white font-medium">{event.title}</h4>
                  <p className="text-slate-400 text-sm">{event.description || 'Sin descripción'}</p>
                </div>
                <div className="text-right">
                  <p className="text-brand-teal-400 text-sm font-medium">
                    {formatEventDate(event.start)}
                  </p>
                  <p className="text-slate-500 text-xs">
                    {event.provider === 'google'
                      ? 'Google Calendar'
                      : event.provider === 'outlook'
                        ? 'Outlook'
                        : event.provider === 'apple'
                          ? 'Apple Calendar'
                          : 'Calendario'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Setup Guide */}
      <div className="bg-blue-950/30 border border-blue-500/30 rounded-2xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center flex-shrink-0">
            <AlertCircle className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white mb-2">Guía de Configuración</h3>
            <ul className="space-y-2 text-slate-300 text-sm">
              <li className="flex items-start gap-2">
                <span className="text-blue-400">1.</span>
                <span>Selecciona el proveedor de calendario que deseas conectar</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-400">2.</span>
                <span>Completa el proceso de autorización OAuth</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-400">3.</span>
                <span>Los eventos se sincronizarán automáticamente con tu calendario familiar</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-400">4.</span>
                <span>Puedes gestionar permisos y desconectar en cualquier momento</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
