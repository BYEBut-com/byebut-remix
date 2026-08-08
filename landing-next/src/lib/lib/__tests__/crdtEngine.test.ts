/**
 * ByeBut Remix - Pruebas del Motor CRDT
 * 
 * Pruebas unitarias para el algoritmo LWW Vector Clock
 * y fusión determinista de estado CRDT
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { CRDTEngine, serializeCRDTState, deserializeCRDTState } from '../crdtEngine';

describe('CRDTEngine - LWW Vector Clock', () => {
  let engine1: CRDTEngine;
  let engine2: CRDTEngine;

  beforeEach(() => {
    engine1 = new CRDTEngine('device-1');
    engine2 = new CRDTEngine('device-2');
  });

  describe('Inicialización', () => {
    it('debería crear motor con deviceId correcto', () => {
      expect(engine1.getDeviceId()).toBe('device-1');
    });

    it('debería inicializar vector clock con contador en 0', () => {
      const vc = engine1.getVectorClock();
      expect(vc['device-1']).toBe(0);
    });

    it('debería inicializar estado con valores por defecto', () => {
      const state = engine1.getState();
      expect(state.experiencePoints.value).toBe(0);
      expect(state.curfewState.value.isActive).toBe(false);
    });
  });

  describe('Registro LWW - Last-Write-Wins', () => {
    it('debería actualizar experiencePoints con timestamp mayor', () => {
      engine1.addExperiencePoints(100);
      const state = engine1.getState();
      expect(state.experiencePoints.value).toBe(100);
      expect(state.experiencePoints.deviceId).toBe('device-1');
    });

    it('debería incrementar vector clock en cada actualización', () => {
      const vc1 = engine1.getVectorClock();
      engine1.addExperiencePoints(50);
      const vc2 = engine1.getVectorClock();
      expect(vc2['device-1']).toBe(vc1['device-1'] + 1);
    });

    it('debería actualizar curfewState correctamente', () => {
      engine1.updateCurfewState({
        isActive: true,
        startTime: '22:00',
        endTime: '07:00',
      });
      const state = engine1.getState();
      expect(state.curfewState.value.isActive).toBe(true);
      expect(state.curfewState.value.startTime).toBe('22:00');
    });
  });

  describe('Reglas Locales', () => {
    it('debería actualizar reglas locales del dispositivo', () => {
      engine1.updateLocalRules({
        blockSocialMedia: true,
        blockGames: false,
      });
      const state = engine1.getState();
      const rules = state.localRules['device-1'].value;
      expect(rules.blockSocialMedia).toBe(true);
      expect(rules.blockGames).toBe(false);
    });

    it('debería mantener deviceId en reglas locales', () => {
      engine1.updateLocalRules({
        allowedApps: ['app1', 'app2'],
      });
      const state = engine1.getState();
      expect(state.localRules['device-1'].value.deviceId).toBe('device-1');
    });
  });

  describe('Cuotas de Tiempo de Pantalla', () => {
    it('debería actualizar cuota de tiempo de pantalla', () => {
      engine1.updateScreenTimeQuota('youtube', {
        dailyLimitMinutes: 120,
        usedMinutes: 0,
      });
      const state = engine1.getState();
      const quota = state.screenTimeQuotas['device-1:youtube'].value.value;
      expect(quota.dailyLimitMinutes).toBe(120);
    });

    it('debería registrar tiempo usado', () => {
      engine1.updateScreenTimeQuota('youtube', {
        dailyLimitMinutes: 60,
        usedMinutes: 0,
      });
      engine1.addScreenTimeUsage('youtube', 30);
      const state = engine1.getState();
      const quota = state.screenTimeQuotas['device-1:youtube'].value.value;
      expect(quota.usedMinutes).toBe(30);
    });

    it('debería limitar tiempo usado al límite diario', () => {
      engine1.updateScreenTimeQuota('youtube', {
        dailyLimitMinutes: 60,
        usedMinutes: 50,
      });
      engine1.addScreenTimeUsage('youtube', 20);
      const state = engine1.getState();
      const quota = state.screenTimeQuotas['device-1:youtube'].value.value;
      expect(quota.usedMinutes).toBe(60); // Limitado al máximo
    });
  });

  describe('Progreso de Hábitos', () => {
    it('debería actualizar progreso de hábito', () => {
      engine1.updateHabitProgress('exercise', {
        streak: 5,
        lastCompleted: '2024-01-15',
      });
      const state = engine1.getState();
      const progress = state.habitProgress['device-1:exercise'].value.value;
      expect(progress.streak).toBe(5);
    });

    it('debería marcar hábito como completado', () => {
      engine1.completeHabit('reading');
      const state = engine1.getState();
      const progress = state.habitProgress['device-1:reading'].value.value;
      const today = new Date().toISOString().split('T')[0];
      expect(progress.completedDates).toContain(today);
    });

    it('debería calcular streak correctamente', () => {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      const today = new Date().toISOString().split('T')[0];
      
      engine1.updateHabitProgress('meditation', {
        completedDates: [yesterday],
        streak: 1,
      });
      engine1.completeHabit('meditation');
      
      const state = engine1.getState();
      const progress = state.habitProgress['device-1:meditation'].value.value;
      expect(progress.streak).toBeGreaterThanOrEqual(2);
    });

    it('debería otorgar XP al completar hábito', () => {
      const initialXP = engine1.getState().experiencePoints.value;
      engine1.completeHabit('exercise');
      const finalXP = engine1.getState().experiencePoints.value;
      expect(finalXP).toBe(initialXP + 10);
    });
  });

  describe('Logros', () => {
    it('debería añadir logro', () => {
      engine1.addAchievement('first-habit');
      const state = engine1.getState();
      expect(state.achievements.get('first-habit')?.value).toBe(true);
    });

    it('no debería duplicar logro existente', () => {
      engine1.addAchievement('streak-7');
      engine1.addAchievement('streak-7');
      const state = engine1.getState();
      // Solo debería existir una entrada
      const entries = Array.from(state.achievements.entries());
      const streakEntries = entries.filter(([id]) => id === 'streak-7');
      expect(streakEntries.length).toBe(1);
    });
  });

  describe('Fusión de Estado CRDT (Merge)', () => {
    it('debería fusionar estados de dos dispositivos', () => {
      // Device 1: añade XP y hábito
      engine1.addExperiencePoints(100);
      engine1.completeHabit('exercise');

      // Device 2: añade XP diferente y regla
      engine2.addExperiencePoints(50);
      engine2.updateLocalRules({ blockSocialMedia: true });

      // Fusionar estado de device 2 en device 1
      const state2 = engine2.getState();
      engine1.merge(state2);

      const mergedState = engine1.getState();
      
      // XP debería ser el valor más alto (LWW)
      expect(mergedState.experiencePoints.value).toBeGreaterThanOrEqual(50);
      
      // Reglas de device 2 deberían estar presentes
      expect(mergedState.localRules['device-2']).toBeDefined();
    });

    it('debería fusionar vector clocks correctamente', () => {
      engine1.addExperiencePoints(100);
      engine2.addExperiencePoints(50);

      const state2 = engine2.getState();
      engine1.merge(state2);

      const mergedVC = engine1.getVectorClock();
      expect(mergedVC['device-1']).toBeGreaterThan(0);
      expect(mergedVC['device-2']).toBeGreaterThan(0);
    });

    it('debería fusionar logros (OR-Set: unión)', () => {
      engine1.addAchievement('achievement-1');
      engine2.addAchievement('achievement-2');

      const state2 = engine2.getState();
      engine1.merge(state2);

      const mergedState = engine1.getState();
      expect(mergedState.achievements.get('achievement-1')?.value).toBe(true);
      expect(mergedState.achievements.get('achievement-2')?.value).toBe(true);
    });

    it('debería resolver conflictos con LWW (timestamp más alto)', () => {
      // Simular actualización concurrente
      engine1.addExperiencePoints(100);
      
      // Esperar un poco para asegurar timestamp diferente
      const start = Date.now();
      while (Date.now() - start < 10) {} // Esperar 10ms
      
      engine2.addExperiencePoints(200);

      const state2 = engine2.getState();
      engine1.merge(state2);

      const mergedState = engine1.getState();
      // Debería ganar el timestamp más alto (device 2)
      expect(mergedState.experiencePoints.value).toBe(200);
    });
  });

  describe('Serialización', () => {
    it('debería serializar y deserializar estado correctamente', () => {
      engine1.addExperiencePoints(150);
      engine1.completeHabit('reading');
      engine1.addAchievement('first-book');

      const serialized = serializeCRDTState(engine1.getState());
      expect(typeof serialized).toBe('string');

      const deserialized = deserializeCRDTState(serialized);
      expect(deserialized.experiencePoints.value).toBe(160); // 150 + 10 por completar hábito
      expect(deserialized.habitProgress['device-1:reading']).toBeDefined();
    });

    it('debería restaurar estado desde serialización', () => {
      engine1.addExperiencePoints(200);
      engine1.updateCurfewState({ isActive: true });

      const serialized = serializeCRDTState(engine1.getState());
      
      const engine3 = new CRDTEngine('device-3');
      engine3.restoreState(deserializeCRDTState(serialized));

      expect(engine3.getState().experiencePoints.value).toBe(200);
      expect(engine3.getState().curfewState.value.isActive).toBe(true);
    });
  });

  describe('Suscripciones', () => {
    it('debería notificar a suscriptores cuando cambia el estado', () => {
      let notified = false;
      engine1.subscribe(() => {
        notified = true;
      });

      engine1.addExperiencePoints(100);
      expect(notified).toBe(true);
    });

    it('debería permitir cancelar suscripción', () => {
      let callCount = 0;
      const unsubscribe = engine1.subscribe(() => {
        callCount++;
      });

      engine1.addExperiencePoints(100);
      unsubscribe();
      engine1.addExperiencePoints(50);

      expect(callCount).toBe(1);
    });
  });

  describe('Escenarios de Sincronización Offline', () => {
    it('debería manejar ediciones concurrentes sin conexión', () => {
      // Simular dispositivo 1 offline
      engine1.addExperiencePoints(100);
      engine1.completeHabit('exercise');
      engine1.updateLocalRules({ blockGames: true });

      // Simular dispositivo 2 offline
      engine2.addExperiencePoints(50);
      engine2.completeHabit('reading');
      engine2.updateLocalRules({ blockSocialMedia: true });

      // Reconectar y fusionar
      const state2 = engine2.getState();
      engine1.merge(state2);

      const merged = engine1.getState();
      
      // Ambos dispositivos deberían tener sus cambios
      expect(merged.localRules['device-1']).toBeDefined();
      expect(merged.localRules['device-2']).toBeDefined();
      expect(merged.habitProgress['device-1:exercise']).toBeDefined();
      expect(merged.habitProgress['device-2:reading']).toBeDefined();
    });

    it('debería mantener consistencia después de múltiples fusiones', () => {
      // Múltiples rondas de cambios offline
      for (let i = 0; i < 3; i++) {
        engine1.addExperiencePoints(10);
        engine2.addExperiencePoints(20);
        
        const state2 = engine2.getState();
        engine1.merge(state2);
        
        const state1 = engine1.getState();
        engine2.merge(state1);
      }

      // Ambos deberían tener el mismo vector clock
      expect(engine1.getVectorClock()).toEqual(engine2.getVectorClock());
    });
  });
});
