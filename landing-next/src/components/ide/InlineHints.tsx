/**
 * Inline Hints Component for Monaco Editor
 *
 * Displays inline code hints, parameter info, and type annotations
 * using data from CodeAnalysisAgent.
 */

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';

interface InlineHint {
  label: string;
  description?: string;
  line: number;
  column: number;
  kind: 'parameter' | 'type' | 'variable' | 'function';
}

interface InlineHintsProps {
  hints: InlineHint[];
  visible?: boolean;
  onHintClick?: (hint: InlineHint) => void;
}

export function InlineHints({ hints, visible = true, onHintClick }: InlineHintsProps) {
  const [expandedHint, setExpandedHint] = useState<string | null>(null);

  if (!isFeatureEnabled('INLINE_SUBAGENT_HINTS') || !visible || hints.length === 0) {
    return null;
  }

  const toggleHint = useCallback((hintId: string) => {
    setExpandedHint(expandedHint === hintId ? null : hintId);
  }, [expandedHint]);

  const getHintIcon = (kind: InlineHint['kind']) => {
    switch (kind) {
      case 'parameter':
        return '📝';
      case 'type':
        return '🏷️';
      case 'variable':
        return '📦';
      case 'function':
        return '⚡';
      default:
        return '💡';
    }
  };

  const getHintColor = (kind: InlineHint['kind']) => {
    switch (kind) {
      case 'parameter':
        return 'text-blue-400';
      case 'type':
        return 'text-purple-400';
      case 'variable':
        return 'text-green-400';
      case 'function':
        return 'text-yellow-400';
      default:
        return 'text-gray-400';
    }
  };

  return (
    <div className="inline-hints-container">
      {hints.map((hint, index) => {
        const hintId = `${hint.line}:${hint.column}`;
        const isExpanded = expandedHint === hintId;

        return (
          <div
            key={hintId}
            className={`inline-hint ${getHintColor(hint.kind)} ${
              isExpanded ? 'expanded' : ''
            }`}
            onClick={() => {
              toggleHint(hintId);
              onHintClick?.(hint);
            }}
            style={{
              position: 'absolute',
              left: `${hint.column * 8}px`,
              top: `${(hint.line - 1) * 20}px`,
              fontSize: '12px',
              fontFamily: 'monospace',
              cursor: 'pointer',
              zIndex: 1000,
              padding: '2px 6px',
              borderRadius: '4px',
              backgroundColor: 'rgba(15, 23, 42, 0.9)',
              border: '1px solid rgba(100, 116, 139, 0.3)',
              maxWidth: '300px',
              overflow: 'hidden',
              transition: 'all 0.2s ease',
            }}
          >
            <div className="flex items-center gap-2">
              <span>{getHintIcon(hint.kind)}</span>
              <span className="truncate">{hint.label}</span>
            </div>

            {isExpanded && hint.description && (
              <div
                className="hint-description mt-2 text-xs text-slate-300"
                style={{
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {hint.description}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// CSS styles for inline hints (should be added to global CSS)
export const inlineHintsStyles = `
  .inline-hint {
    opacity: 0.7;
    transition: opacity 0.2s ease;
  }

  .inline-hint:hover {
    opacity: 1;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  }

  .inline-hint.expanded {
    opacity: 1;
    max-width: 400px;
    max-height: 200px;
    overflow-y: auto;
  }

  .inline-hint-parameter {
    border-left: 2px solid #60a5fa;
  }

  .inline-hint-type {
    border-left: 2px solid #a78bfa;
  }

  .inline-hint-variable {
    border-left: 2px solid #4ade80;
  }

  .inline-hint-function {
    border-left: 2px solid #facc15;
  }

  .inline-hint-default {
    border-left: 2px solid #94a3b8;
  }
`;
