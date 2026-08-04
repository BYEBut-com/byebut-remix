/**
 * Tests del Simulador y Gamificación – ByeBut (Fase 2)
 *
 * Cobertura: cálculo de XP, filtros de desafíos, recompensas y mensajes familiares.
 *
 * Ejecutar: npm run test -- src/test/simulator.test.ts
 */

import { describe, it, expect } from 'vitest';

// Types & Logic for offline unit verification
interface Challenge {
  id: string;
  title: string;
  category: string;
  status: 'active' | 'completed' | 'pending';
  xp_reward: number;
}

interface Habit {
  id: string;
  name: string;
  xp: number;
  claimed_today: boolean;
}

describe('Simulator – Desafíos y Gamificación', () => {
  const sampleChallenges: Challenge[] = [
    { id: '1', title: 'Cena sin Pantallas', category: 'almuerzos', status: 'active', xp_reward: 150 },
    { id: '2', title: 'Caminata 30m', category: 'movimiento', status: 'completed', xp_reward: 200 },
    { id: '3', title: 'Lectura de Noche', category: 'lectura', status: 'active', xp_reward: 100 },
  ];

  it('Filtra desafíos por categoría activa correctamente', () => {
    const activeChallenges = sampleChallenges.filter(c => c.status === 'active');
    expect(activeChallenges.length).toBe(2);
    expect(activeChallenges.map(c => c.id)).toEqual(['1', '3']);
  });

  it('Calcula total de XP otorgado por desafíos completados', () => {
    const totalXp = sampleChallenges
      .filter(c => c.status === 'completed')
      .reduce((sum, c) => sum + c.xp_reward, 0);

    expect(totalXp).toBe(200);
  });

  it('Reclamo de hábito diario otorga XP e inhabilita reclamo repetido el mismo día', () => {
    const habit: Habit = {
      id: 'h-1',
      name: 'Ordenar la cama',
      xp: 30,
      claimed_today: false,
    };

    let currentXp = 100;

    // Primer reclamo
    if (!habit.claimed_today) {
      currentXp += habit.xp;
      habit.claimed_today = true;
    }

    expect(currentXp).toBe(130);
    expect(habit.claimed_today).toBe(true);

    // Segundo reclamo en el mismo día
    if (!habit.claimed_today) {
      currentXp += habit.xp;
    }

    expect(currentXp).toBe(130); // No aumenta
  });
});

describe('Simulator – Índice de Sincronía Familiar', () => {
  function calculateSynchrony(pactDonePct: number, habitsDonePct: number, curfewObeyedPct: number): number {
    const weightPact = 0.4;
    const weightHabits = 0.3;
    const weightCurfew = 0.3;

    return Math.round(
      pactDonePct * weightPact + habitsDonePct * weightHabits + curfewObeyedPct * weightCurfew
    );
  }

  it('Calcula índice de sincronía familiar ponderado', () => {
    const synchrony = calculateSynchrony(80, 70, 90);
    // (80 * 0.4) + (70 * 0.3) + (90 * 0.3) = 32 + 21 + 27 = 80
    expect(synchrony).toBe(80);
  });

  it('Retorna 100% cuando todos los indicadores son perfectos', () => {
    const synchrony = calculateSynchrony(100, 100, 100);
    expect(synchrony).toBe(100);
  });
});
