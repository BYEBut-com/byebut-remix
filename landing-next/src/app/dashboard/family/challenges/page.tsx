'use client';

import { useState, useEffect } from 'react';
import { Trophy, Clock, Users, Star, Plus, CheckCircle } from 'lucide-react';

interface Challenge {
  id: string;
  title: string;
  description: string;
  points: number;
  status: 'active' | 'completed' | 'expired';
  participants: number;
  deadline: string;
  category: 'screen_time' | 'physical' | 'educational' | 'family';
}

export default function FamilyChallengesPage() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');

  useEffect(() => {
    // Mock data - replace with real API call
    setChallenges([
      {
        id: '1',
        title: '7 días de uso consciente',
        description: 'Reduce screen time to under 1 hour daily for a week',
        points: 500,
        status: 'active',
        participants: 3,
        deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        category: 'screen_time',
      },
      {
        id: '2',
        title: 'Lectura en familia',
        description: 'Read together for 30 minutes daily',
        points: 300,
        status: 'active',
        participants: 4,
        deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        category: 'family',
      },
      {
        id: '3',
        title: 'Tiempo al aire libre',
        description: 'Spend 2 hours outdoors each day',
        points: 400,
        status: 'completed',
        participants: 3,
        deadline: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        category: 'physical',
      },
    ]);
    setLoading(false);
  }, []);

  const filteredChallenges = challenges.filter((c) =>
    filter === 'all' ? true : c.status === filter
  );

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'screen_time':
        return 'bg-blue-100 text-blue-800';
      case 'physical':
        return 'bg-green-100 text-green-800';
      case 'educational':
        return 'bg-purple-100 text-purple-800';
      case 'family':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'completed':
        return 'bg-blue-100 text-blue-800';
      case 'expired':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Cargando desafíos...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Desafíos Familiares</h1>
              <p className="text-gray-600">
                Vista previa; no registra participación ni progreso real.
              </p>
            </div>
            <button
              className="flex items-center gap-2 bg-gray-200 text-gray-600 px-4 py-2 rounded-lg cursor-not-allowed"
              disabled
              title="La creación de desafíos todavía no está disponible."
            >
              <Plus className="w-4 h-4" />
              No disponible
            </button>
          </div>
          <p role="status" className="mt-2 text-sm font-medium text-amber-800">
            [DEMO] Desafíos, participantes, puntos y estadísticas son ejemplos; no se guarda
            progreso ni se entregan recompensas.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3">
              <Trophy className="w-8 h-8 text-yellow-500" />
              <div>
                <div className="text-2xl font-bold text-gray-900">1,250</div>
                <div className="text-sm text-gray-600">Puntos Totales</div>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-8 h-8 text-green-500" />
              <div>
                <div className="text-2xl font-bold text-gray-900">12</div>
                <div className="text-sm text-gray-600">Desafíos Completados</div>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3">
              <Users className="w-8 h-8 text-blue-500" />
              <div>
                <div className="text-2xl font-bold text-gray-900">4</div>
                <div className="text-sm text-gray-600">Miembros Activos</div>
              </div>
            </div>
          </div>
        </div>

        {/* Filter */}
        <div className="flex gap-2 mb-6">
          {(['all', 'active', 'completed'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg ${
                filter === f
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {f === 'all' ? 'Todos' : f === 'active' ? 'Activos' : 'Completados'}
            </button>
          ))}
        </div>

        {/* Challenges Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredChallenges.map((challenge) => (
            <div
              key={challenge.id}
              className="bg-white rounded-lg shadow hover:shadow-lg transition"
            >
              <div className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <span
                      className={`inline-block px-2 py-1 rounded text-xs font-medium mb-2 ${getCategoryColor(challenge.category)}`}
                    >
                      {challenge.category.replace('_', ' ')}
                    </span>
                    <h3 className="text-lg font-semibold text-gray-900">{challenge.title}</h3>
                    <p className="text-sm text-gray-600 mt-1">{challenge.description}</p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${getStatusColor(challenge.status)}`}
                  >
                    {challenge.status}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-sm text-gray-600 mb-4">
                  <div className="flex items-center gap-1">
                    <Star className="w-4 h-4 text-yellow-500" />
                    <span>{challenge.points} puntos</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Users className="w-4 h-4" />
                    <span>{challenge.participants} participantes</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 text-sm text-gray-600 mb-4">
                  <Clock className="w-4 h-4" />
                  <span>{new Date(challenge.deadline).toLocaleDateString()}</span>
                </div>

                <button
                  className="w-full py-2 rounded-lg font-medium bg-gray-100 text-gray-700 cursor-not-allowed"
                  disabled
                  title="La participación no está disponible en esta demostración."
                >
                  Vista de demostración
                </button>
              </div>
            </div>
          ))}
        </div>

        {filteredChallenges.length === 0 && (
          <div className="bg-white rounded-lg shadow p-12 text-center">
            <Trophy className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600">No hay desafíos con este filtro</p>
          </div>
        )}
      </div>
    </div>
  );
}
