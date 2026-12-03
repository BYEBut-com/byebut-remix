/**
 * InnovationFeedbackLoop - Sistema de feedback loop entre motores
 *
 * Características:
 * - Feedback automático después de ejecutar un motor
 * - Puntuación de utilidad (1-5 estrellas)
 * - Comentarios opcionales
 * - Métricas de impacto real vs predicho
 * - Aprendizaje continuo del predictor
 * - Visualización de historial de feedback
 */

'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  Star,
  MessageSquare,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertCircle,
  BarChart3,
} from 'lucide-react';
import { useInnovationPredictor } from '@/hooks/useInnovationPredictor';
import type { InnovationEngine } from './InnovationHubPanel';

export interface FeedbackData {
  engine: InnovationEngine;
  was_helpful: boolean;
  rating?: number;
  comment?: string;
  actual_impact?: number;
  context?: any;
}

interface InnovationFeedbackLoopProps {
  engine: InnovationEngine;
  results?: any;
  onClose?: () => void;
}

export function InnovationFeedbackLoop({ engine, results, onClose }: InnovationFeedbackLoopProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [wasHelpful, setWasHelpful] = useState<boolean | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [actualImpact, setActualImpact] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const { sendFeedback, metrics } = useInnovationPredictor();

  // Auto-open feedback prompt after successful execution
  useEffect(() => {
    if (results && results.status === 'success') {
      setIsOpen(true);
    }
  }, [results]);

  const handleSubmit = useCallback(async () => {
    if (wasHelpful === null) return;

    setIsSubmitting(true);

    try {
      await sendFeedback({
        engine,
        was_helpful: wasHelpful,
        actual_impact: actualImpact || undefined,
        context: results,
      });

      setSubmitted(true);
      setTimeout(() => {
        setIsOpen(false);
        onClose?.();
      }, 2000);
    } catch (error) {
      console.error('[FeedbackLoop] Error submitting feedback:', error);
    } finally {
      setIsSubmitting(false);
    }
  }, [engine, wasHelpful, actualImpact, results, rating, comment, sendFeedback, onClose]);

  if (!isOpen) return null;

  if (submitted) {
    return (
      <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <CheckCircle className="h-5 w-5 text-green-500" />
          <p className="text-sm font-medium">Feedback enviado. ¡Gracias!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-muted/50 border rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Feedback: ¿Fue útil esta ejecución?</h3>
        </div>
        <button
          onClick={() => {
            setIsOpen(false);
            onClose?.();
          }}
          className="text-muted-foreground hover:text-foreground"
        >
          ×
        </button>
      </div>

      {/* Helpful/Not Helpful */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => setWasHelpful(true)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors ${
            wasHelpful === true
              ? 'bg-green-500/20 border-green-500 text-green-500'
              : 'hover:bg-accent'
          }`}
        >
          <ThumbsUp className="h-4 w-4" />
          Útil
        </button>
        <button
          onClick={() => setWasHelpful(false)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors ${
            wasHelpful === false ? 'bg-red-500/20 border-red-500 text-red-500' : 'hover:bg-accent'
          }`}
        >
          <ThumbsDown className="h-4 w-4" />
          No útil
        </button>
      </div>

      {/* Rating (if helpful) */}
      {wasHelpful === true && (
        <div>
          <span className="text-sm font-medium mb-2 block">Calificación (1-5 estrellas)</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => setRating(star)}
                className={`p-1 transition-colors ${
                  star <= rating ? 'text-yellow-500' : 'text-muted-foreground'
                }`}
              >
                <Star className={`h-5 w-5 ${star <= rating ? 'fill-current' : ''}`} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Actual Impact */}
      {wasHelpful === true && (
        <div>
          <label
            className="text-sm font-medium mb-2 block"
            htmlFor="fld-impacto-real-observado-0-100"
          >
            Impacto real observado (0-100)
          </label>
          <input
            id="fld-impacto-real-observado-0-100"
            type="number"
            min="0"
            max="100"
            value={actualImpact || ''}
            onChange={(e) => setActualImpact(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg border bg-background"
            placeholder="50"
          />
        </div>
      )}

      {/* Comment */}
      {wasHelpful === false && (
        <div>
          <label
            className="text-sm font-medium mb-2 block"
            htmlFor="fld-que-podria-mejorar-opcional"
          >
            ¿Qué podría mejorar? (opcional)
          </label>
          <textarea
            id="fld-que-podria-mejorar-opcional"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border bg-background resize-none"
            rows={3}
            placeholder="Describe qué no funcionó o qué se podría mejorar..."
          />
        </div>
      )}

      {/* Submit */}
      <button
        onClick={handleSubmit}
        disabled={wasHelpful === null || isSubmitting}
        className="w-full px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
      >
        {isSubmitting ? 'Enviando...' : 'Enviar Feedback'}
      </button>
    </div>
  );
}

/**
 * InnovationMetricsDashboard - Dashboard de métricas de aprendizaje
 */
export function InnovationMetricsDashboard() {
  const { metrics, fetchMetrics } = useInnovationPredictor();

  useEffect(() => {
    fetchMetrics('innovation_hub');
  }, [fetchMetrics]);

  const domainMetrics = metrics['innovation_hub'];

  if (!domainMetrics) {
    return (
      <div className="text-center p-8 text-muted-foreground">
        <BarChart3 className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p>No hay métricas disponibles aún</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-4">
        <BarChart3 className="h-5 w-5 text-primary" />
        <h3 className="font-semibold">Métricas de Aprendizaje</h3>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {/* Accuracy */}
        <div className="bg-muted/50 border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="h-4 w-4 text-green-500" />
            <span className="text-sm font-medium">Precisión Promedio</span>
          </div>
          <p className="text-2xl font-bold">{(domainMetrics.avg_accuracy * 100).toFixed(1)}%</p>
          <p className="text-xs text-muted-foreground mt-1">
            Basado en {domainMetrics.samples} muestras
          </p>
        </div>

        {/* Error Rate */}
        <div className="bg-muted/50 border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="h-4 w-4 text-red-500" />
            <span className="text-sm font-medium">Tasa de Error</span>
          </div>
          <p className="text-2xl font-bold">{(domainMetrics.avg_error * 100).toFixed(1)}%</p>
          <p className="text-xs text-muted-foreground mt-1">
            Última actualización: {new Date(domainMetrics.last_updated).toLocaleString()}
          </p>
        </div>

        {/* Sample Count */}
        <div className="bg-muted/50 border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="h-4 w-4 text-blue-500" />
            <span className="text-sm font-medium">Total de Muestras</span>
          </div>
          <p className="text-2xl font-bold">{domainMetrics.samples}</p>
          <p className="text-xs text-muted-foreground mt-1">Feedback loops completados</p>
        </div>
      </div>
    </div>
  );
}
