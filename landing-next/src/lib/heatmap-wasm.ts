// Functional heatmap-wasm implementation for ByeBut Remix

export interface AppUsageEvent {
  app_name: string;
  duration_ms: number;
  timestamp: number;
  hour: number;
  day_of_week: number;
  category?: string;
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

// Internal state for the analyzer instance
interface AnalyzerState {
  events: AppUsageEvent[];
  heatmap: HeatmapCell[][]; // 24 x 7 matrix
}

function createEmptyHeatmap(): HeatmapCell[][] {
  const heatmap: HeatmapCell[][] = [];
  for (let h = 0; h < 24; h++) {
    const row: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      row.push({ intensity: 0, addiction_score: 0, hour: h, day: d });
    }
    heatmap.push(row);
  }
  return heatmap;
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
  const state: AnalyzerState = {
    events: [],
    heatmap: createEmptyHeatmap(),
  };

  const add_events = (eventsJson: string) => {
    try {
      const parsed = JSON.parse(eventsJson);
      if (!Array.isArray(parsed)) return 0;
      state.events.push(...parsed);
      return parsed.length;
    } catch {
      return 0;
    }
  };

  const generate_heatmap = () => {
    // Reset heatmap
    state.heatmap = createEmptyHeatmap();
    // Accumulate durations per cell
    const maxIntensity = state.events.reduce((max, ev) => {
      const cell = state.heatmap[ev.hour]?.[ev.day_of_week];
      if (cell) {
        cell.intensity += ev.duration_ms;
        return Math.max(max, cell.intensity);
      }
      return max;
    }, 0);
    // Normalize intensities and compute addiction_score
    for (let h = 0; h < 24; h++) {
      for (let d = 0; d < 7; d++) {
        const cell = state.heatmap[h][d];
        if (maxIntensity > 0) {
          cell.intensity = Number((cell.intensity / maxIntensity).toFixed(3));
        }
        cell.addiction_score = cell.intensity;
      }
    }
  };

  const get_heatmap = () => JSON.stringify(state.heatmap);

  const get_patterns = () => {
    const appMap: Record<
      string,
      { total: number; morning: number; evening: number; weekend: number }
    > = {};
    for (const ev of state.events) {
      if (!appMap[ev.app_name]) {
        appMap[ev.app_name] = { total: 0, morning: 0, evening: 0, weekend: 0 };
      }
      const entry = appMap[ev.app_name];
      entry.total += ev.duration_ms;
      if (ev.hour >= 5 && ev.hour <= 11) entry.morning += ev.duration_ms;
      if (ev.hour >= 17 && ev.hour <= 23) entry.evening += ev.duration_ms;
      if (ev.day_of_week === 5 || ev.day_of_week === 6) entry.weekend += ev.duration_ms;
    }
    const patterns: HeatmapPattern[] = [];
    for (const [app, data] of Object.entries(appMap)) {
      let pattern_type = '';
      const { morning, evening, weekend, total } = data;
      if (morning >= evening && morning >= weekend) pattern_type = 'morning';
      else if (evening >= morning && evening >= weekend) pattern_type = 'evening';
      else if (weekend >= morning && weekend >= evening) pattern_type = 'weekend';
      const avgDailyMs = total / 7;
      let addiction_risk_score = 0.1;
      if (avgDailyMs >= 4 * 60 * 60 * 1000) addiction_risk_score = 1.0;
      else if (avgDailyMs >= 2 * 60 * 60 * 1000) addiction_risk_score = 0.75;
      else if (avgDailyMs >= 1 * 60 * 60 * 1000) addiction_risk_score = 0.5;
      else if (avgDailyMs >= 30 * 60 * 1000) addiction_risk_score = 0.25;
      patterns.push({ app_name: app, pattern_type, addiction_risk_score });
    }
    return JSON.stringify(patterns);
  };

  const get_risk_score = () => {
    const totalMs = state.events.reduce((sum, ev) => sum + ev.duration_ms, 0);
    const avgDailyMs = totalMs / 7;
    if (avgDailyMs >= 4 * 60 * 60 * 1000) return 1.0;
    if (avgDailyMs >= 2 * 60 * 60 * 1000) return 0.75;
    if (avgDailyMs >= 1 * 60 * 60 * 1000) return 0.5;
    if (avgDailyMs >= 30 * 60 * 1000) return 0.25;
    return 0.0;
  };

  const get_summary = () => {
    const total_events = state.events.length;
    const total_duration_minutes = Math.round(
      state.events.reduce((s, ev) => s + ev.duration_ms / 60000, 0)
    );
    const unique_apps = new Set(state.events.map((e) => e.app_name)).size;
    const hourTotals = new Array(24).fill(0);
    const dayTotals = new Array(7).fill(0);
    for (const ev of state.events) {
      if (ev.hour >= 0 && ev.hour < 24) hourTotals[ev.hour] += ev.duration_ms;
      if (ev.day_of_week >= 0 && ev.day_of_week < 7) dayTotals[ev.day_of_week] += ev.duration_ms;
    }
    const peak_hour = hourTotals.indexOf(Math.max(...hourTotals));
    const peak_day = dayTotals.indexOf(Math.max(...dayTotals));
    const summary: HeatmapSummary = {
      total_events,
      total_duration_minutes,
      unique_apps,
      peak_hour: peak_hour >= 0 ? peak_hour : 0,
      peak_day: peak_day >= 0 ? peak_day : 0,
    };
    return JSON.stringify(summary);
  };

  const clear = () => {
    state.events = [];
    state.heatmap = createEmptyHeatmap();
  };

  return {
    add_events,
    generate_heatmap,
    get_heatmap,
    get_patterns,
    get_risk_score,
    get_summary,
    clear,
  };
}

export async function analyzeUsageEvents(events: AppUsageEvent[]): Promise<HeatmapAnalysisResult> {
  const analyzer = await createHeatmapAnalyzer();
  analyzer.add_events(JSON.stringify(events));
  analyzer.generate_heatmap();
  const heatmap = JSON.parse(analyzer.get_heatmap()) as HeatmapCell[][];
  const patterns = JSON.parse(analyzer.get_patterns()) as HeatmapPattern[];
  const riskScore = analyzer.get_risk_score();
  const summary = JSON.parse(analyzer.get_summary()) as HeatmapSummary;
  return { heatmap, patterns, riskScore, summary };
}
