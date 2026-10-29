/**
 * Auto-Learning System Service
 * Detects errors in energy discovery, analyzes patterns,
 * and generates improvement suggestions for code/algorithms
 */

import { pool } from './dbPool.js';
import logger from './logger.js';
import { blockchainAuditService } from './blockchainAuditService.js';
import { z } from 'zod';

// ============ TYPES & SCHEMAS ============

export const ErrorPatternSchema = z.object({
  id: z.string().uuid(),
  error_type: z.enum([
    'physics_simulation_error',
    'molecular_analysis_error',
    'energy_conversion_error',
    'prediction_error',
    'market_resolution_error',
  ]),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  first_occurrence: z.date(),
  last_occurrence: z.date(),
  occurrence_count: z.number().int().min(1),
  affected_modules: z.array(z.string()),
  root_cause_hypothesis: z.string().optional(),
  suggested_fix: z.string().optional(),
  status: z.enum(['open', 'investigating', 'fixed', 'wontfix']),
});

export const LearningFeedbackSchema = z.object({
  id: z.string().uuid(),
  error_pattern_id: z.string().uuid(),
  feedback_type: z.enum(['code_suggestion', 'parameter_adjustment', 'algorithm_change']),
  content: z.string(),
  confidence_score: z.number().min(0).max(1),
  validation_result: z.enum(['pending', 'validated', 'rejected']).optional(),
  created_at: z.date(),
});

export type ErrorPattern = z.infer<typeof ErrorPatternSchema>;
export type LearningFeedback = z.infer<typeof LearningFeedbackSchema>;

interface SystemMetrics {
  error_rate: number;
  mean_time_to_resolution: number;
  auto_fix_success_rate: number;
  learning_loops_completed: number;
}

// ============ AUTO-LEARNING SERVICE ============

class AutoLearningService {
  private errorPatterns = new Map<string, ErrorPattern>();
  private learningHistory: LearningFeedback[] = [];
  private readonly ERROR_THRESHOLD = 5; // Trigger investigation after N occurrences

  /**
   * Detect and log an error
   */
  async detectError(
    errorType: ErrorPattern['error_type'],
    severity: ErrorPattern['severity'],
    affectedModules: string[],
    errorDetails: Record<string, unknown>,
    userId: string
  ): Promise<ErrorPattern | null> {
    try {
      // Check if this error pattern already exists
      const existingPattern = await this.findSimilarErrorPattern(errorType, affectedModules);

      if (existingPattern) {
        // Increment occurrence count
        return await this.updateErrorPattern(existingPattern.id, severity, errorDetails);
      } else {
        // Create new pattern
        return await this.createErrorPattern(
          errorType,
          severity,
          affectedModules,
          errorDetails,
          userId
        );
      }
    } catch (error) {
      logger.error('Failed to detect error', { error, errorType });
      return null;
    }
  }

  /**
   * Analyze error patterns and generate suggestions
   */
  async analyzeErrorPatterns(): Promise<LearningFeedback[]> {
    try {
      // Get all open error patterns
      const query = `
        SELECT * FROM error_patterns 
        WHERE status IN ('open', 'investigating') 
        ORDER BY occurrence_count DESC 
        LIMIT 10;
      `;

      const result = await pool.query(query);
      const patterns = result.rows;

      const suggestions: LearningFeedback[] = [];

      for (const pattern of patterns) {
        if (pattern.occurrence_count >= this.ERROR_THRESHOLD) {
          // Analyze this pattern
          const rootCauseAnalysis = await this.analyzeRootCause(pattern);
          const suggestion = await this.generateSuggestion(pattern, rootCauseAnalysis);

          suggestions.push(suggestion);

          // Log this analysis to audit trail
          await blockchainAuditService.logEvent(
            'energy_source_discovered', // Reuse event type for pattern analysis
            'system',
            pattern.id,
            {
              analysis_type: 'error_pattern',
              pattern_id: pattern.id,
              suggestion: suggestion,
            }
          );
        }
      }

      return suggestions;
    } catch (error) {
      logger.error('Failed to analyze error patterns', { error });
      throw error;
    }
  }

  /**
   * Get learning feedback for a user
   */
  async getLearningFeedback(userId: string, limit: number = 20): Promise<LearningFeedback[]> {
    try {
      const query = `
        SELECT lf.* FROM learning_feedback lf
        JOIN error_patterns ep ON lf.error_pattern_id = ep.id
        WHERE ep.created_by = $1
        ORDER BY lf.created_at DESC
        LIMIT $2;
      `;

      const result = await pool.query(query, [userId, limit]);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get learning feedback', { error, userId });
      throw error;
    }
  }

