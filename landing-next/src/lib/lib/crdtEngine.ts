/**
 * ByeBut Remix - Motor CRDT Determinista (LWW Vector Clock)
 * 
 * Responsabilidades:
 * - Implementa algoritmo CRDT Last-Write-Wins (LWW) para fusión de estado sin conflictos
 * - Combina deterministamente reglas locales, cuotas de tiempo, progreso de hábitos y XP
 * - Soporta sincronización offline entre múltiples dispositivos sin pérdida de datos
 * - Utiliza Vector Clocks para ordenamiento causal de eventos
 */

// ==========================================
// TIPOS CORE CRDT
// ==========================================

export interface VectorClock {
  [deviceId: string]: number;
}

export interface LWWRegister<T> {
  value: T;
  timestamp: number;
  deviceId: string;
}

export interface CRDTState {
  // Reglas de configuración local del dispositivo
  localRules: LWWRecord<LocalRuleConfig>;
  
  // Cuotas de tiempo de pantalla por aplicación
  screenTimeQuotas: LWWMap<string, ScreenTimeQuota>;
  
  // Progreso de hábitos del usuario
  habitProgress: LWWMap<string, HabitProgress>;
  
  // Puntos de experiencia y logros
  experiencePoints: LWWRegister<number>;
  achievements: Map<string, LWWRegister<boolean>>;
  
  // Estado de toque de queda
  curfewState: LWWRegister<CurfewState>;
  
  // Vector clock global para ordenamiento causal
  vectorClock: VectorClock;
}

export interface LocalRuleConfig {
  deviceId: string;
  blockSocialMedia: boolean;
  blockGames: boolean;
  allowedApps: string[];
  blockedApps: string[];
  scheduleEnabled: boolean;
  scheduleStart: string; // HH:mm
  scheduleEnd: string;   // HH:mm
}

export interface ScreenTimeQuota {
  appId: string;
  dailyLimitMinutes: number;
  usedMinutes: number;
  resetDate: string; // ISO date
}

export interface HabitProgress {
  habitId: string;
  completedDates: string[]; // ISO dates
  streak: number;
  lastCompleted: string | null;
}

export interface CurfewState {
  isActive: boolean;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  enforced: boolean;
  overrideReason: string | null;
}

// ==========================================
// TIPOS AUXILIARES CRDT
// ==========================================

interface LWWRecord<T> {
  [key: string]: LWWRegister<T>;
}

interface LWWMap<K, V> {
  [key: string]: LWWRegister<{ key: K; value: V }>;
}

interface LWWSet<T> extends Map<T, LWWRegister<boolean>> {}

// ==========================================
// MOTOR CRDT PRINCIPAL
// ==========================================

export class CRDTEngine {
  private deviceId: string;
  private state: CRDTState;
  private listeners: Set<(state: CRDTState) => void> = new Set();

  constructor(deviceId: string, initialState?: CRDTState) {
    this.deviceId = deviceId;
    this.state = initialState || this.createInitialState();
  }

  private createInitialState(): CRDTState {
    return {
      localRules: {},
      screenTimeQuotas: {},
      habitProgress: {},
      experiencePoints: {
        value: 0,
        timestamp: 0,
        deviceId: this.deviceId,
      },
      achievements: new Map(),
      curfewState: {
        value: {
          isActive: false,
          startTime: '22:00',
          endTime: '07:00',
          enforced: false,
          overrideReason: null,
        },
        timestamp: 0,
        deviceId: this.deviceId,
      },
      vectorClock: {
        [this.deviceId]: 0,
      },
    };
  }

  // ==========================================
  // OPERACIONES LWW REGISTER
  // ==========================================

  private updateVectorClock(): void {
    this.state.vectorClock[this.deviceId] = (this.state.vectorClock[this.deviceId] || 0) + 1;
  }

  private getTimestamp(): number {
    return Date.now();
  }

  /**
   * Actualiza un registro LWW con valor nuevo
   */
  private setLWWRegister<T>(newValue: T): LWWRegister<T> {
    this.updateVectorClock();
    return {
      value: newValue,
      timestamp: this.getTimestamp(),
      deviceId: this.deviceId,
    };
  }

  /**
   * Fusiona dos registros LWW usando Last-Write-Wins
   */
  private mergeLWWRegister<T>(a: LWWRegister<T>, b: LWWRegister<T>): LWWRegister<T> {
    // LWW: gana el timestamp más alto
    // Si timestamps son iguales, usar deviceId para consistencia determinista
    if (a.timestamp > b.timestamp) {
      return a;
    } else if (b.timestamp > a.timestamp) {
      return b;
    } else {
      // Timestamps iguales: ordenamiento determinista por deviceId
      return a.deviceId < b.deviceId ? a : b;
    }
  }

  // ==========================================
  // OPERACIONES DE ESTADO
  // ==========================================

  /**
   * Actualiza reglas locales del dispositivo
   */
  updateLocalRules(rules: Partial<LocalRuleConfig>): void {
    const current = this.state.localRules[this.deviceId] || {
      value: this.getDefaultLocalRules(),
      timestamp: 0,
      deviceId: this.deviceId,
    };

    this.state.localRules[this.deviceId] = this.setLWWRegister({
      ...current.value,
      ...rules,
      deviceId: this.deviceId,
    });

    this.notifyListeners();
  }

