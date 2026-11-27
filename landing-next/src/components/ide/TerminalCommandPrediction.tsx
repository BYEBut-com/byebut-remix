/**
 * Terminal Command Prediction Component
 *
 * Provides intelligent command suggestions and auto-completion
 * for the IDE terminal using Rust subagents.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';

interface CommandSuggestion {
  command: string;
  description: string;
  confidence: number;
  category: 'git' | 'npm' | 'docker' | 'rust' | 'general' | 'custom';
  relatedCommands?: string[];
}

interface UseTerminalCommandPredictionOptions {
  enabled?: boolean;
  debounceMs?: number;
  maxSuggestions?: number;
  minConfidence?: number;
}

export function useTerminalCommandPrediction(
  currentInput: string,
  context: {
    cwd?: string;
    history?: string[];
    gitBranch?: string;
  } = {},
  options: UseTerminalCommandPredictionOptions = {}
) {
  const { enabled = true, debounceMs = 400, maxSuggestions = 5, minConfidence = 0.5 } = options;

  const [suggestions, setSuggestions] = useState<CommandSuggestion[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [isLoading, setIsLoading] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch command suggestions from Rust subagent
  // Trigger prediction on input change
  useEffect(() => {
    if (!enabled || currentInput.trim().length < 2) {
      // Guard against unnecessary re-renders
      setSuggestions((prev) => (prev.length ? [] : prev));
      setSelectedIndex(-1);
      return;
    }

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    setIsLoading(true);

    timeoutRef.current = setTimeout(async () => {
      if (!(await hasAuthSession())) {
        setIsLoading(false);
        return;
      }
      try {
        const response = await authenticatedFetch('/api/v1/subagents/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subagent: 'terminal-prediction',
            action: 'predict',
            input: currentInput,
            context,
          }),
        });

        if (!response.ok) {
          setSuggestions([]);
          setIsLoading(false);
          return;
        }

        const result = await response.json();
        if (result.success && result.result?.suggestions) {
          const newSuggestions = result.result.suggestions
            .filter((s: CommandSuggestion) => s.confidence >= minConfidence)
            .slice(0, maxSuggestions);
          setSuggestions(newSuggestions);
          setSelectedIndex(newSuggestions.length > 0 ? 0 : -1);
        } else {
          setSuggestions([]);
          setSelectedIndex(-1);
        }
      } catch (error) {
        console.error('Command prediction error:', error);
        setSuggestions([]);
        setSelectedIndex(-1);
      } finally {
        setIsLoading(false);
      }
    }, debounceMs);

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [
    currentInput,
    enabled,
    debounceMs,
    context?.cwd,
    context?.history,
    context?.gitBranch,
    maxSuggestions,
    minConfidence,
  ]);

  // Handle keyboard navigation
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (suggestions.length === 0) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : prev));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
          break;
        case 'Tab':
          e.preventDefault();
          if (selectedIndex >= 0) {
            // Auto-complete with selected suggestion
            e.stopPropagation();
          }
          break;
        case 'Escape':
          setSuggestions([]);
          setSelectedIndex(-1);
          break;
      }
    },
    [suggestions.length, selectedIndex]
  );

  // Attach keyboard event listener
  useEffect(() => {
    if (!enabled) return;

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled, handleKeyDown]);

  const selectSuggestion = useCallback((index: number) => {
    setSelectedIndex(index);
  }, []);

  const clearSuggestions = useCallback(() => {
    setSuggestions([]);
    setSelectedIndex(-1);
  }, []);

  return {
    suggestions,
    selectedIndex,
    isLoading,
    selectSuggestion,
    clearSuggestions,
    isEnabled: enabled && isFeatureEnabled('COMMAND_PREDICTION_TERMINAL'),
  };
}

// Component to display command suggestions
interface CommandSuggestionsProps {
  suggestions: CommandSuggestion[];
  selectedIndex: number;
  isLoading: boolean;
  onSelect: (suggestion: CommandSuggestion) => void;
  onClose: () => void;
}

export function CommandSuggestions({
  suggestions,
  selectedIndex,
  isLoading,
  onSelect,
  onClose,
}: CommandSuggestionsProps) {
  if (suggestions.length === 0 && !isLoading) {
    return null;
  }

  const getCategoryColor = (category: CommandSuggestion['category']) => {
    switch (category) {
      case 'git':
        return 'text-orange-400';
      case 'npm':
        return 'text-red-400';
      case 'docker':
        return 'text-blue-400';
      case 'rust':
        return 'text-orange-500';
      case 'custom':
        return 'text-purple-400';
      default:
        return 'text-slate-400';
    }
  };

  const getCategoryIcon = (category: CommandSuggestion['category']) => {
    switch (category) {
      case 'git':
        return '🌿';
      case 'npm':
        return '📦';
      case 'docker':
        return '🐳';
      case 'rust':
        return '🦀';
      case 'custom':
        return '⚙️';
      default:
        return '💻';
    }
  };

  return (
    <div className="command-suggestions-panel">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-700">
        <span className="text-xs text-slate-400">Command Suggestions</span>
        <button onClick={onClose} className="text-slate-400 hover:text-white text-xs">
          Esc to close
        </button>
      </div>

      {isLoading ? (
        <div className="p-4 text-center text-xs text-slate-400">
          <div className="inline-block w-3 h-3 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mr-2" />
          Loading suggestions...
        </div>
      ) : (
        <div className="max-h-64 overflow-y-auto">
          {suggestions.map((suggestion, index) => (
            <div
              key={index}
              className={`suggestion-item px-3 py-2 cursor-pointer border-b border-slate-800 hover:bg-slate-800 ${
                index === selectedIndex ? 'bg-slate-800' : ''
              }`}
              onClick={() => onSelect(suggestion)}
            >
              <div className="flex items-start gap-2">
                <span className="text-sm">{getCategoryIcon(suggestion.category)}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <code className="text-sm text-slate-200 truncate">{suggestion.command}</code>
                    <span className={`text-xs ${getCategoryColor(suggestion.category)}`}>
                      {suggestion.category}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{suggestion.description}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="text-xs text-slate-500">
                      Confidence: {Math.round(suggestion.confidence * 100)}%
                    </div>
                    {suggestion.relatedCommands && suggestion.relatedCommands.length > 0 && (
                      <div className="text-xs text-slate-500">
                        Related: {suggestion.relatedCommands.slice(0, 2).join(', ')}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="px-3 py-2 border-t border-slate-700 text-xs text-slate-500">
        <div className="flex items-center gap-4">
          <span>↑↓ Navigate</span>
          <span>Tab Accept</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
