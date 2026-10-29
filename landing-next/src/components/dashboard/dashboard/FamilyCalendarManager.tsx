/**
 * FamilyCalendarManager for Family Calendar and Schedules
 *
 * Family calendar with:
 * - Events and activities
 * - Special schedules
 * - Recurring events
 * - Integration with school calendars
 */

import { useState } from 'react';
import { Calendar, Plus, Clock, MapPin, Users, Edit, Trash2, Repeat, Filter } from 'lucide-react';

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

  // Mock data
  useState(() => {
    setEvents([
      {
        id: '1',
        title: 'Hora de Estudio - Mateo',
        description: 'Sesión de matemáticas y ciencias',
        event_type: 'study_session',
        start_time: new Date().toISOString(),
        end_time: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        is_all_day: false,
        participant_child_ids: ['child-1'],
        special_rules: { screen_time_blocked: true },
        status: 'scheduled',
      },
      {
        id: '2',
        title: 'Noche de Juegos Familiar',
        description: 'Actividad familiar semanal',
        event_type: 'family_activity',
        start_time: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
        end_time: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000).toISOString(),
        is_all_day: false,
        participant_child_ids: ['child-1', 'child-2'],
        special_rules: { extra_screen_time: 120 },
        status: 'scheduled',
      },
    ]);
  });

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-green-500 to-teal-600 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Calendario Familiar
          </h3>
          <div className="flex items-center gap-2">
            <button className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Filtrar
            </button>
            <button className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2">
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
            <button className="p-2 hover:bg-gray-100 rounded-lg">
              <Clock className="w-5 h-5 text-gray-600" />
            </button>
            <h4 className="text-lg font-semibold text-gray-900">
              {selectedDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}
            </h4>
            <button className="p-2 hover:bg-gray-100 rounded-lg">
              <Clock className="w-5 h-5 text-gray-600" />
            </button>
          </div>

          <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
            {['month', 'week', 'day'].map((v) => (
              <button
                key={v}
                onClick={() => setView(v as any)}
                className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                  view === v ? 'bg-white text-gray-900 shadow' : 'text-gray-600 hover:text-gray-900'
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
            <div className="text-center py-8 text-gray-500">
              <Calendar className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p>No hay eventos programados</p>
            </div>
          ) : (
            events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                eventType={EVENT_TYPES.find((t) => t.id === event.event_type)}
                onEdit={() => {}}
                onDelete={() => setEvents((prev) => prev.filter((e) => e.id !== event.id))}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function EventCard({ event, eventType, onEdit, onDelete }: any) {
  const color = eventType?.color || 'gray';

  return (
    <div className={`border-l-4 border-${color}-500 bg-${color}-50 rounded-r-lg p-4`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-semibold text-gray-900">{event.title}</h4>
            <span className={`text-xs px-2 py-0.5 rounded-full bg-${color}-200 text-${color}-700`}>
              {eventType?.label}
            </span>
          </div>
          {event.description && <p className="text-sm text-gray-600 mb-2">{event.description}</p>}
          <div className="flex items-center gap-4 text-xs text-gray-500">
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
            onClick={onEdit}
            className="p-2 bg-white hover:bg-gray-100 rounded-lg text-gray-600"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            onClick={onDelete}
            className="p-2 bg-white hover:bg-red-50 rounded-lg text-gray-600 hover:text-red-600"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
