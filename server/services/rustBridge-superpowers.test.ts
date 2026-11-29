/**
 * Unit & Contract tests for RustSidecarBridge 5 Superpowers
 *
 * Verifies:
 * 1. Local AI Risk & Sentiment Evaluation
 * 2. Zero-Knowledge Military Crypto Envelope Verification
 * 3. Massive ESG Batch Processing & Merkle Certificates
 * 4. Automation Rule Engine & Idempotency Evaluation
 * 5. Rule Registration
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import {
  RustSidecarBridge,
  LocalAiEvaluation,
  EnvelopeValidationResult,
  BatchEsgResult,
  RuleEvaluationSummary,
} from './rustBridge.js';

vi.mock('axios');

describe('RustSidecarBridge - 5 Superpowers Contracts', () => {
  let bridge: RustSidecarBridge;
  let mockPost: ReturnType<typeof vi.fn>;
  let mockRequest: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPost = vi.fn();
    mockRequest = vi.fn();
    vi.mocked(axios.create).mockReturnValue({
      post: mockPost,
      get: vi.fn(),
      request: mockRequest,
      // El constructor registra un interceptor de wake-on-demand
      // (powerGovernor) cuando la URL mapea a un servicio gobernable.
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() },
      },
    } as any);

    bridge = new RustSidecarBridge('http://127.0.0.1:8080', {
      timeout: 2000,
      metricsEnabled: true,
      circuitBreakerEnabled: true,
    });
  });

  it('maps automation calls to existing Rust routes and rejects unknown functions', async () => {
    mockRequest.mockResolvedValueOnce({ data: { lessons: [] } });

    const lessons = await bridge.callRustFunction('get_lessons_learned', {
      failure_type: 'timeout',
    });

    expect(lessons).toEqual({ lessons: [] });
    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: '/api/v1/automation/lessons',
        params: { failure_type: 'timeout' },
      })
    );
    await expect(bridge.callRustFunction('arbitrary_function')).rejects.toThrow(
      'Unsupported Rust automation function'
    );
  });

  // --------------------------------------------------------------------------
  // SUPERPOWER 1: LOCAL AI
  // --------------------------------------------------------------------------
  it('Superpower 1: analyzeLocalAi posts to /api/ai/analyze-risk and returns structured evaluation', async () => {
    const mockAiResponse: LocalAiEvaluation = {
      text_length: 35,
      detected_language: 'es',
      sentiment_score: -0.85,
      sentiment_polarity: 'Negative',
      highest_severity: 'High',
      detected_risks: [
        {
          category: 'BullyingOrHarassment',
          severity: 'High',
          confidence: 0.9,
          trigger_pattern: 'fracasado',
          explanation: 'Hostile harassment detected',
        },
      ],
      recommended_action: 'AlertParentDiscreetly',
      processed_at: new Date().toISOString(),
      latency_micros: 230,
    };

    mockPost.mockResolvedValueOnce({ data: mockAiResponse });

    const result = await bridge.analyzeLocalAi('Sos un fracasado, nadie te quiere.', 'child-01');

    expect(mockPost).toHaveBeenCalledWith('/api/ai/analyze-risk', {
      text: 'Sos un fracasado, nadie te quiere.',
      user_id: 'child-01',
    });
    expect(result.highest_severity).toBe('High');
    expect(result.recommended_action).toBe('AlertParentDiscreetly');
    expect(result.detected_risks).toHaveLength(1);
    expect(result.latency_micros).toBeLessThan(1000);
  });

  // --------------------------------------------------------------------------
  // SUPERPOWER 2: ZERO-KNOWLEDGE CRYPTO ENVELOPE
  // --------------------------------------------------------------------------
  it('Superpower 2: verifyCryptoEnvelope posts to /api/crypto/verify-envelope with anti-replay envelope', async () => {
    const mockEnvelopeResult: EnvelopeValidationResult = {
      status: 'ValidAndVerified',
      envelope_id: 'env-uuid-1234',
      sender_device_id: 'parent-phone-01',
      recipient_device_id: 'child-tablet-02',
      verified_at: new Date().toISOString(),
      routing_token: 'route-token-abc-xyz',
    };

    mockPost.mockResolvedValueOnce({ data: mockEnvelopeResult });

    const envelope = {
      protocol_version: 1,
      envelope_id: 'env-uuid-1234',
      sender_device_id: 'parent-phone-01',
      recipient_device_id: 'child-tablet-02',
      timestamp: new Date().toISOString(),
      nonce: 'f1a2b3c4d5e6',
      encrypted_payload: 'QUJDREVGR0hJSktMTU5PUFE=',
      payload_sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      sender_signature: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
    };

    const result = await bridge.verifyCryptoEnvelope(envelope, 'pubkey-hex-abc');

    expect(mockPost).toHaveBeenCalledWith('/api/crypto/verify-envelope', {
      envelope,
      sender_public_key_hex: 'pubkey-hex-abc',
    });
    expect(result.status).toBe('ValidAndVerified');
    expect(result.routing_token).toBe('route-token-abc-xyz');
  });

  // --------------------------------------------------------------------------
  // SUPERPOWER 3: MASSIVE ESG BATCH PROCESSING & MERKLE AUDIT CERTIFICATE
  // --------------------------------------------------------------------------
  it('Superpower 3: processBatchEsg calculates savings and returns Merkle-sealed certificate', async () => {
    const mockBatchResult: BatchEsgResult = {
      batch_id: 'batch-999',
      events_processed: 2,
      total_kwh_avoided: 0.145,
      total_co2_saved_kg: 0.0406,
      equivalent_trees: 1,
      merkle_root: 'merkle-root-sha256-abcdef123456',
      certificate: {
        certificate_id: 'ESG-CERT-123',
        organization_id: 'ACME-CORP',
        issued_at: new Date().toISOString(),
        standard: 'GHG Protocol Scope 2 & 3',
        total_events_verified: 2,
        total_screen_hours_saved: 3.5,
        total_kwh_avoided: 0.145,
        verified_co2_kg: 0.0406,
        merkle_root: 'merkle-root-sha256-abcdef123456',
        cryptographic_seal: 'seal-sha256-xyz',
      },
    };

    mockPost.mockResolvedValueOnce({ data: mockBatchResult });

    const events = [
      {
        event_id: 'ev-1',
        user_id: 'usr-1',
        device_id: 'dev-1',
        device_type: 'Smartphone' as const,
        screen_time_reduced_minutes: 90,
        timestamp: new Date().toISOString(),
      },
      {
        event_id: 'ev-2',
        user_id: 'usr-2',
        device_id: 'dev-2',
        device_type: 'Laptop' as const,
        screen_time_reduced_minutes: 120,
        timestamp: new Date().toISOString(),
      },
    ];

    const result = await bridge.processBatchEsg('ACME-CORP', events, 'latam');

    expect(mockPost).toHaveBeenCalledWith('/api/co2/batch-process', {
      organization_id: 'ACME-CORP',
      events,
      region: 'latam',
    });
    expect(result.events_processed).toBe(2);
    expect(result.merkle_root).toBe('merkle-root-sha256-abcdef123456');
    expect(result.certificate.cryptographic_seal).toBe('seal-sha256-xyz');
  });

  // --------------------------------------------------------------------------
  // SUPERPOWER 5: AUTOMATION RULE ENGINE & IDEMPOTENCY
  // --------------------------------------------------------------------------
  it('Superpower 5: evaluateRuleEngine evaluates AST and tracks idempotency suppression', async () => {
    const mockSummary: RuleEvaluationSummary = {
      rules_evaluated: 5,
      rules_matched: 1,
      actions_triggered: [
        {
          BlockCategory: {
            category: 'Gaming',
            duration_minutes: 60,
          },
        },
      ],
      actions_suppressed_by_idempotency: 0,
      evaluation_micros: 85,
    };

    mockPost.mockResolvedValueOnce({ data: mockSummary });

    const ctx = {
      user_id: 'child-01',
      device_id: 'tablet-01',
      current_time: new Date().toISOString(),
      screen_time_minutes_today: 130,
      current_app_category: 'Gaming',
      ai_risk_severity: 0,
      co2_saved_grams: 35,
      habit_streak_days: 4,
    };

    const result = await bridge.evaluateRuleEngine(ctx);

    expect(mockPost).toHaveBeenCalledWith('/api/rules/evaluate', {
      context: ctx,
    });
    expect(result.rules_matched).toBe(1);
    expect(result.actions_triggered).toHaveLength(1);
    expect(result.actions_suppressed_by_idempotency).toBe(0);
  });

  it('Superpower 5: registerAutomationRule registers a new declarative AST rule', async () => {
    mockPost.mockResolvedValueOnce({
      data: { status: 'registered', rule_id: 'rule-bedtime-01' },
    });

    const rule = {
      id: 'rule-bedtime-01',
      name: 'Curfew at 22:00',
      enabled: true,
      condition: {
        Predicate: {
          field: 'CurrentHour',
          operator: 'GreaterThanOrEqual',
          value: 22,
        },
      },
      action: {
        ActivateCurfew: { strict_mode: true },
      },
      cooldown_seconds: 3600,
    };

    const result = await bridge.registerAutomationRule(rule);

    expect(mockPost).toHaveBeenCalledWith('/api/rules/register', { rule });
    expect(result.status).toBe('registered');
    expect(result.rule_id).toBe('rule-bedtime-01');
  });

  // --------------------------------------------------------------------------
  // AGENT VOICE & CHAT CONSOLE + TOKEN MONETIZATION
  // --------------------------------------------------------------------------
  it('Agent Console: sendAgentChat posts to /api/agent/chat and meters token savings', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        id: 'msg-test-1',
        role: 'Agent',
        content: 'Toque de queda configurado.',
        timestamp: new Date().toISOString(),
        metadata: {
          intent: 'CurfewManagement',
          token_metering: {
            prompt_tokens: 15,
            completion_tokens: 30,
            total_tokens: 45,
            tokens_saved_by_rust: 45,
            tier: 'consumer',
            rate_tokens_per_sec: 1500,
            estimated_cost_usd: 0,
            estimated_savings_usd: 0.0009,
            savings_percentage: 100,
            engine_source: 'byebut-rust-local-v1',
          },
        },
      },
    });

    const response = await bridge.sendAgentChat('Configurar toque de queda', 'consumer');

    expect(mockPost).toHaveBeenCalledWith('/api/agent/chat', {
      message: 'Configurar toque de queda',
      user_tier: 'consumer',
      session_id: undefined,
      audio_seconds: undefined,
    });
    expect(response.role).toBe('Agent');
    expect(response.metadata?.token_metering?.tier).toBe('consumer');
    expect(response.metadata?.token_metering?.rate_tokens_per_sec).toBe(1500);
    expect(response.metadata?.token_metering?.tokens_saved_by_rust).toBe(45);
  });
});
