/**
 * CodeAnalysisAgent Hook for Monaco Editor
 *
 * Integrates with Monaco Editor to provide real-time code analysis,
 * inline hints, and smart hover decorations using Rust subagents.
 *
 * Persistencia: markers/hints viven solo en el editor (nada en
 * localStorage). Los hallazgos error/warning se sincronizan
 * best-effort a la battery canónica vía learningBatterySync.ts —
 * solo metadatos (severidad, línea, código de diagnóstico), NUNCA
 * el contenido del archivo.
 */

import { useEffect, useRef, useCallback } from 'react';
import type * as monaco from 'monaco-editor';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';
import { syncLearningEventToBattery } from './learningBatterySync';

interface CodeAnalysisResult {
  severity: 'error' | 'warning' | 'info' | 'hint';
  message: string;
  line: number;
  column: number;
  source: string;
  code?: string;
}

interface InlineHint {
  label: string;
  description?: string;
  line: number;
  column: number;
  kind: 'parameter' | 'type' | 'variable' | 'function';
}

interface UseCodeAnalysisAgentOptions {
  enabled?: boolean;
  debounceMs?: number;
  onError?: (error: Error) => void;
}

export function useCodeAnalysisAgent(
  editor: monaco.editor.IStandaloneCodeEditor | null,
  filePath: string | null,
  options: UseCodeAnalysisAgentOptions = {}
) {
  const { enabled = true, debounceMs = 500, onError } = options;

  const analysisTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const markersRef = useRef<Map<string, monaco.editor.IMarkerData>>(new Map());
  const inlineHintsRef = useRef<Map<string, InlineHint>>(new Map());
  const decorationsRef = useRef<string[]>([]);

  // Clear all analysis artifacts
  const clearAnalysis = useCallback(async () => {
    if (!editor) return;

    const model = editor.getModel();
    if (model) {
      const monaco = await import('monaco-editor');
      if (editor.getModel() === model) {
        monaco.editor.setModelMarkers(model, 'code-analysis-agent', []);
      }
    }

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);

    markersRef.current.clear();
    inlineHintsRef.current.clear();
  }, [editor]);

  // Analyze code using Rust subagent
  const analyzeCode = useCallback(
    async (code: string, language: string) => {
      if (!isFeatureEnabled('CODE_ANALYSIS_AGENT_INTEGRATION')) {
        return [];
      }
      if (!(await hasAuthSession())) {
        return [];
      }

      try {
        // Call Rust subagent for code analysis
        const response = await authenticatedFetch('/api/v1/subagents/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            description: 'Analyze code for errors, warnings, and suggestions',
            parameters: {
              code,
              language,
              file_path: filePath,
            },
            required_capability: 'code_analysis',
          }),
        });

        // Graceful degradation — sidecar unavailable, return empty results
        if (!response.ok) {
          return [];
        }

        const result = await response.json();

        if (result.success && result.result?.analyses) {
          const analyses = result.result.analyses as CodeAnalysisResult[];

          // Sync best-effort a la battery canónica: solo cuando hay
          // hallazgos actionables (error/warning). dedupKey = firma de
          // los hallazgos — analyzeCode corre en cada debounce del
          // editor y sin dedup inundaría el jsonl. Sin código fuente.
          const actionable = analyses.filter(
            (a) => a.severity === 'error' || a.severity === 'warning'
          );
          if (actionable.length > 0) {
            const signature = actionable
              .map((a) => `${a.severity}:${a.line}:${a.column}:${a.code ?? a.source}`)
              .slice(0, 15)
              .join('|');
            void syncLearningEventToBattery({
              hook: 'useCodeAnalysisAgent',
              event: 'code_analysis_findings',
              query: `IDE code analysis: ${actionable.length} hallazgos error/warning en ${filePath ?? 'buffer'}`,
              output: {
                file_path: filePath,
                language,
                total_findings: analyses.length,
                actionable_count: actionable.length,
                findings: actionable.slice(0, 10).map((a) => ({
                  severity: a.severity,
                  line: a.line,
                  column: a.column,
                  source: a.source,
                  code: a.code,
                })),
              },
              confidence: 0.7,
              dedupKey: `code-analysis:${filePath ?? 'buffer'}:${signature}`,
            });
          }

          return analyses;
        }

        return [];
      } catch (error) {
        console.error('Code analysis error:', error);
        onError?.(error as Error);
        return [];
      }
    },
    [filePath, onError]
  );

  // Apply markers to Monaco editor
  const applyMarkers = useCallback(
    async (analyses: CodeAnalysisResult[]) => {
      if (!editor) return;

      const model = editor.getModel();
      if (!model) return;
      const monaco = await import('monaco-editor');
      if (editor.getModel() !== model) return;

      const markers: monaco.editor.IMarkerData[] = analyses.map((analysis) => ({
        severity: getMonacoSeverity(monaco, analysis.severity),
        message: analysis.message,
        startLineNumber: analysis.line,
        startColumn: analysis.column,
        endLineNumber: analysis.line,
        endColumn: analysis.column + 1,
        source: analysis.source,
        code: analysis.code,
      }));

      monaco.editor.setModelMarkers(model, 'code-analysis-agent', markers);

      // Store markers for decoration mapping
      markersRef.current.clear();
      analyses.forEach((analysis, index) => {
        const key = `${analysis.line}:${analysis.column}`;
        markersRef.current.set(key, markers[index]);
      });
    },
    [editor]
  );

  // Apply inline hints
  const applyInlineHints = useCallback(
    async (hints: InlineHint[]) => {
      if (!editor) return;

      const model = editor.getModel();
      if (!model) return;
      const monaco = await import('monaco-editor');
      if (editor.getModel() !== model) return;

      const decorations: monaco.editor.IModelDeltaDecoration[] = hints.map((hint) => ({
        range: new monaco.Range(hint.line, hint.column, hint.line, hint.column),
        options: {
          after: {
            content: ` ${hint.label}`,
            inlineClassName: getInlineHintClassName(hint.kind),
            hoverMessage: { value: hint.description || '' },
          },
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      }));

      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, decorations);

      // Store hints
      inlineHintsRef.current.clear();
      hints.forEach((hint) => {
        const key = `${hint.line}:${hint.column}`;
        inlineHintsRef.current.set(key, hint);
      });
    },
    [editor]
  );

  // Trigger analysis on content change
  const triggerAnalysis = useCallback(() => {
    if (!editor || !enabled) return;

    const model = editor.getModel();
    if (!model) return;

    const code = model.getValue();
    const language = model.getLanguageId();

    // Debounce analysis
    if (analysisTimeoutRef.current) {
      clearTimeout(analysisTimeoutRef.current);
    }

    analysisTimeoutRef.current = setTimeout(async () => {
      const analyses = await analyzeCode(code, language);
      await applyMarkers(analyses);

      // Also fetch inline hints if enabled
      if (isFeatureEnabled('INLINE_SUBAGENT_HINTS')) {
        const hints = await fetchInlineHints(code, language);
        await applyInlineHints(hints);
      }
    }, debounceMs);
  }, [editor, enabled, debounceMs, analyzeCode, applyMarkers, applyInlineHints]);

  // Fetch inline hints from subagent
  const fetchInlineHints = async (code: string, language: string): Promise<InlineHint[]> => {
    try {
      const response = await fetch('/api/v1/subagents/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          description: 'Generate inline hints for code',
          parameters: {
            code,
            language,
            file_path: filePath,
          },
          required_capability: 'code_generation',
        }),
      });

      if (!response.ok) {
        return [];
      }

      const result = await response.json();
      return result.success && result.result?.hints ? result.result.hints : [];
    } catch (error) {
      console.error('Inline hints error:', error);
      return [];
    }
  };

  // Setup analysis on editor content change
  useEffect(() => {
    if (!editor || !enabled) {
      return;
    }

    const disposable = editor.onDidChangeModelContent(() => {
      triggerAnalysis();
    });

    // Initial analysis
    triggerAnalysis();

    return () => {
      disposable.dispose();
      if (analysisTimeoutRef.current) {
        clearTimeout(analysisTimeoutRef.current);
      }
      clearAnalysis();
    };
  }, [editor, enabled, triggerAnalysis, clearAnalysis]);

  // Clear analysis when file changes
  useEffect(() => {
    clearAnalysis();
    if (editor && enabled) {
      triggerAnalysis();
    }
  }, [filePath, editor, enabled, clearAnalysis, triggerAnalysis]);

  return {
    clearAnalysis,
    triggerAnalysis,
    markersCount: markersRef.current.size,
    hintsCount: inlineHintsRef.current.size,
  };
}

// Helper functions
function getMonacoSeverity(
  monaco: typeof import('monaco-editor'),
  severity: CodeAnalysisResult['severity']
): monaco.MarkerSeverity {
  switch (severity) {
    case 'error':
      return monaco.MarkerSeverity.Error;
    case 'warning':
      return monaco.MarkerSeverity.Warning;
    case 'info':
      return monaco.MarkerSeverity.Info;
    case 'hint':
      return monaco.MarkerSeverity.Hint;
    default:
      return monaco.MarkerSeverity.Info;
  }
}

function getInlineHintClassName(kind: InlineHint['kind']): string {
  switch (kind) {
    case 'parameter':
      return 'inline-hint-parameter';
    case 'type':
      return 'inline-hint-type';
    case 'variable':
      return 'inline-hint-variable';
    case 'function':
      return 'inline-hint-function';
    default:
      return 'inline-hint-default';
  }
}
