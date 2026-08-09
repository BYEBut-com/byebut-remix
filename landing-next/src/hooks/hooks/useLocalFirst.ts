/**
 * useLocalFirst - Hook para integrar LocalFirst architecture en componentes
 * 
 * Proporciona:
 * - Datos locales (IndexedDB)
 * - Estado de sincronización
 * - Operaciones offline-first
 */

import { useState, useEffect } from 'react';
import { localDB, LocalDeviceRule, LocalHabit, StorageMode } from '../../lib/lib/localDatabase';
import { syncEngine, SyncStatus } from '../../lib/lib/syncEngine';

interface UseLocalFirstResult {
  // Datos locales
  rules: LocalDeviceRule[];
  habits: LocalHabit[];
  storageMode: StorageMode;
  
  // Estado de sincronización
  syncStatus: SyncStatus;
  
  // Loading/Error states
  loading: boolean;
  error: string | null;
  
  // Acciones
  setStorageMode: (mode: StorageMode) => Promise<void>;
  addRule: (rule: Omit<LocalDeviceRule, 'id' | 'updatedAt'>) => Promise<void>;
  updateRule: (rule: LocalDeviceRule) => Promise<void>;
  deleteRule: (id: string) => Promise<void>;
  addHabit: (habit: Omit<LocalHabit, 'id' | 'updatedAt'>) => Promise<void>;
  updateHabit: (habit: LocalHabit) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  forceSync: () => Promise<void>;
}

export function useLocalFirst(): UseLocalFirstResult {
  const [rules, setRules] = useState<LocalDeviceRule[]>([]);
  const [habits, setHabits] = useState<LocalHabit[]>([]);
  const [storageMode, setStorageModeState] = useState<StorageMode>('cloud');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    isOnline: true,
    pendingQueueLength: 0,
    lastSyncedAt: null,
    isSyncing: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Cargar datos iniciales
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [loadedRules, loadedHabits, mode] = await Promise.all([
          localDB.getAll<LocalDeviceRule>('rules'),
          localDB.getAll<LocalHabit>('habits'),
          Promise.resolve(localDB.getStorageMode()),
        ]);
        
        setRules(loadedRules);
        setHabits(loadedHabits);
        setStorageModeState(mode);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load local data');
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  // Suscribirse a cambios de sincronización
  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((status) => {
      setSyncStatus(status);
    });

    return unsubscribe;
  }, []);

  // Acciones
  const setStorageMode = async (mode: StorageMode) => {
    try {
      localDB.setStorageMode(mode);
      setStorageModeState(mode);
      
      // Si cambiamos a cloud mode, forzar sync
      if (mode !== 'local') {
        await syncEngine.forceSync();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set storage mode');
    }
  };

  const addRule = async (rule: Omit<LocalDeviceRule, 'id' | 'updatedAt'>) => {
    try {
      const newRule: LocalDeviceRule = {
        ...rule,
        id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        updatedAt: new Date().toISOString(),
        deviceId: rule.deviceId || 'default',
        curfewStart: rule.curfewStart || '22:00',
        curfewEnd: rule.curfewEnd || '07:00',
        isPaused: rule.isPaused !== undefined ? rule.isPaused : false,
        blockedCategories: rule.blockedCategories || [],
        allowedApps: rule.allowedApps || [],
      } as LocalDeviceRule;
      
      await localDB.put('rules', newRule);
      setRules(prev => [...prev, newRule]);
      
      // Agregar a sync queue si no estamos en modo local
      if (storageMode !== 'local') {
        await localDB.addToSyncQueue({
          endpoint: '/api/rules',
          method: 'POST',
          payload: newRule,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add rule');
    }
  };

  const updateRule = async (rule: LocalDeviceRule) => {
    try {
      const updatedRule: LocalDeviceRule = {
        ...rule,
        updatedAt: new Date().toISOString(),
      };
      
      await localDB.put('rules', updatedRule);
      setRules(prev => prev.map(r => r.id === rule.id ? updatedRule : r));
      
      if (storageMode !== 'local') {
        await localDB.addToSyncQueue({
          endpoint: `/api/rules/${rule.id}`,
          method: 'PUT',
          payload: updatedRule,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update rule');
    }
  };

  const deleteRule = async (id: string) => {
    try {
      await localDB.delete('rules', id);
      setRules(prev => prev.filter(r => r.id !== id));
      
      if (storageMode !== 'local') {
        await localDB.addToSyncQueue({
          endpoint: `/api/rules/${id}`,
          method: 'DELETE',
          payload: { id },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete rule');
    }
  };

  const addHabit = async (habit: Omit<LocalHabit, 'id' | 'updatedAt'>) => {
    try {
      const newHabit: LocalHabit = {
        ...habit,
        id: `habit_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        updatedAt: new Date().toISOString(),
        title: habit.title || 'New Habit',
        targetMinutes: habit.targetMinutes || 30,
        streak: habit.streak || 0,
        completedToday: habit.completedToday !== undefined ? habit.completedToday : false,
      } as LocalHabit;
      
      await localDB.put('habits', newHabit);
      setHabits(prev => [...prev, newHabit]);
      
      if (storageMode !== 'local') {
        await localDB.addToSyncQueue({
          endpoint: '/api/habits',
          method: 'POST',
          payload: newHabit,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add habit');
    }
  };

  const updateHabit = async (habit: LocalHabit) => {
    try {
      const updatedHabit: LocalHabit = {
        ...habit,
        updatedAt: new Date().toISOString(),
      };
      
      await localDB.put('habits', updatedHabit);
      setHabits(prev => prev.map(h => h.id === habit.id ? updatedHabit : h));
      
      if (storageMode !== 'local') {
        await localDB.addToSyncQueue({
          endpoint: `/api/habits/${habit.id}`,
          method: 'PUT',
          payload: updatedHabit,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update habit');
    }
  };

  const deleteHabit = async (id: string) => {
    try {
      await localDB.delete('habits', id);
      setHabits(prev => prev.filter(h => h.id !== id));
      
      if (storageMode !== 'local') {
        await localDB.addToSyncQueue({
          endpoint: `/api/habits/${id}`,
          method: 'DELETE',
          payload: { id },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete habit');
    }
  };

  const forceSync = async () => {
    try {
      await syncEngine.forceSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to force sync');
    }
  };

  return {
    rules,
    habits,
    storageMode,
    syncStatus,
    loading,
    error,
    setStorageMode,
    addRule,
    updateRule,
    deleteRule,
    addHabit,
    updateHabit,
    deleteHabit,
    forceSync,
  };
}