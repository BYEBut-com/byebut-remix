/**
 * User Style Learning Hook
 *
 * Learns from user coding patterns, preferences, and style
 * to provide personalized suggestions and auto-formatting.
 *
 * Persistencia: perfil en localStorage (solo este browser) + cada
 * análisis nuevo sincroniza la firma del estilo best-effort a la
 * battery canónica vía learningBatterySync.ts (POST
 * /api/v1/system/battery/record → :8087). dedupKey = firma del estilo,
 * así re-analizar el mismo estilo no genera registros duplicados.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';
import { syncLearningEventToBattery } from './learningBatterySync';

export interface CodeStylePattern {
  id: string;
  pattern: string;
  type: 'naming' | 'formatting' | 'structure' | 'commenting';
  frequency: number;
  confidence: number;
  examples: string[];
}

export interface UserStyleProfile {
  namingConvention: 'camelCase' | 'snake_case' | 'PascalCase' | 'kebab-case';
  indentation: '2 spaces' | '4 spaces' | 'tabs';
  semicolonUsage: 'always' | 'never' | 'sometimes';
  quoteStyle: 'single' | 'double';
  commentStyle: 'javadoc' | 'jsdoc' | 'none' | 'inline';
  functionStyle: 'arrow' | 'declaration' | 'mixed';
  patterns: CodeStylePattern[];
}

interface UseUserStyleLearningOptions {
  enabled?: boolean;
  autoDetect?: boolean;
  persistenceKey?: string;
}

export function useUserStyleLearning(
  codeSamples: string[] = [],
  options: UseUserStyleLearningOptions = {}
) {
  const { enabled = true, autoDetect = true, persistenceKey = 'user-style-profile' } = options;

  const [profile, setProfile] = useState<UserStyleProfile | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastAnalyzed, setLastAnalyzed] = useState<number | null>(null);

  // Stable ref for codeSamples — prevents auto-detect useEffect from firing on every render
  const codeSamplesRef = useRef(codeSamples);
  useEffect(() => {
    codeSamplesRef.current = codeSamples;
  });

  // Load profile from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const stored = localStorage.getItem(persistenceKey);
      if (stored) {
        setProfile(JSON.parse(stored));
      }
    } catch (error) {
      console.error('Failed to load user style profile:', error);
    }
  }, [persistenceKey]);

  // Save profile to localStorage
  const saveProfile = useCallback(
    (newProfile: UserStyleProfile) => {
      if (typeof window === 'undefined') return;

      try {
        localStorage.setItem(persistenceKey, JSON.stringify(newProfile));
        setProfile(newProfile);
      } catch (error) {
        console.error('Failed to save user style profile:', error);
      }
    },
    [persistenceKey]
  );

  // Analyze code style from samples — never throws; returns null on sidecar failure
  const analyzeCodeStyle = useCallback(
    async (samples: string[]): Promise<UserStyleProfile | null> => {
      if (!isFeatureEnabled('USER_STYLE_LEARNING')) {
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
            description: 'Analyze user coding style from samples',
            parameters: {
              samples,
              auto_detect: autoDetect,
            },
            required_capability: 'code_analysis',
          }),
        });

        // Graceful degradation — no console.error spam when sidecar is unavailable
        if (!response.ok) {
          return null;
        }

        const result = await response.json();
        if (result.success && result.result?.profile) {
          return result.result.profile as UserStyleProfile;
        }

        return null;
      } catch {
        // Network or parse error — silently degrade to local detection
        return null;
      }
    },
    [autoDetect]
  );

  // Stable ref so analyzeStyle doesn't recreate when analyzeCodeStyle changes
  const analyzeCodeStyleRef = useRef(analyzeCodeStyle);
  useEffect(() => {
    analyzeCodeStyleRef.current = analyzeCodeStyle;
  });

  // Detect style locally (fallback)
  const detectStyleLocally = useCallback((samples: string[]): UserStyleProfile => {
    let camelCaseCount = 0;
    let snakeCaseCount = 0;
    let pascalCaseCount = 0;
    let kebabCaseCount = 0;

    let semicolonAlways = 0;
    let semicolonNever = 0;
    let semicolonSometimes = 0;

    let singleQuoteCount = 0;
    let doubleQuoteCount = 0;

    let arrowFunctionCount = 0;
    let functionDeclarationCount = 0;

    samples.forEach((sample) => {
      // Detect naming convention
      const camelCaseMatches = sample.match(/[a-z][a-zA-Z0-9]*/g) || [];
      const snakeCaseMatches = sample.match(/[a-z][a-z0-9_]*[a-z0-9]/g) || [];
      const pascalCaseMatches = sample.match(/[A-Z][a-zA-Z0-9]*/g) || [];
      const kebabCaseMatches = sample.match(/[a-z][a-z0-9-]*[a-z0-9]/g) || [];

      camelCaseCount += camelCaseMatches.length;
      snakeCaseCount += snakeCaseMatches.length;
      pascalCaseCount += pascalCaseMatches.length;
      kebabCaseCount += kebabCaseMatches.length;

      // Detect semicolon usage
      const linesWithSemicolon = (sample.match(/;/g) || []).length;
      const linesWithoutSemicolon = sample.split('\n').filter((line) => {
        const trimmed = line.trim();
        return trimmed.length > 0 && !trimmed.endsWith(';') && !trimmed.startsWith('//');
      }).length;

      if (linesWithSemicolon > linesWithoutSemicolon * 2) {
        semicolonAlways++;
      } else if (linesWithoutSemicolon > linesWithSemicolon * 2) {
        semicolonNever++;
      } else {
        semicolonSometimes++;
      }

      // Detect quote style
      const singleQuotes = (sample.match(/'/g) || []).length;
      const doubleQuotes = (sample.match(/"/g) || []).length;

      singleQuoteCount += singleQuotes;
      doubleQuoteCount += doubleQuotes;

      // Detect function style
      const arrowFunctions = (sample.match(/=>/g) || []).length;
      const functionDeclarations = (sample.match(/function\s+\w+/g) || []).length;

      arrowFunctionCount += arrowFunctions;
      functionDeclarationCount += functionDeclarations;
    });

    // Determine dominant style
    const namingCounts = {
      camelCase: camelCaseCount,
      snake_case: snakeCaseCount,
      PascalCase: pascalCaseCount,
      'kebab-case': kebabCaseCount,
    };

    const dominantNaming = Object.entries(namingCounts).reduce((a, b) =>
      a[1] > b[1] ? a : b
    )[0] as UserStyleProfile['namingConvention'];

    const semicolonCounts = {
      always: semicolonAlways,
      never: semicolonNever,
      sometimes: semicolonSometimes,
    };

    const dominantSemicolon = Object.entries(semicolonCounts).reduce((a, b) =>
      a[1] > b[1] ? a : b
    )[0] as UserStyleProfile['semicolonUsage'];

    const dominantQuote = singleQuoteCount > doubleQuoteCount ? 'single' : 'double';

    const dominantFunction =
      arrowFunctionCount > functionDeclarationCount ? 'arrow' : 'declaration';

    return {
      namingConvention: dominantNaming,
      indentation: '2 spaces', // Default for now
      semicolonUsage: dominantSemicolon,
      quoteStyle: dominantQuote,
      commentStyle: 'inline', // Default for now
      functionStyle: dominantFunction,
      patterns: [],
    };
  }, []);

  // Stable ref for detectStyleLocally and saveProfile
  const detectStyleLocallyRef = useRef(detectStyleLocally);
  useEffect(() => {
    detectStyleLocallyRef.current = detectStyleLocally;
  });

  const saveProfileRef = useRef(saveProfile);
  useEffect(() => {
    saveProfileRef.current = saveProfile;
  });

  // Trigger style analysis — reads samples from ref, no unstable deps
  const analyzeStyle = useCallback(async () => {
    const samples = codeSamplesRef.current;
    if (!enabled || samples.length === 0) {
      return;
    }

    setIsAnalyzing(true);

    try {
      // Try remote analysis first; returns null on any error
      const remoteProfile = await analyzeCodeStyleRef.current(samples);

      // Fallback to local detection if remote unavailable
      const newProfile = remoteProfile ?? detectStyleLocallyRef.current(samples);

      // Sync best-effort a la battery canónica: solo la firma del estilo
      // (naming/semicolon/quote/function), NO las muestras de código —
      // el battery entry no debe arrastrar código del usuario.
      const styleSignature = [
        newProfile.namingConvention,
        newProfile.semicolonUsage,
        newProfile.quoteStyle,
        newProfile.functionStyle,
      ].join('|');
      void syncLearningEventToBattery({
        hook: 'useUserStyleLearning',
        event: 'style_profile',
        query: `IDE user style: ${styleSignature}`,
        output: {
          naming_convention: newProfile.namingConvention,
          semicolon_usage: newProfile.semicolonUsage,
          quote_style: newProfile.quoteStyle,
          function_style: newProfile.functionStyle,
          source: remoteProfile ? 'sidecar' : 'local_fallback',
          samples_analyzed: samples.length,
        },
        confidence: 0.6,
        dedupKey: `style-profile:${styleSignature}`,
      });

      saveProfileRef.current(newProfile);
      setLastAnalyzed(Date.now());
    } catch (error) {
      console.error('Style analysis failed:', error);
    } finally {
      setIsAnalyzing(false);
    }
  }, [enabled]); // codeSamples/functions accessed via stable refs — no infinite loop

  // Auto-detect on code changes — stable deps only
  useEffect(() => {
    const samples = codeSamplesRef.current;
    if (!enabled || !autoDetect || samples.length === 0) {
      return;
    }

    // Debounce analysis
    const timeout = setTimeout(() => {
      analyzeStyle();
    }, 2000);

    return () => clearTimeout(timeout);
  }, [enabled, autoDetect, analyzeStyle]);

  // Suggest formatting based on profile
  const suggestFormatting = useCallback(
    (code: string): string => {
      if (!profile) return code;

      let formatted = code;

      // Apply quote style
      if (profile.quoteStyle === 'single') {
        formatted = formatted.replace(/"/g, "'");
      } else if (profile.quoteStyle === 'double') {
        formatted = formatted.replace(/'/g, '"');
      }

      // Apply semicolon style
      if (profile.semicolonUsage === 'always') {
        formatted = formatted.replace(/([;{])\s*\n/g, '$1\n');
      }

      return formatted;
    },
    [profile]
  );

  // Get style score for a code sample
  const getStyleScore = useCallback(
    (code: string): number => {
      if (!profile) return 0;

      let score = 0;
      let totalChecks = 0;

      // Check naming convention
      totalChecks++;
      if (profile.namingConvention === 'camelCase') {
        const camelCaseMatches = code.match(/[a-z][a-zA-Z0-9]*/g) || [];
        if (camelCaseMatches.length > 0) score += 1;
      }

      // Check quote style
      totalChecks++;
      if (profile.quoteStyle === 'single') {
        const singleQuotes = (code.match(/'/g) || []).length;
        const doubleQuotes = (code.match(/"/g) || []).length;
        if (singleQuotes > doubleQuotes) score += 1;
      }

      return totalChecks > 0 ? score / totalChecks : 0;
    },
    [profile]
  );

  return {
    profile,
    isAnalyzing,
    lastAnalyzed,
    analyzeStyle,
    suggestFormatting,
    getStyleScore,
    isEnabled: enabled && isFeatureEnabled('USER_STYLE_LEARNING'),
  };
}
