import { useState, useEffect, useCallback } from 'react';

/**
 * Hook para persistencia en localStorage con sincronización entre pestañas
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  options?: {
    serialize?: (value: T) => string;
    deserialize?: (value: string) => T;
  }
): [T, (value: T | ((val: T) => T)) => void, { remove: () => void }] {
  const serialize = options?.serialize || ((value: T) => JSON.stringify(value));
  const deserialize = options?.deserialize || ((value: string) => JSON.parse(value) as T);

  // State para el valor actual
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') {
      return initialValue;
    }
    try {
      const item = window.localStorage.getItem(key);
      return item ? deserialize(item) : initialValue;
    } catch (error) {
      console.warn(`Error reading from localStorage [${key}]:`, error);
      return initialValue;
    }
  });

  // Función para actualizar el valor
  const setValue = useCallback(
    (value: T | ((val: T) => T)) => {
      try {
        const valueToStore = value instanceof Function ? value(storedValue) : value;
        setStoredValue(valueToStore);
        
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(key, serialize(valueToStore));
          // Disparar evento personalizado para sincronización entre pestañas
          window.dispatchEvent(
            new CustomEvent('local-storage-change', {
              detail: { key, value: valueToStore },
            })
          );
        }
      } catch (error) {
        console.error(`Error writing to localStorage [${key}]:`, error);
      }
    },
    [key, serialize, storedValue]
  );

  // Escuchar cambios de otras pestañas
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === key && e.newValue) {
        try {
          setStoredValue(deserialize(e.newValue));
        } catch (error) {
          console.warn(`Error syncing from storage event [${key}]:`, error);
        }
      }
    };

    // Escuchar eventos del storage del navegador (otras pestañas)
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [key, deserialize]);

  // Función para remover la clave
  const remove = useCallback(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(key);
      }
      setStoredValue(initialValue);
    } catch (error) {
      console.error(`Error removing from localStorage [${key}]:`, error);
    }
  }, [key, initialValue]);

  return [storedValue, setValue, { remove }];
}