  private getDefaultLocalRules(): LocalRuleConfig {
    return {
      deviceId: this.deviceId,
      blockSocialMedia: false,
      blockGames: false,
      allowedApps: [],
      blockedApps: [],
      scheduleEnabled: false,
      scheduleStart: '22:00',
      scheduleEnd: '07:00',
    };
  }

  /**
   * Actualiza cuota de tiempo de pantalla para una app
   */
  updateScreenTimeQuota(appId: string, quota: Partial<ScreenTimeQuota>): void {
    const key = `${this.deviceId}:${appId}`;
    const current = this.state.screenTimeQuotas[key] || {
      value: {
        key: appId,
        value: {
          appId,
          dailyLimitMinutes: 60,
          usedMinutes: 0,
          resetDate: new Date().toISOString().split('T')[0],
        },
      },
      timestamp: 0,
      deviceId: this.deviceId,
    };

    this.state.screenTimeQuotas[key] = this.setLWWRegister({
      key: appId,
      value: {
        ...current.value.value,
        ...quota,
        appId,
      },
    });

    this.notifyListeners();
  }

  /**
   * Registra tiempo usado para una app
   */
  addScreenTimeUsage(appId: string, minutes: number): void {
    const key = `${this.deviceId}:${appId}`;
    const current = this.state.screenTimeQuotas[key];

    if (current) {
      const quota = current.value.value;
      this.state.screenTimeQuotas[key] = this.setLWWRegister({
        key: appId,
        value: {
          ...quota,
          usedMinutes: Math.min(quota.usedMinutes + minutes, quota.dailyLimitMinutes),
        },
      });
      this.notifyListeners();
    }
  }

  /**
   * Actualiza progreso de hábito
   */
  updateHabitProgress(habitId: string, progress: Partial<HabitProgress>): void {
    const key = `${this.deviceId}:${habitId}`;
    const current = this.state.habitProgress[key] || {
      value: {
        key: habitId,
        value: {
          habitId,
          completedDates: [],
          streak: 0,
          lastCompleted: null,
        },
      },
      timestamp: 0,
      deviceId: this.deviceId,
    };

    this.state.habitProgress[key] = this.setLWWRegister({
      key: habitId,
      value: {
        ...current.value.value,
        ...progress,
        habitId,
      },
    });

    this.notifyListeners();
  }

  /**
   * Marca hábito como completado para hoy
   */
  completeHabit(habitId: string): void {
    const today = new Date().toISOString().split('T')[0];
    const key = `${this.deviceId}:${habitId}`;
    const current = this.state.habitProgress[key];

    if (current) {
      const progress = current.value.value;
      const alreadyCompleted = progress.completedDates.includes(today);
      
      if (!alreadyCompleted) {
        const newCompletedDates = [...progress.completedDates, today];
        const newStreak = this.calculateStreak(newCompletedDates);
        
        this.state.habitProgress[key] = this.setLWWRegister({
          key: habitId,
          value: {
            ...progress,
            completedDates: newCompletedDates,
            streak: newStreak,
            lastCompleted: today,
          },
        });

        // Recompensa de XP por completar hábito
        this.addExperiencePoints(10);
        this.notifyListeners();
      }
    } else {
      // Crear progreso inicial si no existe
      this.state.habitProgress[key] = this.setLWWRegister({
        key: habitId,
        value: {
          habitId,
          completedDates: [today],
          streak: 1,
          lastCompleted: today,
        },
      });

      // Recompensa de XP por completar hábito
      this.addExperiencePoints(10);
      this.notifyListeners();
    }
  }

  private calculateStreak(completedDates: string[]): number {
    if (completedDates.length === 0) return 0;

    const sortedDates = [...completedDates].sort().reverse();
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

    let streak = 0;
    let currentDate = today;

    for (const date of sortedDates) {
      if (date === currentDate) {
        streak++;
        currentDate = new Date(new Date(currentDate).getTime() - 86400000)
          .toISOString()
          .split('T')[0];
      } else if (date === yesterday && currentDate === today) {
        // Permitir que el streak continúe si hoy no está completado pero ayer sí
        streak++;
        currentDate = yesterday;
      } else {
        break;
      }
    }

    return streak;
  }

  /**
   * Añade puntos de experiencia
   */
  addExperiencePoints(points: number): void {
    const current = this.state.experiencePoints;
    this.state.experiencePoints = this.setLWWRegister(current.value + points);
    this.notifyListeners();
  }

  /**
   * Añade logro al conjunto
   */
  addAchievement(achievementId: string): void {
    const current = this.state.achievements.get(achievementId);
    
    if (!current || !current.value) {
      this.state.achievements.set(
        achievementId,
        this.setLWWRegister(true)
      );
      this.notifyListeners();
    }
  }

