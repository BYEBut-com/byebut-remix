/**
 * Smart Hover Decorations for Monaco Editor
 *
 * Provides intelligent hover information for code symbols,
 * including type information, documentation, and related code.
 */

'use client';

import { useEffect, useRef, useCallback } from 'react';
import type * as monaco from 'monaco-editor';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';

interface HoverInfo {
  symbol: string;
  type: string;
  documentation?: string;
  signature?: string;
  references?: number;
  definition?: {
    line: number;
    column: number;
    file: string;
  };
  relatedSymbols?: Array<{
    name: string;
    type: string;
    line: number;
  }>;
}

interface UseSmartHoverOptions {
  enabled?: boolean;
  debounceMs?: number;
  showReferences?: boolean;
  showRelatedSymbols?: boolean;
}

export function useSmartHover(
  editor: monaco.editor.IStandaloneCodeEditor | null,
  filePath: string | null,
  options: UseSmartHoverOptions = {}
) {
  const {
    enabled = true,
    debounceMs = 300,
    showReferences = true,
    showRelatedSymbols = true,
  } = options;

  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hoverProviderRef = useRef<monaco.IDisposable | null>(null);

  // Fetch hover information from Rust subagent
  const fetchHoverInfo = useCallback(
    async (symbol: string, line: number, column: number): Promise<HoverInfo | null> => {
      if (!isFeatureEnabled('SMART_HOVER_CONTEXT')) {
        return null;
      }
      if (!(await hasAuthSession())) {
        return null;
      }

      try {
        const response = await authenticatedFetch('/api/v1/subagents/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            description: 'Get hover information for code symbol',
            parameters: {
              symbol,
              line,
              column,
              file_path: filePath,
              show_references: showReferences,
              show_related_symbols: showRelatedSymbols,
            },
            required_capability: 'code_analysis',
          }),
        });

        if (!response.ok) {
          return null;
        }

        const result = await response.json();
        return result.success && result.result ? result.result : null;
      } catch (error) {
        console.error('Hover info error:', error);
        return null;
      }
    },
    [filePath, showReferences, showRelatedSymbols]
  );

  // Format hover info for Monaco
  const formatHoverContent = useCallback(
    (info: HoverInfo): monaco.IMarkdownString[] => {
      const contents: monaco.IMarkdownString[] = [];

      // Symbol signature
      if (info.signature) {
        contents.push({
          value: `\`\`\`typescript\n${info.signature}\n\`\`\``,
          isTrusted: true,
          supportHtml: false,
        });
      }

      // Type information
      contents.push({
        value: `**Type:** \`${info.type}\``,
        isTrusted: true,
        supportHtml: false,
      });

      // Documentation
      if (info.documentation) {
        contents.push({
          value: `\n${info.documentation}`,
          isTrusted: true,
          supportHtml: false,
        });
      }

      // References count
      if (showReferences && info.references !== undefined) {
        contents.push({
          value: `\n\n**References:** ${info.references}`,
          isTrusted: true,
          supportHtml: false,
        });
      }

      // Related symbols
      if (showRelatedSymbols && info.relatedSymbols && info.relatedSymbols.length > 0) {
        const relatedList = info.relatedSymbols
          .map((s) => `- \`${s.name}\` (${s.type}) at line ${s.line}`)
          .join('\n');
        contents.push({
          value: `\n\n**Related Symbols:**\n${relatedList}`,
          isTrusted: true,
          supportHtml: false,
        });
      }

      // Definition location
      if (info.definition) {
        contents.push({
          value: `\n\n**Defined at:** ${info.definition.file}:${info.definition.line}:${info.definition.column}`,
          isTrusted: true,
          supportHtml: false,
        });
      }

      return contents;
    },
    [showReferences, showRelatedSymbols]
  );

  // Setup hover provider
  useEffect(() => {
    if (!editor || !enabled) {
      return;
    }

    let disposed = false;
    void import('monaco-editor')
      .then((monaco) => {
        if (disposed) return;

        const model = editor.getModel();
        if (!model) return;

        if (hoverProviderRef.current) {
          hoverProviderRef.current.dispose();
        }

        hoverProviderRef.current = monaco.languages.registerHoverProvider(model.getLanguageId(), {
          async provideHover(model, position, token) {
            const word = model.getWordAtPosition(position);
            if (!word) return null;

            const symbol = word.word;
            const line = position.lineNumber;
            const column = position.column;

            if (hoverTimeoutRef.current) {
              clearTimeout(hoverTimeoutRef.current);
            }

            return new Promise((resolve) => {
              hoverTimeoutRef.current = setTimeout(async () => {
                if (token.isCancellationRequested) {
                  resolve(null);
                  return;
                }

                const hoverInfo = await fetchHoverInfo(symbol, line, column);
                if (!hoverInfo) {
                  resolve(null);
                  return;
                }

                const contents = formatHoverContent(hoverInfo);
                resolve({
                  range: new monaco.Range(
                    position.lineNumber,
                    word.startColumn,
                    position.lineNumber,
                    word.endColumn
                  ),
                  contents,
                });
              }, debounceMs);
            });
          },
        });
      })
      .catch((error: unknown) => {
        console.error('Monaco hover provider initialization failed:', error);
      });

    return () => {
      disposed = true;
      if (hoverProviderRef.current) {
        hoverProviderRef.current.dispose();
        hoverProviderRef.current = null;
      }
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, [editor, enabled, debounceMs, fetchHoverInfo, formatHoverContent]);

  // Re-setup when file changes
  useEffect(() => {
    // Cleanup and re-setup when file changes
    return () => {
      if (hoverProviderRef.current) {
        hoverProviderRef.current.dispose();
        hoverProviderRef.current = null;
      }
    };
  }, [filePath]);

  return {
    isEnabled: enabled && isFeatureEnabled('SMART_HOVER_CONTEXT'),
  };
}

// Helper component to display hover preview (optional UI)
interface HoverPreviewProps {
  info: HoverInfo;
  onClose: () => void;
}

export function HoverPreview({ info, onClose }: HoverPreviewProps) {
  return (
    <div className="hover-preview-panel">
      <div className="hover-preview-header">
        <h3 className="text-sm font-bold text-slate-200">{info.symbol}</h3>
        <button onClick={onClose} className="text-slate-400 hover:text-white">
          ×
        </button>
      </div>

      <div className="hover-preview-content">
        {info.signature && (
          <div className="mb-2">
            <code className="text-xs text-blue-400">{info.signature}</code>
          </div>
        )}

        <div className="mb-2">
          <span className="text-xs text-slate-400">Type: </span>
          <span className="text-xs text-purple-400">{info.type}</span>
        </div>

        {info.documentation && (
          <div className="mb-2 text-xs text-slate-300">{info.documentation}</div>
        )}

        {info.references !== undefined && (
          <div className="mb-2">
            <span className="text-xs text-slate-400">References: </span>
            <span className="text-xs text-green-400">{info.references}</span>
          </div>
        )}

        {info.relatedSymbols && info.relatedSymbols.length > 0 && (
          <div className="mb-2">
            <div className="text-xs text-slate-400 mb-1">Related Symbols:</div>
            {info.relatedSymbols.map((symbol, index) => (
              <div key={index} className="text-xs text-slate-300 ml-2">
                {symbol.name} ({symbol.type}) - line {symbol.line}
              </div>
            ))}
          </div>
        )}

        {info.definition && (
          <div className="text-xs text-slate-400">
            Defined at: {info.definition.file}:{info.definition.line}:{info.definition.column}
          </div>
        )}
      </div>
    </div>
  );
}
