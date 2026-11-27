/**
 * Pattern Detection System Hook
 *
 * Detects patterns in code, user behavior, and system metrics
 * to provide proactive suggestions and insights.
 *
 * Persistencia: análisis en memoria del componente + cada corrida se
 * sincroniza best-effort a la battery canónica vía learningBatterySync.ts
 * (POST /api/v1/system/battery/record → :8087). Se envía solo el
 * resumen (conteos + ids/severidades de patrones), NO el código —
 * el battery entry no debe arrastrar código del usuario.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';
import { syncLearningEventToBattery } from './learningBatterySync';

export interface DetectedPattern {
  id: string;
  type: 'code' | 'behavior' | 'performance' | 'security';
  severity: 'info' | 'warning' | 'error' | 'critical';
  description: string;
  location?: {
    file: string;
    line: number;
    column: number;
  };
  frequency: number;
  confidence: number;
  suggestedAction?: string;
  relatedPatterns?: string[];
}

export interface PatternAnalysis {
  patterns: DetectedPattern[];
  summary: {
    total: number;
    byType: Record<string, number>;
    bySeverity: Record<string, number>;
  };
  trends: {
    improving: string[];
    worsening: string[];
    stable: string[];
  };
}

interface UsePatternDetectionOptions {
  enabled?: boolean;
  analysisIntervalMs?: number;
  autoFix?: boolean;
  onPatternDetected?: (pattern: DetectedPattern) => void;
}

const EMPTY_ANALYSIS: PatternAnalysis = {
  patterns: [],
  summary: { total: 0, byType: {}, bySeverity: {} },
  trends: { improving: [], worsening: [], stable: [] },
};

export function usePatternDetection(
  context: {
    currentFile?: string;
    recentCode?: string[];
    recentActions?: string[];
    performanceMetrics?: {
      renderTime: number;
      memoryUsage: number;
    };
  } = {},
  options: UsePatternDetectionOptions = {}
) {
  const {
    enabled = true,
    analysisIntervalMs = 60000, // 1 minute
    autoFix = false,
    onPatternDetected,
  } = options;

  const [analysis, setAnalysis] = useState<PatternAnalysis>(EMPTY_ANALYSIS);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastAnalysis, setLastAnalysis] = useState<number | null>(null);
  const analysisIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Keep stable refs to avoid re-creating callbacks when context/callbacks change
  const contextRef = useRef(context);
  useEffect(() => {
    contextRef.current = context;
  });

  const onPatternDetectedRef = useRef(onPatternDetected);
  useEffect(() => {
    onPatternDetectedRef.current = onPatternDetected;
  });

  // Fetch pattern analysis from Rust subagent — never throws; degrades gracefully
  const fetchPatternAnalysis = useCallback(async (): Promise<PatternAnalysis> => {
    if (!isFeatureEnabled('PATTERN_DETECTION_ADVANCED')) {
      return EMPTY_ANALYSIS;
    }
    if (!(await hasAuthSession())) {
      return EMPTY_ANALYSIS;
    }

    try {
      const response = await authenticatedFetch('/api/v1/subagents/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          description: 'Detect patterns in code and behavior',
          parameters: {
            context: contextRef.current,
            auto_fix: autoFix,
          },
          required_capability: 'pattern_detection',
        }),
      });

      // Graceful degradation — no console.error spam when sidecar is unavailable
      if (!response.ok) {
        return EMPTY_ANALYSIS;
      }

      const result = await response.json();
      if (result.success && result.result?.analysis) {
        return result.result.analysis as PatternAnalysis;
      }

      return EMPTY_ANALYSIS;
    } catch {
      // Network or parse error — silently degrade to local detection
      return EMPTY_ANALYSIS;
    }
  }, [autoFix]); // context accessed via ref — stable

  // Detect patterns locally (always available, no network required)
  const detectPatternsLocally = useCallback((): DetectedPattern[] => {
    const ctx = contextRef.current;
    const patterns: DetectedPattern[] = [];

    // Detect code patterns
    if (ctx.recentCode) {
      ctx.recentCode.forEach((code, index) => {
        // Detect console.log usage
        const consoleLogs = code.match(/console\.log/g) || [];
        if (consoleLogs.length > 3) {
          patterns.push({
            id: `console-log-${index}`,
            type: 'code',
            severity: 'warning',
            description: `Excessive console.log usage (${consoleLogs.length} occurrences)`,
            frequency: consoleLogs.length,
            confidence: 0.9,
            suggestedAction: 'Remove or replace with proper logging',
          });
        }

        // Detect TODO comments
        const todos = code.match(/TODO|FIXME|HACK/g) || [];
        if (todos.length > 0) {
          patterns.push({
            id: `todo-${index}`,
            type: 'code',
            severity: 'info',
            description: `Found ${todos.length} TODO/FIXME comments`,
            frequency: todos.length,
            confidence: 0.8,
            suggestedAction: 'Address or track these items',
          });
        }

        // Detect long functions
        const functionMatches = code.match(/function\s+\w+\s*\([^)]*\)\s*\{[\s\S]{500,}/g) || [];
        if (functionMatches.length > 0) {
          patterns.push({
            id: `long-function-${index}`,
            type: 'code',
            severity: 'warning',
            description: `Found ${functionMatches.length} potentially long functions`,
            frequency: functionMatches.length,
            confidence: 0.7,
            suggestedAction: 'Consider breaking down into smaller functions',
          });
        }
      });
    }

    // Detect behavior patterns
    if (ctx.recentActions) {
      const actionCounts = ctx.recentActions.reduce(
        (acc, action) => {
          acc[action] = (acc[action] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>
      );

      Object.entries(actionCounts).forEach(([action, count]) => {
        if (count > 10) {
          patterns.push({
            id: `repeated-action-${action}`,
            type: 'behavior',
            severity: 'info',
            description: `Repeated action: "${action}" (${count} times)`,
            frequency: count,
            confidence: 0.6,
            suggestedAction: 'Consider creating a shortcut or macro',
          });
        }
      });
    }

    // Detect performance patterns
    if (ctx.performanceMetrics) {
      const { renderTime, memoryUsage } = ctx.performanceMetrics;

      if (renderTime > 100) {
        patterns.push({
          id: 'slow-render',
          type: 'performance',
          severity: 'warning',
          description: `Slow render time detected (${renderTime}ms)`,
          frequency: 1,
          confidence: 0.8,
          suggestedAction: 'Optimize rendering or consider code splitting',
        });
      }

      if (memoryUsage > 100) {
        patterns.push({
          id: 'high-memory',
          type: 'performance',
          severity: 'warning',
          description: `High memory usage detected (${memoryUsage}MB)`,
          frequency: 1,
          confidence: 0.7,
          suggestedAction: 'Check for memory leaks or optimize data structures',
        });
      }
    }

    return patterns;
  }, []); // context accessed via ref — no external deps needed

  // Stable refs to analysis functions so analyzePatterns doesn't recreate on every render
  const fetchPatternAnalysisRef = useRef(fetchPatternAnalysis);
  const detectPatternsLocallyRef = useRef(detectPatternsLocally);
  useEffect(() => {
    fetchPatternAnalysisRef.current = fetchPatternAnalysis;
  });
  useEffect(() => {
    detectPatternsLocallyRef.current = detectPatternsLocally;
  });

  // Analyze patterns
  const analyzePatterns = useCallback(async () => {
    if (!enabled) return;

    setIsAnalyzing(true);

    try {
      // Try remote analysis first; returns EMPTY_ANALYSIS on any error (never throws)
      const remote = await fetchPatternAnalysisRef.current();

      let newAnalysis: PatternAnalysis;

      if (remote.patterns.length > 0) {
        // Sidecar returned real data
        newAnalysis = remote;
      } else {
        // Sidecar unavailable or empty — run local detection
        const patterns = detectPatternsLocallyRef.current();
        newAnalysis = {
          patterns,
          summary: {
            total: patterns.length,
            byType: patterns.reduce(
              (acc, p) => {
                acc[p.type] = (acc[p.type] || 0) + 1;
                return acc;
              },
              {} as Record<string, number>
            ),
            bySeverity: patterns.reduce(
              (acc, p) => {
                acc[p.severity] = (acc[p.severity] || 0) + 1;
                return acc;
              },
              {} as Record<string, number>
            ),
          },
          trends: { improving: [], worsening: [], stable: [] },
        };
      }

      setAnalysis(newAnalysis);
      setLastAnalysis(Date.now());

      // Sync best-effort a la battery canónica: resumen del análisis,
      // sin código. dedupKey = firma de los pattern ids detectados —
      // si el set de patrones no cambia, el registro se deduplica.
      const patternSignature = newAnalysis.patterns
        .map((p) => `${p.id}:${p.severity}`)
        .slice(0, 20)
        .join('|');
      void syncLearningEventToBattery({
        hook: 'usePatternDetection',
        event: 'pattern_analysis',
        query: `IDE pattern scan: ${newAnalysis.summary.total} patrones (${Object.keys(newAnalysis.summary.byType).join(',') || 'ninguno'})`,
        output: {
          total: newAnalysis.summary.total,
          by_type: newAnalysis.summary.byType,
          by_severity: newAnalysis.summary.bySeverity,
          remote_used: remote.patterns.length > 0,
          current_file: contextRef.current.currentFile ?? null,
        },
        confidence: 0.6,
        dedupKey: `pattern-scan:${contextRef.current.currentFile ?? 'global'}:${patternSignature}`,
      });

      // Notify callback via ref to avoid dep on potentially unstable function
      newAnalysis.patterns.forEach((pattern) => {
        onPatternDetectedRef.current?.(pattern);
      });
    } catch (error) {
      console.error('Pattern analysis failed:', error);
    } finally {
      setIsAnalyzing(false);
    }
  }, [enabled]); // all other deps accessed via stable refs — no infinite loop

  // Setup periodic analysis
  useEffect(() => {
    if (!enabled) return;

    // Initial analysis
    analyzePatterns();

    // Periodic sync
    analysisIntervalRef.current = setInterval(() => {
      analyzePatterns();
    }, analysisIntervalMs);

    return () => {
      if (analysisIntervalRef.current) {
        clearInterval(analysisIntervalRef.current);
      }
    };
  }, [enabled, analysisIntervalMs, analyzePatterns]);

  // Apply auto-fix for a pattern
  const applyAutoFix = useCallback(
    async (patternId: string): Promise<boolean> => {
      if (!autoFix) return false;
      if (!(await hasAuthSession())) return false;

      try {
        const response = await authenticatedFetch('/api/v1/subagents/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            description: 'Apply auto-fix for detected pattern',
            parameters: {
              pattern_id: patternId,
              context: contextRef.current,
            },
            required_capability: 'pattern_detection',
          }),
        });

        if (!response.ok) {
          return false;
        }

        const result = await response.json();
        return result.success && result.result?.fixed === true;
      } catch (error) {
        console.error('Auto-fix failed:', error);
        return false;
      }
    },
    [autoFix, context]
  );

  // Dismiss a pattern
  const dismissPattern = useCallback((patternId: string) => {
    setAnalysis((prev) => ({
      ...prev,
      patterns: prev.patterns.filter((p) => p.id !== patternId),
      summary: {
        ...prev.summary,
        total: prev.summary.total - 1,
      },
    }));
  }, []);

  return {
    analysis,
    isAnalyzing,
    lastAnalysis,
    analyzePatterns,
    applyAutoFix,
    dismissPattern,
    isEnabled: enabled && isFeatureEnabled('PATTERN_DETECTION_ADVANCED'),
  };
}
