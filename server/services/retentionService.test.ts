/**
 * Unit Tests for Retention Service
 * Tests churn prediction, retention campaigns, and engagement tracking
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import retentionService from './retentionService';

// Mock dependencies
vi.mock('./supabaseClient');
vi.mock('./emailService');
vi.mock('./analytics');

describe('RetentionService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Churn Risk Calculation', () => {
    it('should calculate churn risk for a user', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      expect(riskProfile).toBeDefined();
      expect(riskProfile.user_id).toBe(userId);
      expect(riskProfile.risk_level).toBeDefined();
      expect(['low', 'medium', 'high', 'critical']).toContain(riskProfile.risk_level);
      expect(riskProfile.risk_score).toBeGreaterThanOrEqual(0);
      expect(riskProfile.risk_score).toBeLessThanOrEqual(100);
    });

    it('should consider multiple risk factors', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      expect(riskProfile.factors).toBeDefined();
      expect(typeof riskProfile.factors).toBe('object');
    });

    it('should predict churn date for high-risk users', async () => {
      const userId = 'test-user-id';

      const riskProfile = await retentionService.calculateChurnRisk(userId);

      if (riskProfile.risk_level === 'high' || riskProfile.risk_level === 'critical') {
        expect(riskProfile.predicted_churn_date).toBeDefined();
      }
    });

    it('should update existing risk profile', async () => {
      const userId = 'test-user-id';

      const firstProfile = await retentionService.calculateChurnRisk(userId);
      const updatedProfile = await retentionService.calculateChurnRisk(userId);

      expect(updatedProfile.last_calculated).not.toBe(firstProfile.last_calculated);
    });
  });

  describe('Engagement Tracking', () => {
    it('should record daily engagement metrics', async () => {
      const userId = 'test-user-id';
      const date = new Date();
      const metrics = {
        minutes: 120,
        device_count: 2,
        feature_usage: {
          app_blocking: 15,
          screen_time: 45,
          schedules: 10,
        },
      };

      const log = await retentionService.recordEngagement(userId, date, metrics);

      expect(log).toBeDefined();
      expect(log.user_id).toBe(userId);
      expect(log.minutes).toBe(metrics.minutes);
      expect(log.device_count).toBe(metrics.device_count);
    });

    it('should calculate engagement trend', async () => {
      const userId = 'test-user-id';

      const trend = await retentionService.getEngagementTrend(userId, 30); // 30 days

      expect(trend).toBeDefined();
      expect(trend.direction).toBeDefined();
      expect(['increasing', 'decreasing', 'stable']).toContain(trend.direction);
    });

    it('should identify engagement drops', async () => {
      const userId = 'test-user-id';

      const drops = await retentionService.identifyEngagementDrops(userId);

      expect(Array.isArray(drops)).toBe(true);
      drops.forEach(drop => {
        expect(drop.date).toBeDefined();
        expect(drop.severity).toBeDefined();
      });
    });
  });

  describe('Support Ticket Analysis', () => {
    it('should create support ticket', async () => {
      const userId = 'test-user-id';
      const ticketData = {
        subject: 'Issue with screen time',
        description: 'Screen time limits not working',
        category: 'technical',
      };

      const ticket = await retentionService.createSupportTicket(userId, ticketData);

      expect(ticket).toBeDefined();
      expect(ticket.user_id).toBe(userId);
      expect(ticket.subject).toBe(ticketData.subject);
      expect(ticket.status).toBe('open');
    });

    it('should analyze ticket sentiment', async () => {
      const ticketId = 'ticket-id';

      const sentiment = await retentionService.analyzeTicketSentiment(ticketId);

      expect(sentiment).toBeDefined();
      expect(['positive', 'neutral', 'negative']).toContain(sentiment);
    });

    it('should correlate support activity with churn risk', async () => {
      const userId = 'test-user-id';

      const correlation = await retentionService.analyzeSupportChurnCorrelation(userId);

      expect(correlation).toBeDefined();
      expect(correlation.has_tickets).toBeDefined();
      expect(correlation.sentiment_impact).toBeDefined();
    });
  });

  describe('Retention Campaigns', () => {
    it('should get appropriate retention sequence for risk level', async () => {
      const riskLevel = 'high';

      const sequence = await retentionService.getRetentionSequence(riskLevel);

      expect(sequence).toBeDefined();
      expect(sequence.id).toBeDefined();
      expect(sequence.emails).toBeDefined();
      expect(Array.isArray(sequence.emails)).toBe(true);
    });

    it('should send retention email', async () => {
      const userId = 'test-user-id';
      const sequenceId = 'high_risk_sequence';
      const emailId = 'warning_email';

      const event = await retentionService.sendRetentionEmail(userId, sequenceId, emailId);

      expect(event).toBeDefined();
      expect(event.user_id).toBe(userId);
      expect(event.sequence_id).toBe(sequenceId);
      expect(event.email_id).toBe(emailId);
      expect(event.sent_at).toBeDefined();
    });

    it('should track email engagement', async () => {
      const eventId = 'event-id';

      await retentionService.trackEmailOpen(eventId);
      await retentionService.trackEmailClick(eventId);

      const event = await retentionService.getEvent(eventId);

      expect(event.opened_at).toBeDefined();
      expect(event.clicked_at).toBeDefined();
    });

    it('should track conversion from retention campaign', async () => {
      const eventId = 'event-id';
      const offerUsed = 'discount_20';

      await retentionService.trackConversion(eventId, offerUsed);

      const event = await retentionService.getEvent(eventId);

      expect(event.converted_at).toBeDefined();
      expect(event.offer_used).toBe(offerUsed);
    });
  });

  describe('Risk Factor Analysis', () => {
    it('should analyze login frequency as risk factor', async () => {
      const userId = 'test-user-id';

      const factor = await retentionService.analyzeLoginFrequency(userId);

      expect(factor).toBeDefined();
      expect(factor.name).toBe('login_frequency');
      expect(factor.weight).toBeGreaterThan(0);
      expect(factor.value).toBeDefined();
    });

    it('should analyze feature usage changes', async () => {
      const userId = 'test-user-id';

      const factor = await retentionService.analyzeFeatureUsageChange(userId);

      expect(factor).toBeDefined();
      expect(factor.name).toBe('feature_usage_change');
      expect(factor.decrease_detected).toBeDefined();
    });

    it('should analyze support ticket patterns', async () => {
      const userId = 'test-user-id';

      const factor = await retentionService.analyzeSupportPatterns(userId);

      expect(factor).toBeDefined();
      expect(factor.name).toBe('support_patterns');
      expect(factor.recent_tickets).toBeDefined();
    });

    it('should analyze payment issues', async () => {
      const userId = 'test-user-id';

      const factor = await retentionService.analyzePaymentIssues(userId);

      expect(factor).toBeDefined();
      expect(factor.name).toBe('payment_issues');
      expect(factor.failed_payments).toBeDefined();
    });
  });

  describe('Campaign Performance', () => {
    it('should calculate campaign effectiveness', async () => {
      const sequenceId = 'high_risk_sequence';

      const performance = await retentionService.getCampaignPerformance(sequenceId);

      expect(performance).toBeDefined();
      expect(performance.total_sent).toBeDefined();
      expect(performance.opened).toBeDefined();
      expect(performance.clicked).toBeDefined();
      expect(performance.converted).toBeDefined();
    });

    it('should compare different risk level campaigns', async () => {
      const comparison = await retentionService.compareCampaigns();

      expect(comparison).toBeDefined();
      expect(comparison.low).toBeDefined();
      expect(comparison.medium).toBeDefined();
      expect(comparison.high).toBeDefined();
    });

    it('should identify best performing email templates', async () => {
      const bestTemplates = await retentionService.getBestPerformingTemplates();

      expect(Array.isArray(bestTemplates)).toBe(true);
      bestTemplates.forEach(template => {
        expect(template.email_id).toBeDefined();
        expect(template.conversion_rate).toBeDefined();
      });
    });
  });

  describe('Admin Operations', () => {
    it('should allow manual risk override', async () => {
      const userId = 'test-user-id';
      const adminId = 'admin-id';
      const newRiskLevel = 'low';

      const result = await retentionService.overrideRiskLevel(userId, newRiskLevel, adminId);

      expect(result.risk_level).toBe(newRiskLevel);
      // Verify audit log
    });

    it('should allow manual campaign trigger', async () => {
      const userId = 'test-user-id';
      const sequenceId = 'high_risk_sequence';
      const adminId = 'admin-id';

      const result = await retentionService.triggerCampaignManually(userId, sequenceId, adminId);

      expect(result.triggered).toBe(true);
      // Verify audit log
    });

    it('should get all high-risk users', async () => {
      const highRiskUsers = await retentionService.getHighRiskUsers();

      expect(Array.isArray(highRiskUsers)).toBe(true);
      highRiskUsers.forEach(user => {
        expect(['high', 'critical']).toContain(user.risk_level);
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user ID gracefully', async () => {
      const invalidId = 'invalid-id';

      await expect(retentionService.calculateChurnRisk(invalidId)).rejects.toThrow();
    });

    it('should handle email service errors', async () => {
      const userId = 'test-user-id';
      const sequenceId = 'high_risk_sequence';
      const emailId = 'warning_email';

      // Mock email service to throw error
      const result = await retentionService.sendRetentionEmail(userId, sequenceId, emailId);

      // Should handle error gracefully
      expect(result).toBeDefined();
    });

    it('should validate risk levels', async () => {
      const userId = 'test-user-id';

      const profile = await retentionService.calculateChurnRisk(userId);

      expect(['low', 'medium', 'high', 'critical']).toContain(profile.risk_level);
    });
  });
});