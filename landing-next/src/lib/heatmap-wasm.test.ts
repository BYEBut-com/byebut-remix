/**
 * Tests for Rust Wasm Heatmap Module
 *
 * Tests cover:
 * - HeatmapAnalyzer creation and initialization
 * - Event processing and batch operations
 * - Heatmap generation and normalization
 * - Risk score calculations
 * - Pattern detection
 * - Mock implementation compliance
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  createHeatmapAnalyzer,
  analyzeUsageEvents,
  AppUsageEvent,
  HeatmapCell,
} from './heatmap-wasm';

describe('HeatmapAnalyzer', () => {
  describe('Initialization', () => {
    it('should create a new analyzer instance', async () => {
      const analyzer = await createHeatmapAnalyzer();
      expect(analyzer).toBeDefined();
    });

    it('should initialize with empty events', async () => {
      const analyzer = await createHeatmapAnalyzer();
      const summary = JSON.parse(analyzer.get_summary());
      expect(summary.total_events).toBe(0);
      expect(summary.total_duration_minutes).toBe(0);
      expect(summary.unique_apps).toBe(0);
    });

    it('should return 0 risk score for empty analyzer', async () => {
      const analyzer = await createHeatmapAnalyzer();
      const riskScore = analyzer.get_risk_score();
      expect(riskScore).toBe(0);
    });
  });

  describe('Event Processing', () => {
    let analyzer: any;

    beforeEach(async () => {
      analyzer = await createHeatmapAnalyzer();
    });

    it('should add single event', () => {
      const events: AppUsageEvent[] = [
        {
          app_name: 'Instagram',
          duration_ms: 300000, // 5 minutes
          timestamp: Math.floor(Date.now() / 1000),
          hour: 14,
          day_of_week: 2,
        },
      ];

      const count = analyzer.add_events(JSON.stringify(events));
      expect(count).toBe(1);
    });

    it('should add batch of events', () => {
      const events: AppUsageEvent[] = [];
      for (let i = 0; i < 100; i++) {
        events.push({
          app_name: i % 2 === 0 ? 'Instagram' : 'TikTok',
          duration_ms: Math.random() * 3600000,
          timestamp: Math.floor(Date.now() / 1000) - i * 3600,
          hour: i % 24,
          day_of_week: i % 7,
        });
      }

      const count = analyzer.add_events(JSON.stringify(events));
      expect(count).toBe(100);
    });

    it('should handle invalid JSON gracefully', () => {
      const count = analyzer.add_events('invalid json');
      expect(count).toBe(0);
    });
  });

  describe('Heatmap Generation', () => {
    it('should generate heatmap from events', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = [
        {
          app_name: 'Instagram',
          duration_ms: 600000,
          timestamp: Math.floor(Date.now() / 1000),
          hour: 10,
          day_of_week: 2,
        },
        {
          app_name: 'Instagram',
          duration_ms: 900000,
          timestamp: Math.floor(Date.now() / 1000) - 3600,
          hour: 10,
          day_of_week: 2,
        },
        {
          app_name: 'TikTok',
          duration_ms: 300000,
          timestamp: Math.floor(Date.now() / 1000) - 7200,
          hour: 15,
          day_of_week: 3,
        },
      ];

      analyzer.add_events(JSON.stringify(events));
      analyzer.generate_heatmap();

      const heatmapJson = analyzer.get_heatmap();
      const heatmap = JSON.parse(heatmapJson);

      expect(Array.isArray(heatmap)).toBe(true);
      expect(heatmap.length).toBe(24); // 24 hours
      expect(heatmap[0].length).toBe(7); // 7 days
    });

    it('should normalize intensity values between 0 and 1', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = Array(50)
        .fill(null)
        .map((_, i) => ({
          app_name: 'Instagram',
          duration_ms: (i + 1) * 100000,
          timestamp: Math.floor(Date.now() / 1000) - i * 3600,
          hour: i % 24,
          day_of_week: i % 7,
        }));

      analyzer.add_events(JSON.stringify(events));
      analyzer.generate_heatmap();

      const heatmap = JSON.parse(analyzer.get_heatmap());
      heatmap.forEach((row: HeatmapCell[]) => {
        row.forEach((cell: HeatmapCell) => {
          expect(cell.intensity).toBeGreaterThanOrEqual(0);
          expect(cell.intensity).toBeLessThanOrEqual(1);
          expect(cell.addiction_score).toBeGreaterThanOrEqual(0);
          expect(cell.addiction_score).toBeLessThanOrEqual(1);
        });
      });
    });
  });

  describe('Risk Score Calculation', () => {
    it('should return low risk for minimal usage', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = [
        {
          app_name: 'Instagram',
          duration_ms: 600000, // 10 minutes
          timestamp: Math.floor(Date.now() / 1000),
          hour: 14,
          day_of_week: 2,
        },
      ];

      analyzer.add_events(JSON.stringify(events));
      const riskScore = analyzer.get_risk_score();

      expect(riskScore).toBeLessThanOrEqual(0.3);
    });

    it('should return moderate risk for 1-2 hours daily', async () => {
      const analyzer = await createHeatmapAnalyzer();

      // Simulate 7 days of ~1.5 hours usage
      const events: AppUsageEvent[] = [];
      for (let day = 0; day < 7; day++) {
        events.push({
          app_name: 'Instagram',
          duration_ms: 90 * 60 * 1000, // 90 minutes
          timestamp: Math.floor(Date.now() / 1000) - day * 86400,
          hour: 18 + day,
          day_of_week: day,
        });
      }

      analyzer.add_events(JSON.stringify(events));
      const riskScore = analyzer.get_risk_score();

      expect(riskScore).toBeGreaterThan(0.2);
      expect(riskScore).toBeLessThan(0.7);
    });

    it('should return high risk for 2-4 hours daily', async () => {
      const analyzer = await createHeatmapAnalyzer();

      // Simulate 7 days of ~3 hours usage
      const events: AppUsageEvent[] = [];
      for (let day = 0; day < 7; day++) {
        events.push({
          app_name: 'TikTok',
          duration_ms: 3 * 60 * 60 * 1000, // 3 hours
          timestamp: Math.floor(Date.now() / 1000) - day * 86400,
          hour: (12 + day) % 24,
          day_of_week: day,
        });
      }

      analyzer.add_events(JSON.stringify(events));
      const riskScore = analyzer.get_risk_score();

      expect(riskScore).toBeGreaterThan(0.5);
      expect(riskScore).toBeLessThan(1.0);
    });

    it('should return critical risk for 4+ hours daily', async () => {
      const analyzer = await createHeatmapAnalyzer();

      // Simulate 7 days of 5+ hours usage
      const events: AppUsageEvent[] = [];
      for (let day = 0; day < 7; day++) {
        events.push({
          app_name: 'YouTube',
          duration_ms: 5 * 60 * 60 * 1000, // 5 hours
          timestamp: Math.floor(Date.now() / 1000) - day * 86400,
          hour: (8 + day) % 24,
          day_of_week: day,
        });
      }

      analyzer.add_events(JSON.stringify(events));
      const riskScore = analyzer.get_risk_score();

      expect(riskScore).toBe(1.0);
    });
  });

  describe('Pattern Detection', () => {
    it('should detect morning pattern', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = Array(14)
        .fill(null)
        .map((_, i) => ({
          app_name: 'Instagram',
          duration_ms: 300000,
          timestamp: Math.floor(Date.now() / 1000) - i * 43200,
          hour: 7 + Math.floor(i / 2), // Hours 7-13
          day_of_week: i % 7,
        }));

      analyzer.add_events(JSON.stringify(events));
      analyzer.generate_heatmap();

      const patterns = JSON.parse(analyzer.get_patterns());
      expect(patterns.length).toBeGreaterThan(0);

      const instagramPattern = patterns.find(
        (p: any) => p.app_name === 'Instagram'
      );
      expect(instagramPattern).toBeDefined();
      expect(instagramPattern.pattern_type).toBe('morning');
    });

    it('should detect evening pattern', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = Array(14)
        .fill(null)
        .map((_, i) => ({
          app_name: 'TikTok',
          duration_ms: 300000,
          timestamp: Math.floor(Date.now() / 1000) - i * 43200,
          hour: 19 + Math.floor(i / 2), // Hours 19-24
          day_of_week: i % 7,
        }));

      analyzer.add_events(JSON.stringify(events));
      analyzer.generate_heatmap();

      const patterns = JSON.parse(analyzer.get_patterns());
      const tiktokPattern = patterns.find((p: any) => p.app_name === 'TikTok');
      expect(tiktokPattern).toBeDefined();
      expect(tiktokPattern.pattern_type).toBe('evening');
    });

    it('should detect weekend pattern', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = [];
      // Saturday (5) and Sunday (6) usage
      for (let hour = 0; hour < 24; hour++) {
        events.push({
          app_name: 'Discord',
          duration_ms: 300000,
          timestamp: Math.floor(Date.now() / 1000),
          hour,
          day_of_week: 5,
        });
      }

      analyzer.add_events(JSON.stringify(events));
      analyzer.generate_heatmap();

      const patterns = JSON.parse(analyzer.get_patterns());
      const discordPattern = patterns.find((p: any) => p.app_name === 'Discord');
      expect(discordPattern).toBeDefined();
      expect(discordPattern.pattern_type).toBe('weekend');
    });
  });

  describe('Addiction Risk Calculation', () => {
    it('should assign low risk to casual usage', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = [
        {
          app_name: 'Email',
          duration_ms: 300000, // 5 minutes
          timestamp: Math.floor(Date.now() / 1000),
          hour: 12,
          day_of_week: 2,
        },
      ];

      analyzer.add_events(JSON.stringify(events));
      analyzer.generate_heatmap();

      const patterns = JSON.parse(analyzer.get_patterns());
      const emailPattern = patterns.find((p: any) => p.app_name === 'Email');
      expect(emailPattern.addiction_risk_score).toBeLessThan(0.3);
    });

    it('should assign high risk to excessive usage', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = [];
      for (let i = 0; i < 7; i++) {
        events.push({
          app_name: 'TikTok',
          duration_ms: 4 * 60 * 60 * 1000, // 4 hours per day
          timestamp: Math.floor(Date.now() / 1000) - i * 86400,
          hour: (14 + i) % 24,
          day_of_week: i % 7,
        });
      }

      analyzer.add_events(JSON.stringify(events));
      analyzer.generate_heatmap();

      const patterns = JSON.parse(analyzer.get_patterns());
      const tiktokPattern = patterns.find((p: any) => p.app_name === 'TikTok');
      expect(tiktokPattern.addiction_risk_score).toBeGreaterThan(0.7);
    });
  });

  describe('High-level API', () => {
    it('should analyze usage events end-to-end', async () => {
      const events: AppUsageEvent[] = Array(50)
        .fill(null)
        .map((_, i) => ({
          app_name: i % 3 === 0 ? 'Instagram' : i % 3 === 1 ? 'TikTok' : 'YouTube',
          duration_ms: (i + 1) * 100000,
          timestamp: Math.floor(Date.now() / 1000) - i * 3600,
          hour: i % 24,
          day_of_week: i % 7,
        }));

      const result = await analyzeUsageEvents(events);

      expect(result).toHaveProperty('heatmap');
      expect(result).toHaveProperty('patterns');
      expect(result).toHaveProperty('riskScore');
      expect(result).toHaveProperty('summary');

      expect(Array.isArray(result.heatmap)).toBe(true);
      expect(Array.isArray(result.patterns)).toBe(true);
      expect(typeof result.riskScore).toBe('number');
      expect(typeof result.summary).toBe('object');

      expect(result.summary.total_events).toBe(50);
      expect(result.summary.unique_apps).toBeGreaterThan(0);
    });
  });

  describe('Analyzer Cleanup', () => {
    it('should clear analyzer state', async () => {
      const analyzer = await createHeatmapAnalyzer();

      const events: AppUsageEvent[] = [
        {
          app_name: 'Instagram',
          duration_ms: 300000,
          timestamp: Math.floor(Date.now() / 1000),
          hour: 14,
          day_of_week: 2,
        },
      ];

      analyzer.add_events(JSON.stringify(events));
      let summary = JSON.parse(analyzer.get_summary());
      expect(summary.total_events).toBe(1);

      analyzer.clear();
      summary = JSON.parse(analyzer.get_summary());
      expect(summary.total_events).toBe(0);
    });
  });
});
