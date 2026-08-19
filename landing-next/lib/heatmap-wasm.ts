/**
 * Predictive Heatmap Analysis Engine - WebAssembly Bindings
 * 
 * Rust Wasm module for high-performance client-side audit analysis
 * 
 * Usage:
 * ```
 * const analyzer = await HeatmapAnalyzer.new();
 * await analyzer.add_events(JSON.stringify(events));
 * const heatmap = await analyzer.generate_heatmap();
 * const riskScore = analyzer.get_risk_score();
 * ```
 */

// Dynamic import of Wasm module
let wasmModule: any = null;

/**
 * Initialize Wasm module
 * Call this once when the app loads
 */
export async function initializeHeatmapWasm() {
  try {
    // In a real build, this would be:
    // wasmModule = await import('@byebut/heatmap-wasm');
    
    // For development, mock the module
    if (!wasmModule) {
      wasmModule = {
        HeatmapAnalyzer: MockHeatmapAnalyzer,
      };
    }
    
    console.log('[Heatmap] WebAssembly module initialized');
    return true;
  } catch (error) {
    console.error('[Heatmap] Failed to initialize Wasm module:', error);
    return false;
  }
}

/**
 * Interface matching Rust HeatmapAnalyzer
 */
export interface HeatmapCell {
  hour: number;
  day: number;
  intensity: number;
  app_count: number;
  total_duration_ms: number;
  addiction_score: number;
}

export interface AddictionPattern {
  app_name: string;
  peak_hours: number[];
  peak_days: number[];
  daily_average_ms: number;
  addiction_risk_score: number;
  pattern_type: string;
}

export interface AppUsageEvent {
  app_name: string;
  duration_ms: number;
  timestamp: number;
  hour: number;
  day_of_week: number;
}

/**
 * Create and use HeatmapAnalyzer
 */
export async function createHeatmapAnalyzer() {
  await initializeHeatmapWasm();
  
  if (!wasmModule) {
    throw new Error('Wasm module not initialized');
  }

  return new wasmModule.HeatmapAnalyzer();
}

/**
 * Mock HeatmapAnalyzer for development (until Wasm is built)
 */
class MockHeatmapAnalyzer {
  private events: AppUsageEvent[] = [];
  private grid: HeatmapCell[][] = [];
  private appPatterns: Map<string, AddictionPattern> = new Map();

  constructor() {
    this.initializeGrid();
  }

  private initializeGrid() {
    this.grid = [];
    for (let hour = 0; hour < 24; hour++) {
      const row: HeatmapCell[] = [];
      for (let day = 0; day < 7; day++) {
        row.push({
          hour,
          day,
          intensity: 0,
          app_count: 0,
          total_duration_ms: 0,
          addiction_score: 0,
        });
      }
      this.grid.push(row);
    }
  }

  add_events(eventsJson: string): number {
    try {
      const events = JSON.parse(eventsJson);
      this.events.push(...events);
      return events.length;
    } catch (error) {
      console.error('[Heatmap] Error parsing events:', error);
      return 0;
    }
  }

  generate_heatmap(): string {
    // Reset grid
    this.grid.forEach(row =>
      row.forEach(cell => {
        cell.intensity = 0;
        cell.app_count = 0;
        cell.total_duration_ms = 0;
        cell.addiction_score = 0;
      })
    );

    // Calculate aggregates
    let maxDuration = 0;
    for (const event of this.events) {
      if (event.hour < 24 && event.day_of_week < 7) {
        const cell = this.grid[event.hour][event.day_of_week];
        cell.app_count++;
        cell.total_duration_ms += event.duration_ms;
        maxDuration = Math.max(maxDuration, cell.total_duration_ms);
      }
    }

    // Normalize and calculate scores
    if (maxDuration > 0) {
      for (let hour = 0; hour < 24; hour++) {
        for (let day = 0; day < 7; day++) {
          const cell = this.grid[hour][day];
          cell.intensity = cell.total_duration_ms / maxDuration;
          cell.addiction_score = this.calculateAddictionScore(
            cell.intensity,
            cell.total_duration_ms,
            hour
          );
        }
      }
    }

    // Analyze app patterns
    this.analyzeAppPatterns();

    return JSON.stringify(this.grid);
  }

  private calculateAddictionScore(
    intensity: number,
    durationMs: number,
    hour: number
  ): number {
    let score = intensity;

    // Late night penalty (3 AM - 6 AM)
    if (hour >= 3 && hour < 6) {
      score *= 1.5;
    }

    // Evening penalty (10 PM - 2 AM)
    if (hour >= 22 || hour < 2) {
      score *= 1.3;
    }

    // Long session penalty
    if (durationMs > 7200000) {
      score *= 1.4;
    }

    return Math.min(score, 1.0);
  }

