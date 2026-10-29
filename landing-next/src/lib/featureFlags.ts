/**
 * Feature Flags for IDE Excellence Rollout
 *
 * Enable/disable features independently for safe rollout
 */

export const IDE_FEATURE_FLAGS = {
  // Fase 1: Fundamentos
  SIDEBAR_SEMANTIC_GROUPS: true,
  COLOR_SEMANTIC_SYSTEM: true,
  SIMPLIFIED_STATES: true,
  COMMAND_PALETTE_WORKFLOWS: true,

  // Fase 2: Predictive UX
  CODE_ANALYSIS_AGENT_INTEGRATION: true,
  INLINE_SUBAGENT_HINTS: true,
  SMART_HOVER_CONTEXT: true,
  COMMAND_PREDICTION_TERMINAL: true,
  RELEVANCE_BASED_ORDERING: true,

  // Fase 3: Workflow Orchestration
  PREDEFINED_WORKFLOWS: true,
  WORKFLOW_AGENT_INTEGRATION: true,
  WORKFLOW_EXECUTION_UI: true,
  CUSTOM_WORKFLOW_BUILDER: true,
  WORKFLOW_ANALYTICS: true,

  // Fase 4: Intelligence Deepening
  METRICS_DASHBOARD: true,
  META_LEARNING_INTEGRATION: true,
  USER_STYLE_LEARNING: true,
  PATTERN_DETECTION_ADVANCED: true,
  FEEDBACK_LOOP: true,
  PREDICTION_FEEDBACK_METRICS: true,

  // Fase 5: Voice & Accessibility
  VOICE_COMMANDS_INTEGRATION: true,
  VOICE_WORKFLOW_TRIGGERS: true,
  VOICE_FEEDBACK_VISUAL: true,
  KEYBOARD_SHORTCUTS_COMPLETE: false,
  ACCESSIBILITY_AUDIT: false,
} as const;

export type FeatureFlagKey = keyof typeof IDE_FEATURE_FLAGS;

export function isFeatureEnabled(flag: FeatureFlagKey): boolean {
  // Check environment variable first (for remote toggling)
  if (typeof window !== 'undefined') {
    const envValue = window.localStorage.getItem(`feature_${flag}`);
    if (envValue !== null) {
      return envValue === 'true';
    }
  }

  // Fall back to static config
  return IDE_FEATURE_FLAGS[flag];
}

export function setFeatureFlag(flag: FeatureFlagKey, enabled: boolean): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(`feature_${flag}`, String(enabled));
  }
}
