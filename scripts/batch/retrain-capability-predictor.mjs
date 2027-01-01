#!/usr/bin/env node

/**
 * Retrain Capability Predictor from UX Feedback Battery
 * 
 * Purpose: 
 * - Read UX feedback from battery (domain: studio_ux_feedback, file: studio_ux_feedback.jsonl)
 * - Correlate feedback ratings with capability predictions
 * - Calculate capability performance metrics (avg rating per capability)
 * - Send training data to ByeMind (:8092) for model retraining
 * - Save new predictor version for use in future prompts
 *
 * Usage:
 * - Manual: npm run batch:retrain-predictor
 * - Cron: runs nightly or on-demand via /admin/batch endpoints
 * 
 * Status: Draft (Phase 3)
 */

import fetch from 'node-fetch';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(import.meta.url);

const BATTERY_URL = process.env.BATTERY_URL || 'http://localhost:8087';
const BYEMIND_URL = process.env.BYEMIND_URL || 'http://localhost:8092';
const POSTGRES_URL = process.env.DATABASE_URL || 'postgres://localhost/byebut';

console.log('[Retrain] Starting capability predictor retraining...');
console.log(`[Retrain] Battery URL: ${BATTERY_URL}`);
console.log(`[Retrain] ByeMind URL: ${BYEMIND_URL}`);

// ============================================================================
// 1. FETCH FEEDBACK FROM BATTERY
// ============================================================================

async function fetchFeedbackFromBattery() {
  console.log('[Retrain] Fetching studio_ux_feedback.jsonl from battery...');
  
  try {
    const response = await fetch(`${BATTERY_URL}/api/v1/battery/file/studio_ux_feedback.jsonl`, {
      timeout: 10000,
    });
    
    if (!response.ok) {
      console.warn(`[Retrain] Battery file fetch returned ${response.status}`);
      return [];
    }
    
    const text = await response.text();
    const lines = text.split('\n').filter(l => l.trim());
    
    const feedbacks = lines.map((line, idx) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        console.warn(`[Retrain] Failed to parse line ${idx}: ${error}`);
        return null;
      }
    }).filter(Boolean);
    
    console.log(`[Retrain] Loaded ${feedbacks.length} feedback records from battery`);
    return feedbacks;
  } catch (error) {
    console.error('[Retrain] Battery fetch failed:', error);
    return [];
  }
}

// ============================================================================
// 2. LOAD APP METADATA FROM DATABASE
// ============================================================================

async function loadAppMetadataFromDatabase() {
  console.log('[Retrain] Loading app metadata from database...');
  
  // In production: query Supabase /generated_apps
  // For now: return mock data or empty (requires DB client setup)
  
  try {
    // This would normally use pg or supabase client
    // For this MVP, we'll skip DB fetching and rely on battery having app_id
    console.log('[Retrain] Database fetch skipped (requires DB client setup)');
    return new Map();
  } catch (error) {
    console.error('[Retrain] Database load failed:', error);
    return new Map();
  }
}

// ============================================================================
// 3. CORRELATE FEEDBACK WITH CAPABILITIES
// ============================================================================

function correlateCapabilitiesWithRatings(feedbacks) {
  console.log('[Retrain] Correlating capabilities with ratings...');
  
  const capabilityPerformance = {};
  const trainingData = [];
  
  for (const feedback of feedbacks) {
    if (!feedback.output || !feedback.output.app_id) {
      console.warn('[Retrain] Feedback missing app_id:', feedback);
      continue;
    }
    
    const rating = feedback.output.rating || 0;
    const category = feedback.output.category || 'other';
    const appId = feedback.output.app_id;
    
    // Track capability performance
    // In a full implementation, we'd fetch the app's capabilities from DB
    // For now, we aggregate by app_id and infer capability patterns
    
    if (!capabilityPerformance[appId]) {
      capabilityPerformance[appId] = {
        ratings: [],
        categories: [],
        avgRating: 0,
        count: 0,
      };
    }
    
    capabilityPerformance[appId].ratings.push(rating);
    capabilityPerformance[appId].categories.push(category);
    capabilityPerformance[appId].count += 1;
    capabilityPerformance[appId].avgRating = 
      capabilityPerformance[appId].ratings.reduce((a, b) => a + b, 0) / capabilityPerformance[appId].count;
    
    trainingData.push({
      app_id: appId,
      rating,
      category,
      text: feedback.output.feedback_text || null,
    });
  }
  
  console.log(`[Retrain] Analyzed ${Object.keys(capabilityPerformance).length} apps`);
  
  return { capabilityPerformance, trainingData };
}

// ============================================================================
// 4. SEND TRAINING DATA TO BYEMIND
// ============================================================================

async function sendTrainingDataToByeMind(trainingData, capabilityPerformance) {
  console.log('[Retrain] Sending training data to ByeMind...');
  
  try {
    const version = `predictor_v${Date.now()}`;
    
    const response = await fetch(`${BYEMIND_URL}/api/v1/retrain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000,
      body: JSON.stringify({
        domain: 'studio',
        training_data: trainingData,
        capability_performance: capabilityPerformance,
        version,
        timestamp: new Date().toISOString(),
      }),
    });
    
    if (!response.ok) {
      console.error(`[Retrain] ByeMind returned ${response.status}`);
      return null;
    }
    
    const result = await response.json();
    console.log('[Retrain] ByeMind training complete:', result);
    
    return {
      version,
      status: result.status,
      accuracy: result.accuracy,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[Retrain] ByeMind training failed:', error);
    return null;
  }
}

// ============================================================================
// 5. SAVE TRAINING RECORD
// ============================================================================

function saveTrainingRecord(result, trainingDataSize) {
  if (!result) return;
  
  const recordFile = join(__dirname, '../../.harness/trace/predictor-training.jsonl');
  
  const record = {
    version: result.version,
    status: result.status,
    accuracy: result.accuracy,
    training_samples: trainingDataSize,
    timestamp: result.timestamp,
  };
  
  try {
    const line = JSON.stringify(record) + '\n';
    writeFileSync(recordFile, line, { flag: 'a' });
    console.log(`[Retrain] Training record saved to ${recordFile}`);
  } catch (error) {
    console.error('[Retrain] Failed to save training record:', error);
  }
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  try {
    const feedbacks = await fetchFeedbackFromBattery();
    if (feedbacks.length === 0) {
      console.log('[Retrain] No feedback to process. Exiting.');
      process.exit(0);
    }
    
    const appMetadata = await loadAppMetadataFromDatabase();
    const { capabilityPerformance, trainingData } = correlateCapabilitiesWithRatings(feedbacks);
    
    console.log(`[Retrain] Training data ready: ${trainingData.length} samples`);
    console.log('[Retrain] Capability performance:', capabilityPerformance);
    
    const result = await sendTrainingDataToByeMind(trainingData, capabilityPerformance);
    
    if (result) {
      saveTrainingRecord(result, trainingData.length);
      console.log(`[Retrain] ✅ Retraining complete: ${result.version}`);
      process.exit(0);
    } else {
      console.error('[Retrain] ❌ Retraining failed');
      process.exit(1);
    }
  } catch (error) {
    console.error('[Retrain] FATAL ERROR:', error);
    process.exit(1);
  }
}

main();