  /**
   * Apply a suggestion (auto-fix)
   */
  async applySuggestion(feedbackId: string, approved: boolean): Promise<boolean> {
    try {
      if (!approved) {
        logger.info(`Suggestion rejected: ${feedbackId}`);
        return false;
      }

      // Get feedback
      const feedbackQuery = `SELECT * FROM learning_feedback WHERE id = $1;`;
      const feedbackResult = await pool.query(feedbackQuery, [feedbackId]);
      const feedback = feedbackResult.rows[0];

      if (!feedback) {
        throw new Error(`Feedback not found: ${feedbackId}`);
      }

      // Get pattern
      const patternQuery = `SELECT * FROM error_patterns WHERE id = $1;`;
      const patternResult = await pool.query(patternQuery, [feedback.error_pattern_id]);
      const pattern = patternResult.rows[0];

      // Apply fix based on type
      let applied = false;
      switch (feedback.feedback_type) {
        case 'code_suggestion':
          applied = await this.applyCodeSuggestion(pattern, feedback.content);
          break;
        case 'parameter_adjustment':
          applied = await this.applyParameterAdjustment(pattern, feedback.content);
          break;
        case 'algorithm_change':
          applied = await this.applyAlgorithmChange(pattern, feedback.content);
          break;
      }

      if (applied) {
        // Update pattern status
        const updateQuery = `UPDATE error_patterns SET status = 'fixed' WHERE id = $1;`;
        await pool.query(updateQuery, [pattern.id]);

        // Update feedback
        const updateFeedbackQuery = `UPDATE learning_feedback SET validation_result = 'validated' WHERE id = $1;`;
        await pool.query(updateFeedbackQuery, [feedbackId]);

        logger.info(`Suggestion applied: ${feedbackId}`, { pattern_id: pattern.id });
      }

      return applied;
    } catch (error) {
      logger.error('Failed to apply suggestion', { error, feedbackId });
      throw error;
    }
  }

  /**
   * Get system learning metrics
   */
  async getSystemMetrics(): Promise<SystemMetrics> {
    try {
      // Calculate error rate
      const errorQuery = `
        SELECT 
          COUNT(*) as total_errors,
          SUM(occurrence_count) as total_occurrences
        FROM error_patterns;
      `;
      const errorResult = await pool.query(errorQuery);
      const { total_errors, total_occurrences } = errorResult.rows[0];

      // Calculate MTTR (mean time to resolution)
      const mttrQuery = `
        SELECT 
          AVG(EXTRACT(EPOCH FROM (fixed_at - first_occurrence))/3600) as mttr_hours
        FROM error_patterns
        WHERE status = 'fixed' AND fixed_at IS NOT NULL;
      `;
      const mttrResult = await pool.query(mttrQuery);
      const mean_time_to_resolution = mttrResult.rows[0]?.mttr_hours || 0;

      // Calculate auto-fix success rate
      const fixQuery = `
        SELECT 
          COUNT(CASE WHEN validation_result = 'validated' THEN 1 END) as successful,
          COUNT(*) as total
        FROM learning_feedback;
      `;
      const fixResult = await pool.query(fixQuery);
      const { successful = 0, total = 1 } = fixResult.rows[0];
      const auto_fix_success_rate = (successful / total) * 100;

      // Count completed learning loops
      const loopsQuery = `SELECT COUNT(*) as loops FROM learning_loops;`;
      const loopsResult = await pool.query(loopsQuery);
      const learning_loops_completed = parseInt(loopsResult.rows[0]?.loops || 0);

      // Error rate (errors per 1000 operations)
      const error_rate = ((total_occurrences || 0) / 1000) * 100;

      return {
        error_rate,
        mean_time_to_resolution,
        auto_fix_success_rate,
        learning_loops_completed,
      };
    } catch (error) {
      logger.error('Failed to get system metrics', { error });
      throw error;
    }
  }

  /**
   * Trigger a learning loop (periodic analysis & suggestion generation)
   */
  async triggerLearningLoop(): Promise<{
    patterns_analyzed: number;
    suggestions_generated: number;
    fixes_applied: number;
  }> {
    try {
      const startTime = Date.now();

      // 1. Analyze patterns
      const suggestions = await this.analyzeErrorPatterns();

      // 2. Store learning loop record
      const loopQuery = `
        INSERT INTO learning_loops (triggered_at, patterns_analyzed, suggestions_generated)
        VALUES (NOW(), $1, $2)
        RETURNING *;
      `;
      await pool.query(loopQuery, [this.errorPatterns.size, suggestions.length]);

      // 3. Auto-apply high-confidence suggestions
      let fixes_applied = 0;
      for (const suggestion of suggestions) {
        if (suggestion.confidence_score > 0.8) {
          const applied = await this.applySuggestion(suggestion.id, true);
          if (applied) fixes_applied++;
        }
      }

      const duration = Date.now() - startTime;
      logger.info(`Learning loop completed`, {
        duration_ms: duration,
        patterns_analyzed: this.errorPatterns.size,
        suggestions_generated: suggestions.length,
        fixes_applied,
      });

      return {
        patterns_analyzed: this.errorPatterns.size,
        suggestions_generated: suggestions.length,
        fixes_applied,
      };
    } catch (error) {
      logger.error('Failed to trigger learning loop', { error });
      throw error;
    }
  }