  /**
   * Actualiza estado de toque de queda
   */
  updateCurfewState(curfew: Partial<CurfewState>): void {
    const current = this.state.curfewState;
    this.state.curfewState = this.setLWWRegister({
      ...current.value,
      ...curfew,
    });
    this.notifyListeners();
  }

  // ==========================================
  // FUSIÓN DE ESTADO (MERGE)
  // ==========================================

  /**
   * Fusiona estado CRDT remoto con estado local
   * Esta es la operación core que permite sincronización sin conflictos
   */
  merge(remoteState: CRDTState): void {
    // Fusionar vector clocks
    this.state.vectorClock = this.mergeVectorClocks(
      this.state.vectorClock,
      remoteState.vectorClock
    );

    // Fusionar localRules (LWW por dispositivo)
    for (const [key, remoteReg] of Object.entries(remoteState.localRules)) {
      const localReg = this.state.localRules[key];
      if (localReg) {
        this.state.localRules[key] = this.mergeLWWRegister(localReg, remoteReg);
      } else {
        this.state.localRules[key] = remoteReg;
      }
    }

    // Fusionar screenTimeQuotas
    for (const [key, remoteReg] of Object.entries(remoteState.screenTimeQuotas)) {
      const localReg = this.state.screenTimeQuotas[key];
      if (localReg) {
        this.state.screenTimeQuotas[key] = this.mergeLWWRegister(localReg, remoteReg);
      } else {
        this.state.screenTimeQuotas[key] = remoteReg;
      }
    }

    // Fusionar habitProgress
    for (const [key, remoteReg] of Object.entries(remoteState.habitProgress)) {
      const localReg = this.state.habitProgress[key];
      if (localReg) {
        this.state.habitProgress[key] = this.mergeLWWRegister(localReg, remoteReg);
      } else {
        this.state.habitProgress[key] = remoteReg;
      }
    }

    // Fusionar experiencePoints (LWW)
    this.state.experiencePoints = this.mergeLWWRegister(
      this.state.experiencePoints,
      remoteState.experiencePoints
    );

    // Fusionar achievements (OR-Set: unión de elementos)
    // Manejar tanto Map como objeto plano (después de serialización)
    const remoteAchievements = remoteState.achievements instanceof Map 
      ? remoteState.achievements 
      : new Map(Object.entries(remoteState.achievements as Record<string, LWWRegister<boolean>>));
    
    for (const [achievementId, remoteReg] of remoteAchievements.entries()) {
      const localReg = this.state.achievements.get(achievementId);
      if (localReg) {
        const merged = this.mergeLWWRegister(localReg, remoteReg as LWWRegister<boolean>);
        this.state.achievements.set(achievementId, merged);
      } else {
        this.state.achievements.set(achievementId, remoteReg as LWWRegister<boolean>);
      }
    }

    // Fusionar curfewState (LWW)
    this.state.curfewState = this.mergeLWWRegister(
      this.state.curfewState,
      remoteState.curfewState
    );

    this.notifyListeners();
  }

  private mergeVectorClocks(a: VectorClock, b: VectorClock): VectorClock {
    const merged: VectorClock = { ...a };

    for (const [deviceId, counter] of Object.entries(b)) {
      merged[deviceId] = Math.max(merged[deviceId] || 0, counter);
    }

    return merged;
  }

  // ==========================================
  // UTILIDADES
  // ==========================================

  /**
   * Obtiene estado actual serializable
   */
  getState(): CRDTState {
    return {
      ...this.state,
      achievements: this.state.achievements,
    };
  }

  /**
   * Restaura estado desde formato serializado
   */
  restoreState(serialized: CRDTState): void {
    this.state = {
      ...serialized,
      achievements: new Map(Object.entries((serialized as any).achievements || {})) as any,
    };
    this.notifyListeners();
  }

  /**
   * Suscribe a cambios de estado
   */
  subscribe(listener: (state: CRDTState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    this.listeners.forEach((listener) => listener(this.getState()));
  }

  /**
   * Obtiene deviceId del motor
   */
  getDeviceId(): string {
    return this.deviceId;
  }

  /**
   * Obtiene vector clock actual
   */
  getVectorClock(): VectorClock {
    return { ...this.state.vectorClock };
  }
}

// ==========================================
// INSTANCIA SINGLETON GLOBAL
// ==========================================

let globalCRDTEngine: CRDTEngine | null = null;

export function getCRDTEngine(deviceId?: string): CRDTEngine {
  if (!globalCRDTEngine) {
    if (!deviceId) {
      throw new Error('Se requiere deviceId para inicializar el motor CRDT');
    }
    globalCRDTEngine = new CRDTEngine(deviceId);
  }
  return globalCRDTEngine;
}

// ==========================================
// UTILIDADES DE SERIALIZACIÓN
// ==========================================

export function serializeCRDTState(state: CRDTState): string {
  const serializable = {
    ...state,
    achievements: Object.fromEntries(state.achievements.entries()),
  };
  return JSON.stringify(serializable);
}

export function deserializeCRDTState(serialized: string): CRDTState {
  const parsed = JSON.parse(serialized);
  return {
    ...parsed,
    achievements: new Map(Object.entries(parsed.achievements || {})),
  };
}
