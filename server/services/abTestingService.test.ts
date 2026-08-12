/**
 * Unit Tests for A/B Testing Service
 * Tests experiment management, user assignment, and analytics
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import ABTestingService from './abTestingService';

// Mock dependencies
vi.mock('./supabaseClient');
vi.mock('./analytics');

describe('ABTestingService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Experiment Management', () => {
    it('should retrieve active experiments', async () => {
      const experiments = ABTestingService.getActiveExperiments();

      expect(Array.isArray(experiments)).toBe(true);
      experiments.forEach((exp: any) => {
        expect(exp.enabled).toBe(true);
      });
    });

    it('should get experiment by ID', async () => {
      const experimentId = 'signup_form_length';

      const experiment = ABTestingService.getExperimentById(experimentId);

      expect(experiment).toBeDefined();
      expect(experiment.id).toBe(experimentId);
    });
  });

  describe('User Assignment', () => {
    it('should assign user to experiment variant', async () => {
      const userId = 'test-user-id';
      const experimentId = 'signup_form_length';

      const assignment = await ABTestingService.assignUserToExperiment(userId, experimentId);

      expect(assignment).toBeDefined();
      expect(assignment.userId).toBe(userId);
      expect(assignment.experimentId).toBe(experimentId);
      expect(assignment.variantId).toBeDefined();
    });

    it('should return consistent assignment for same user', async () => {
      const userId = 'test-user-id';
      const experimentId = 'signup_form_length';

      const firstAssignment = await ABTestingService.assignUserToExperiment(userId, experimentId);
      const secondAssignment = await ABTestingService.assignUserToExperiment(userId, experimentId);

      expect(firstAssignment.variantId).toBe(secondAssignment.variantId);
    });

    it('should get user assignments', async () => {
      const userId = 'test-user-id';

      const assignments = await ABTestingService.getUserAssignments(userId);

      expect(Array.isArray(assignments)).toBe(true);
    });
  });

  describe('Event Tracking', () => {
    it('should track experiment events', async () => {
      const assignmentId = 'assignment-id';
      const eventType = 'click';
      const eventName = 'button_click';
      const metadata = { button_color: 'blue' };

      const event = await ABTestingService.trackExperimentEvent(assignmentId, eventType, eventName, metadata);

      expect(event).toBeDefined();
      expect(event.assignmentId).toBe(assignmentId);
      expect(event.eventType).toBe(eventType);
      expect(event.eventName).toBe(eventName);
      expect(event.metadata).toEqual(metadata);
    });
  });

  describe('Analytics and Reporting', () => {
    it('should calculate experiment results', async () => {
      const experimentId = 'signup_form_length';

      const results = await ABTestingService.calculateExperimentResults(experimentId);

      expect(results).toBeDefined();
      expect(results.experimentId).toBe(experimentId);
      expect(results.variantResults).toBeDefined();
    });
  });

  describe('Variant Configuration', () => {
    it('should get variant configuration', async () => {
      const experimentId = 'signup_form_length';
      const variantId = 'control';

      const config = ABTestingService.getVariantConfig(experimentId, variantId);

      expect(config).toBeDefined();
      expect(config.showCompanyName).toBe(true);
    });
  });

  describe('Default Experiments', () => {
    it('should have default experiments defined', () => {
      expect(ABTestingService.DEFAULT_EXPERIMENTS).toBeDefined();
      expect(Array.isArray(ABTestingService.DEFAULT_EXPERIMENTS)).toBe(true);
      expect(ABTestingService.DEFAULT_EXPERIMENTS.length).toBeGreaterThan(0);
    });
  });
});