  // ============ PRIVATE METHODS ============

  private async findSimilarErrorPattern(
    errorType: ErrorPattern['error_type'],
    affectedModules: string[]
  ): Promise<ErrorPattern | null> {
    try {
      const query = `
        SELECT * FROM error_patterns 
        WHERE error_type = $1 
        AND affected_modules && $2::text[]
        LIMIT 1;
      `;

      const result = await pool.query(query, [errorType, affectedModules]);
      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
      logger.error('Failed to find similar error pattern', { error });
      return null;
    }
  }

  private async createErrorPattern(
    errorType: ErrorPattern['error_type'],
    severity: ErrorPattern['severity'],
    affectedModules: string[],
    errorDetails: Record<string, unknown>,
    userId: string
  ): Promise<ErrorPattern> {
    const query = `
      INSERT INTO error_patterns 
      (error_type, severity, affected_modules, occurrence_count, status, first_occurrence, last_occurrence, created_by)
      VALUES ($1, $2, $3, 1, 'open', NOW(), NOW(), $4)
      RETURNING *;
    `;

    const result = await pool.query(query, [errorType, severity, affectedModules, userId]);
    return result.rows[0];
  }

  private async updateErrorPattern(
    patternId: string,
    severity: ErrorPattern['severity'],
    errorDetails: Record<string, unknown>
  ): Promise<ErrorPattern> {
    const query = `
      UPDATE error_patterns 
      SET occurrence_count = occurrence_count + 1, 
          last_occurrence = NOW(),
          severity = CASE WHEN $2::text = 'critical' THEN 'critical' ELSE severity END
      WHERE id = $1
      RETURNING *;
    `;

    const result = await pool.query(query, [patternId, severity]);
    return result.rows[0];
  }

  private async analyzeRootCause(pattern: ErrorPattern): Promise<string> {
    // Simplified analysis: look at error frequency and modules
    if (pattern.occurrence_count > 20) {
      return `High frequency error in modules: ${pattern.affected_modules.join(', ')}. Likely systematic issue.`;
    } else if (pattern.severity === 'critical') {
      return `Critical error pattern. Immediate investigation required.`;
    } else {
      return `Recurring issue in ${pattern.affected_modules[0] || 'unknown module'}. May indicate design flaw.`;
    }
  }

  private async generateSuggestion(
    pattern: ErrorPattern,
    rootCauseAnalysis: string
  ): Promise<LearningFeedback> {
    // Generate suggestion based on error type
    let suggestion = '';
    let feedbackType: LearningFeedback['feedback_type'] = 'code_suggestion';
    let confidenceScore = 0.6;

    switch (pattern.error_type) {
      case 'physics_simulation_error':
        suggestion = `Review physics model parameters. Increase iteration count or adjust damping factors.`;
        feedbackType = 'parameter_adjustment';
        confidenceScore = 0.7;
        break;
      case 'molecular_analysis_error':
        suggestion = `Enhance molecular binding energy calculations. Add hydrogen bonding considerations.`;
        feedbackType = 'algorithm_change';
        confidenceScore = 0.65;
        break;
      case 'energy_conversion_error':
        suggestion = `Verify energy unit conversions. Check voltage/current measurement calibration.`;
        feedbackType = 'code_suggestion';
        confidenceScore = 0.75;
        break;
      case 'prediction_error':
        suggestion = `Recalibrate prediction model. Consider market volatility as additional feature.`;
        feedbackType = 'algorithm_change';
        confidenceScore = 0.55;
        break;
      default:
        suggestion = `Review error logs and affected modules. Consider refactoring critical paths.`;
        confidenceScore = 0.5;
    }

    const query = `
      INSERT INTO learning_feedback 
      (error_pattern_id, feedback_type, content, confidence_score, validation_result, created_at)
      VALUES ($1, $2, $3, $4, 'pending', NOW())
      RETURNING *;
    `;

    const result = await pool.query(query, [pattern.id, feedbackType, suggestion, confidenceScore]);
    return result.rows[0];
  }

  private async applyCodeSuggestion(pattern: ErrorPattern, suggestion: string): Promise<boolean> {
    logger.info(`Would apply code suggestion for pattern ${pattern.id}: ${suggestion}`);
    // In production, this would trigger code generation via Rust agent
    return true;
  }

  private async applyParameterAdjustment(
    pattern: ErrorPattern,
    adjustment: string
  ): Promise<boolean> {
    logger.info(`Would apply parameter adjustment for pattern ${pattern.id}: ${adjustment}`);
    // In production, update configuration/parameters
    return true;
  }

  private async applyAlgorithmChange(pattern: ErrorPattern, change: string): Promise<boolean> {
    logger.info(`Would apply algorithm change for pattern ${pattern.id}: ${change}`);
    // In production, this would trigger algorithm refactoring
    return true;
  }
}

export const autoLearningService = new AutoLearningService();
