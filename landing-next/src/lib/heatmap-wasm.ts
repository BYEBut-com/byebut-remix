// Dummy module for heatmap-wasm to fix build errors
// This is a placeholder for the actual WASM module

export interface AppUsageEvent {
  app_name: string;
  duration_ms: number;
  timestamp: number;
  hour: number;
  day_of_week: number;
}

export interface HeatmapCell {
  intensity: number;
  addiction_score: number;
  hour: number;
  day: number;
}

export interface HeatmapPattern {
  app_name: string;
  pattern_type: string;
  addiction_risk_score: number;
}

export interface HeatmapSummary {
  total_events: number;
  total_duration_minutes: number;
  unique_apps: number;
  peak_hour: number;
  peak_day: number;
}

export interface HeatmapAnalysisResult {
  heatmap: HeatmapCell[][];
  patterns: HeatmapPattern[];
  riskScore: number;
  summary: HeatmapSummary;
}

export interface HeatmapAnalyzer {
  add_events: (eventsJson: string) => number;
  generate_heatmap: () => void;
  get_heatmap: () => string;
  get_patterns: () => string;
  get_risk_score: () => number;
  get_summary: () => string;
  clear: () => void;
}

export function initHeatmapWasm(): Promise<void> {
  return Promise.resolve();
}

export function generateHeatmap(data: any[]): any {
  return data;
}

export function cleanupHeatmap(): void {
  // Cleanup logic
}

export async function createHeatmapAnalyzer(): Promise<HeatmapAnalyzer> {
  return {
    add_events: (eventsJson: string) => {
      try {
        const events = JSON.parse(eventsJson);
        return Array.isArray(events) ? events.length : 0;
      } catch {
        return 0;
      }
    },
    generate_heatmap: () => {},
    get_heatmap: () => JSON.stringify([]),
    get_patterns: () => JSON.stringify([]),
    get_risk_score: () => 0,
    get_summary: () => JSON.stringify({
      total_events: 0,
      total_duration_minutes: 0,
      unique_apps: 0,
      peak_hour: 0,
      peak_day: 0
    }),
    clear: () => {}
  };
}

export async function analyzeUsageEvents(events: AppUsageEvent[]): Promise<HeatmapAnalysisResult> {
  return {
    heatmap: [],
    patterns: [],
    riskScore: 0,
    summary: {
      total_events: events.length,
      total_duration_minutes: 0,
      unique_apps: 0,
      peak_hour: 0,
      peak_day: 0
    }
  };
}