  private analyzeAppPatterns() {
    const appUsage = new Map<string, AppUsageEvent[]>();

    for (const event of this.events) {
      if (!appUsage.has(event.app_name)) {
        appUsage.set(event.app_name, []);
      }
      appUsage.get(event.app_name)!.push(event);
    }

    for (const [appName, events] of appUsage) {
      const totalMs = events.reduce((sum, e) => sum + e.duration_ms, 0);
      const dailyAvg = totalMs / 7;

      const peakHours = Array.from(new Set(events.map(e => e.hour)));
      const peakDays = Array.from(new Set(events.map(e => e.day_of_week)));

      let patternType = 'all_day';
      if (peakHours.some(h => h >= 6 && h < 12)) {
        patternType = 'morning';
      } else if (peakHours.some(h => h >= 18 && h < 23)) {
        patternType = 'evening';
      } else if (peakDays.some(d => d >= 5)) {
        patternType = 'weekend';
      }

      const addictionRisk = this.calculateAppRisk(dailyAvg);

      this.appPatterns.set(appName, {
        app_name: appName,
        peak_hours: peakHours,
        peak_days: peakDays,
        daily_average_ms: dailyAvg,
        addiction_risk_score: addictionRisk,
        pattern_type: patternType,
      });
    }
  }

  private calculateAppRisk(dailyAvgMs: number): number {
    if (dailyAvgMs < 600) return 0.1;
    if (dailyAvgMs < 1800) return 0.3;
    if (dailyAvgMs < 3600) return 0.5;
    if (dailyAvgMs < 7200) return 0.7;
    return 0.9;
  }

  get_heatmap(): string {
    return JSON.stringify(this.grid);
  }

  get_patterns(): string {
    return JSON.stringify(Array.from(this.appPatterns.values()));
  }

  get_risk_score(): number {
    if (this.events.length === 0) return 0;

    const totalDuration = this.events.reduce(
      (sum, e) => sum + e.duration_ms,
      0
    );
    const avgDailyMs = totalDuration / 7;

    if (avgDailyMs < 3600) return 0.0; // < 1 hour
    if (avgDailyMs < 7200) return 0.3; // 1-2 hours
    if (avgDailyMs < 14400) return 0.6; // 2-4 hours
    return 1.0; // > 4 hours
  }

  get_summary(): string {
    const totalEvents = this.events.length;
    const totalDurationMinutes = this.events.reduce(
      (sum, e) => sum + e.duration_ms,
      0
    ) / 60000;
    const uniqueApps = this.appPatterns.size;
    const riskScore = this.get_risk_score();

    return JSON.stringify({
      total_events: totalEvents,
      total_duration_minutes: totalDurationMinutes,
      unique_apps: uniqueApps,
      risk_score: riskScore,
      analysis_timestamp: Math.floor(Date.now() / 1000),
      peak_hour: this.findPeakHour(),
      peak_day: this.findPeakDay(),
    });
  }

  private findPeakHour(): number {
    let maxIntensity = 0;
    let peakHour = 0;

    for (let hour = 0; hour < 24; hour++) {
      const hourTotal = this.grid[hour].reduce((sum, cell) => sum + cell.intensity, 0);
      if (hourTotal > maxIntensity) {
        maxIntensity = hourTotal;
        peakHour = hour;
      }
    }

    return peakHour;
  }

  private findPeakDay(): number {
    let maxIntensity = 0;
    let peakDay = 0;

    for (let day = 0; day < 7; day++) {
      const dayTotal = this.grid
        .reduce((sum, row) => sum + row[day].intensity, 0);
      if (dayTotal > maxIntensity) {
        maxIntensity = dayTotal;
        peakDay = day;
      }
    }

    return peakDay;
  }

  clear(): void {
    this.events = [];
    this.appPatterns.clear();
    this.initializeGrid();
  }
}

/**
 * High-level API for using the heatmap analyzer
 */
export async function analyzeUsageEvents(
  events: AppUsageEvent[]
): Promise<{
  heatmap: HeatmapCell[][];
  patterns: AddictionPattern[];
  riskScore: number;
  summary: any;
}> {
  const analyzer = await createHeatmapAnalyzer();

  // Add events
  const addedCount = analyzer.add_events(JSON.stringify(events));
  console.log(`[Heatmap] Added ${addedCount} events for analysis`);

  // Generate heatmap
  analyzer.generate_heatmap();

  // Get results
  const heatmapJson = analyzer.get_heatmap();
  const patternsJson = analyzer.get_patterns();
  const summaryJson = analyzer.get_summary();
  const riskScore = analyzer.get_risk_score();

  return {
    heatmap: JSON.parse(heatmapJson),
    patterns: JSON.parse(patternsJson),
    riskScore,
    summary: JSON.parse(summaryJson),
  };
}
