/**
 * FamilyCalendarManager for Family Calendar and Schedules
 *
 * Family calendar with:
 * - Events and activities
 * - Special schedules
 * - Recurring events
 * - Integration with school calendars
 */

import { useState, useEffect, useCallback } from 'react';
import { Calendar, Plus, Clock, MapPin, Users, Edit, Trash2, Repeat, Filter } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface FamilyEvent {
  id: string;
  title: string;
  description?: string;
  event_type:
    'study_session' | 'family_activity' | 'curfew_adjustment' | 'vacation' | 'special_event';
  start_time: string;
  end_time: string;
  is_all_day: boolean;
  participant_child_ids: string[];
  special_rules: any;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
}

export default function FamilyCalendarManager({ familyId }: { familyId?: string }) {
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [selectedDate, setSelectedDate] = useState(new Date());

  const EVENT_TYPES = [
    { id: 'study_session', label: 'Sesión de Estudio', color: 'blue' },
    { id: 'family_activity', label: 'Actividad Familiar', color: 'green' },
    { id: 'curfew_adjustment', label: 'Ajuste de Toque de Queda', color: 'orange' },
    { id: 'vacation', label: 'Vacaciones', color: 'purple' },
    { id: 'special_event', label: 'Evento Especial', color: 'pink' },
  ];

  // Tailwind no compila clases dinámicas — mapa estático.
  const EVENT_COLORS: Record<string, { border: string; bg: string; badge: string }> = {
    blue: {
      border: 'border-blue-500',
      bg: 'bg-blue-500/10',
      badge: 'bg-blue-500/20 text-blue-300',
    },
    green: {
      border: 'border-emerald-500',
      bg: 'bg-emerald-500/10',
      badge: 'bg-emerald-500/20 text-emerald-300',
    },
    orange: {
      border: 'border-amber-500',
      bg: 'bg-amber-500/10',
      badge: 'bg-amber-500/20 text-amber-300',
    },
    purple: {
      border: 'border-purple-500',
      bg: 'bg-purple-500/10',
      badge: 'bg-purple-500/20 text-purple-300',
    },
    pink: {
      border: 'border-pink-500',
      bg: 'bg-pink-500/10',
      badge: 'bg-pink-500/20 text-pink-300',
    },
    gray: {
      border: 'border-slate-500',
      bg: 'bg-white/[0.04]',
      badge: 'bg-white/10 text-slate-300',
    },
  };

  const fetchEvents = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/family-calendar');
      if (res.ok) {
        const data = await res.json();
        setEvents(Array.isArray(data?.events) ? data.events : []);
      } else {
        setEvents([]);
      }
    } catch {
      setEvents([]);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const handleDeleteEvent = async (eventId: string) => {
    try {
      const res = await authenticatedFetch(`/api/v1/family-calendar/${eventId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setEvents((prev) => prev.filter((e) => e.id !== eventId));
      }
    } catch {
      // Error de red: no quitar el evento de la lista.
    }
  };

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Calendario Familiar
          </h3>
          <div className="flex items-center gap-2">
            <button
              disabled
              title="Próximamente"
              className="bg-white/20 rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
            >
              <Filter className="w-4 h-4" />
              Filtrar
            </button>
            <button
              disabled
              title="Próximamente"
              className="bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              Nuevo Evento
            </button>
          </div>
        </div>
      </div>

      <div className="p-6">
        {/* Calendar Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <button disabled title="Próximamente" className="p-2 hover:bg-white/10 rounded-lg">
              <Clock className="w-5 h-5 text-slate-400" />
            </button>
            <h4 className="text-lg font-semibold text-white">
              {selectedDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}
            </h4>
            <button disabled title="Próximamente" className="p-2 hover:bg-white/10 rounded-lg">
              <Clock className="w-5 h-5 text-slate-400" />
            </button>
          </div>

          <div className="flex gap-1 bg-white/[0.06] rounded-lg p-1">
            {['month', 'week', 'day'].map((v) => (
              <button
                key={v}
                onClick={() => setView(v as any)}
                className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                  view === v ? 'bg-white/[0.12] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {v === 'month' ? 'Mes' : v === 'week' ? 'Semana' : 'Día'}
              </button>
            ))}
          </div>
        </div>

        {/* Events List */}
        <div className="space-y-3">
          {events.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <Calendar className="w-12 h-12 mx-auto mb-3 text-slate-600" />
              <p>No hay eventos programados</p>
            </div>
          ) : (
            events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                eventType={EVENT_TYPES.find((t) => t.id === event.event_type)}
                colors={EVENT_COLORS[event.event_type] ?? EVENT_COLORS.gray}
                onDelete={() => handleDeleteEvent(event.id)}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function EventCard({ event, eventType, onDelete, colors }: any) {
  const c = colors ?? {
    border: 'border-slate-500',
    bg: 'bg-white/[0.04]',
    badge: 'bg-white/10 text-slate-300',
  };

  return (
    <div className={`border-l-4 ${c.border} ${c.bg} rounded-r-lg p-4`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-semibold text-white">{event.title}</h4>
            <span className={`text-xs px-2 py-0.5 rounded-full ${c.badge}`}>
              {eventType?.label}
            </span>
          </div>
          {event.description && <p className="text-sm text-slate-400 mb-2">{event.description}</p>}
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>
                {new Date(event.start_time).toLocaleTimeString('es-ES', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {' - '}
                {new Date(event.end_time).toLocaleTimeString('es-ES', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            {event.participant_child_ids.length > 0 && (
              <div className="flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>{event.participant_child_ids.length} participantes</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-1">
          <button
            disabled
            title="Próximamente"
            className="p-2 bg-white/[0.06] rounded-lg text-slate-400 opacity-50 cursor-not-allowed"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            onClick={onDelete}
            className="p-2 bg-white/[0.06] hover:bg-red-500/10 rounded-lg text-slate-400 hover:text-red-400"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
