/**
 * AI/ML Routes - Advanced Analytics & Personalization
 *
 * Endpoints:
 * - GET /api/aiml/churn/predict/:userId - Predict churn for user
 * - GET /api/aiml/churn/model - Get churn prediction model info
 * - GET /api/aiml/segments - Get user segments
 * - GET /api/aiml/personalization/:userId - Get personalization profile
 * - PUT /api/aiml/personalization/:userId - Update user preferences
 * - GET /api/aiml/recommendations/:userId - Get recommendations for user
 * - POST /api/aiml/recommendations/:userId - Get specific recommendation type
 */

import express from 'express';
import { aiMLService } from '../services/aiMLService.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);

// ─── Churn Prediction Endpoints ─────────────────────────────────────────────

/**
 * GET /api/aiml/churn/predict/:userId
 * Predict churn probability for a user
 */
router.get('/churn/predict/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const prediction = await aiMLService.predictChurn(userId);

    res.json({
      success: true,
      data: prediction,
    });
  } catch (error: any) {
    console.error('[AI/ML] Error predicting churn:', error);
    res.status(500).json({
      error: 'Failed to predict churn',
      message: error.message,
    });
  }
});

/**
 * GET /api/aiml/churn/model
 * Get churn prediction model information
 */
router.get('/churn/model', (req, res) => {
  try {
    const model = aiMLService.getChurnModel();

    res.json({
      success: true,
      data: model,
    });
  } catch (error: any) {
    console.error('[AI/ML] Error getting churn model:', error);
    res.status(500).json({
      error: 'Failed to get churn model',
      message: error.message,
    });
  }
});

// ─── User Segmentation Endpoints ────────────────────────────────────────────

/**
 * GET /api/aiml/segments
 * Get all user segments
 */
router.get('/segments', async (req, res) => {
  try {
    const segments = await aiMLService.segmentUsers();

    res.json({
      success: true,
      data: segments,
      count: segments.length,
    });
  } catch (error: any) {
    console.error('[AI/ML] Error getting segments:', error);
    res.status(500).json({
      error: 'Failed to get segments',
      message: error.message,
    });
  }
});

// ─── Personalization Endpoints ─────────────────────────────────────────────

/**
 * GET /api/aiml/personalization/:userId
 * Get personalization profile for user
 */
router.get('/personalization/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const profile = await aiMLService.getPersonalizationProfile(userId);

    res.json({
      success: true,
      data: profile,
    });
  } catch (error: any) {
    console.error('[AI/ML] Error getting personalization profile:', error);
    res.status(500).json({
      error: 'Failed to get personalization profile',
      message: error.message,
    });
  }
});

/**
 * PUT /api/aiml/personalization/:userId
 * Update user preferences
 */
router.put('/personalization/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const preferences = req.body;

    const result = await aiMLService.updatePreferences(userId, preferences);

    res.json({
      success: true,
      data: result,
      message: 'Preferences updated successfully',
    });
  } catch (error: any) {
    console.error('[AI/ML] Error updating preferences:', error);
    res.status(500).json({
      error: 'Failed to update preferences',
      message: error.message,
    });
  }
});

// ─── Recommendation Endpoints ───────────────────────────────────────────────

/**
 * GET /api/aiml/recommendations/:userId
 * Get recommendations for user (default: feature recommendations)
 */
router.get('/recommendations/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { type = 'feature' } = req.query;

    const recommendations = await aiMLService.getRecommendations(
      userId,
      type as 'feature' | 'content' | 'upgrade' | 'retention'
    );

    res.json({
      success: true,
      data: recommendations,
    });
  } catch (error: any) {
    console.error('[AI/ML] Error getting recommendations:', error);
    res.status(500).json({
      error: 'Failed to get recommendations',
      message: error.message,
    });
  }
});

/**
 * POST /api/aiml/recommendations/:userId
 * Get specific recommendation type for user
 */
router.post('/recommendations/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { type = 'feature' } = req.body;

    const recommendations = await aiMLService.getRecommendations(
      userId,
      type as 'feature' | 'content' | 'upgrade' | 'retention'
    );

    res.json({
      success: true,
      data: recommendations,
    });
  } catch (error: any) {
    console.error('[AI/ML] Error getting recommendations:', error);
    res.status(500).json({
      error: 'Failed to get recommendations',
      message: error.message,
    });
  }
});

export default router;
