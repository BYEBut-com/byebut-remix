'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import axios from 'axios';

/**
 * Landing metrics from Rust sidecar (real-time data contract)
 */
export interface LandingMetrics {
  co2_kg: number; // CO₂ evitado en kg
  families: number; // Familias activas
  hours_off: number; // Horas desconectadas acumuladas
  brotes: number; // Brotes generados por menores
  timestamp: string; // ISO timestamp del dato
}

/**
 * Gamification preview data
 */
export interface GamificationPreview {
  current_xp: number;
  current_level: number;
  streak_days: number;
  habits_completed_today: number;
  potential_co2_savings: number; // kg CO₂ mensual estimado para visitante
}

/**
 * Hook para conectar landing al endpoint público de métricas vía HTTP polling
 *
 * Obtiene métricas comunitarias y solicita gamificación solo cuando se pide.
 *
 * Si HTTP falla, conserva el estado vacío para no presentar métricas ficticias.
 */
export function useLandingMetrics() {
  const [metrics, setMetrics] = useState<LandingMetrics | null>(null);
  const [gamification, setGamification] = useState<GamificationPreview | null>(null);
  const [isRealTime, setIsRealTime] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const configuredBackendUrl = process.env.NEXT_PUBLIC_API_URL;
  const backendUrl =
    configuredBackendUrl ||
    (process.env.NODE_ENV === 'development' ? 'http://localhost:3002' : null);
  const API_URL = backendUrl ? `${backendUrl.replace(/\/$/, '')}/api/v1/landing` : null;

  // Deja de pollear si el backend falla 3 veces seguidas — las métricas son
  // opcionales y no tiene sentido spamear un endpoint caído.
  const consecutiveFailuresRef = useRef(0);

  /**
   * Fetch metrics from Rust sidecar
   */
  const fetchMetrics = useCallback(async () => {
    if (!API_URL || consecutiveFailuresRef.current >= 3) {
      if (!API_URL) {
        setMetrics(null);
        setIsRealTime(false);
        setConnectionError('Conexión no configurada');
      }
      return;
    }

    try {
      const response = await axios.get(`${API_URL}/metrics`, {
        timeout: 3000,
      });
      consecutiveFailuresRef.current = 0;
      setMetrics(response.data);
      setIsRealTime(true);
      setConnectionError(null);
    } catch (error) {
      consecutiveFailuresRef.current += 1;
      console.warn('[useLandingMetrics] Verified metrics unavailable; none displayed');
      setMetrics(null);
      setIsRealTime(false);
      setConnectionError('No hay una fuente de métricas verificadas disponible.');
    }
  }, [API_URL]);

  /**
   * Fetch gamification preview from Rust sidecar
   */
  const fetchGamification = useCallback(async () => {
    if (!API_URL) {
      setGamification(null);
      return;
    }

    try {
      const response = await axios.post(
        `${API_URL}/gamification`,
        {
          family_size: 4,
          region: 'latam',
        },
        {
          timeout: 3000,
        }
      );
      setGamification(response.data);
    } catch (error) {
      console.warn('[useLandingMetrics] Sidecar unavailable; gamification unavailable');
      setGamification(null);
    }
  }, [API_URL]);

  /**
   * Solicitar vista previa de gamificación
   */
  const requestGamificationPreview = useCallback(() => {
    fetchGamification();
  }, [fetchGamification]);

  // Fetch initial data and set up polling
  useEffect(() => {
    fetchMetrics();

    // Keep retries infrequent while the verified metrics endpoint is unavailable.
    const interval = setInterval(() => {
      fetchMetrics();
    }, 60000);

    return () => clearInterval(interval);
  }, [fetchMetrics]);

  return {
    metrics,
    gamification,
    isRealTime,
    connectionStatus: isRealTime ? 'connected' : 'disconnected',
    connectionError,
    requestGamificationPreview,
  };
}
