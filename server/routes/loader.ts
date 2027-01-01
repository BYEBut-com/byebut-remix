import { Express, Router, Request, Response, NextFunction } from 'express';
import {
  authRateLimiter,
  organizationRateLimiter,
  userRateLimiter,
  webhookRateLimiter,
} from '../middleware/rateLimiter.js';
import { extractJWT, authenticateUser, optionalAuth, requireAdmin } from '../middleware/auth.js';
import { installSidecarAxiosInterceptor } from '../services/sidecarAuth.js';

import authRoutes from './auth.js';
import signupRoutes from './signup.js';
import kycRoutes from './kyc.js';
import relayRoutes from './relay.js';
import co2Routes from './co2.js';
import carbonRoutes from './carbon.js';
import carbonOrgRoutes from './carbonOrg.js';
import carbonLogRoutes from './carbon-log.js';
import carbonDemoRoutes from './carbonDemo.js';
import agentRoutes from './agent.js';
import agentLearningRoutes from './agent_learning.js';
import organizationRoutes from './organizations.js';
import organizationPeopleRoutes from './organizationPeople.js';
// import deviceRoutes from './devices.js'; // UNUSED - use devicesUnifiedRoutes instead
import devicesUnifiedRoutes from './devices-unified.js';
import challengeRoutes from './challenges.js';
import sponsoredChallengesRoutes from './sponsoredChallenges.js';
import habitRoutes from './habits.js';
import rewardRoutes from './rewards.js';
import messageRoutes from './messages.js';
import questRoutes from './quests.js';
import medalRoutes from './medals.js';
import stateRoutes from './state.js';
import paymentRoutes from './payments.js';
import dlocalRoutes from './dlocal.js';
import swarmRoutes from './swarm.js';
import curfewRoutes from './curfew.js';
import consentRoutes from './consent.js';
import meRoutes from './me.js';
import leaderboardRoutes from './leaderboard.js';
import webhookRoutes from './webhooks.js';
import monitoringRoutes from './monitoring.js';
import uiOptimizationRoutes from './uiOptimization.js';
import uptimeRoutes from './uptime.js';
import complianceMetricsRoutes from './complianceMetrics.js';
import notificationsRoutes from './notifications.js';
import childDevicesRoutes from './childDevices.js';
import performanceRoutes from './performance.js';
import schedulesRoutes from './schedules.js';
import oauthRoutes from './oauth.js';
import model3dRoutes from './model3d-generation.js';
import validationRoutes from './validation.js';
import reportsRoutes from './reports.js';
import esgUnifiedRoutes from './esg_unified.js';
import adsRoutes from './ads.js';
import ssoRoutes from './sso.js';
import enterpriseSSORoutes from './enterpriseSSO.js';
import carbonCreditsRoutes from './carbonCredits.js';
import downloadRoutes from './downloads.js';
import tamperingRoutes from './tampering.js';
import deviceAgentRoutes from './deviceAgent.js';
import schoolsRoutes from './schools.js';
import whiteLabelRoutes from './whiteLabel.js';
import analyticsRoutes from './analytics.js';
import dashboardAnalyticsRoutes from './dashboardAnalytics.js';
import enterpriseMetricsRoutes from './enterpriseMetrics.js';
import verificationRoutes from './verification.js';
import dataOperationsRoutes from './dataOperations.js';
import dpaManagementRoutes from './dpaManagement.js';
import deviceUpdatesRoutes from './deviceUpdates.js';
import gamificationEventsRoutes from './gamificationEvents.js';
import contentRoutes from './content.js';
import communityRoutes from './community.js';
import childProfilesRoutes from './childProfiles.js';
import deviceRulesRoutes from './deviceRules.js';
import dashboardChallengesRoutes from './dashboard/challenges.js';
import carbonOffsetRoutes from './dashboard/carbon-offset.js';
import permissionRequestsRoutes from './permissionRequests.js';
import specialModesRoutes from './specialModes.js';
import familyCalendarRoutes from './familyCalendar.js';
import familyAgreementsRoutes from './familyAgreements.js';
import familyChatRoutes from './familyChat.js';
import { casinoLimitsRoutes } from './casinoLimits.js';
import verticalStatusRoutes from './verticalStatus.js';
import officeMetricsRoutes from './officeMetrics.js';
import verticalSpecificsRoutes from './verticalSpecifics.js';
import {
  createVerticalHubRouter,
  TIER_B_VERTICALS,
  HUB_CONTRACT_VERTICALS,
} from './verticalHub.js';
import realEstateRoutes from './real-estate.js';
import fintechRoutes from './fintech.js';
import energyRoutes from './energy.js';
import logisticsRoutes from './logistics.js';
import salesRoutes from './sales.js';
import serviceRoutes from './service.js';
import agroRoutes from './agro.js';
import rfRoutes from './rf.js';
import manufacturingRoutes from './manufacturing.js';
import legalRoutes from './legal.js';
import hospitalityRoutes from './hospitality.js';
import nonprofitRoutes from './nonprofit.js';
import sportsRoutes from './sports.js';
import revenueRoutes from './revenue.js';
import storageRoutes from './storage.js';
import qualityMetricsRoutes from './qualityMetrics.js';
import deviceEnrollmentRoutes from './deviceEnrollment.js';
import publicApiRoutes from './publicApi.js';
import adminSubscriptionsRoutes from './admin/subscriptions.js';
import userProfileRoutes from './userProfile.js';
import upsellRoutes from './upsell.js';
import adminRetentionRoutes from './admin/retention.js';
import abTestingRoutes from './abTesting.js';
import adminAbTestingRoutes from './admin/abTesting.js';
import metaverseRoutes from './metaverse.js';
import ageVerificationRoutes from './ageVerification.js';
import minorDataProtectionRoutes from './minorDataProtection.js';
import mobileBridgeRoutes from './mobileBridge.js';
import nftMarketplaceRoutes from './nftMarketplace.js';
import { enterpriseNFTRouter } from './enterpriseNFT.js';
import marketplaceBrowseRouter from './dashboard/marketplace.js';
import smartTvRoutes from './smartTv.js';
import geoRoutingRoutes from './geoRouting.js';
import aiMLRoutes from './aiML.js';
import screenTimeRoutes from './screenTime.js';
import settingsRoutes from './settings.js';
import broadcastRouter from './broadcast.js';
import subscriptionsRoutes from './subscriptions.js';
import tokensRoutes from './tokens.js';
import layer2WalletRoutes from './layer2Wallet.js';
import dataConsentRoutes from './dataConsent.js';
import b2bMarketplaceRoutes from './b2bMarketplace.js';
import insuranceRoutes from './insurance.js';
import landingIntelligenceRoutes from './landingIntelligence.js';
import landingContentRoutes from './landingContent.js';
import leadsRoutes from './leads.js';
import ipTrustRoutes from './ipTrust.js';
import envSignalsRoutes from './envSignals.js';
import mindModelRoutes from './mindModel.js';
import inferenceRoutes from './inference.js';
import normsRoutes from './norms.js';
import userPreferencesRoutes from './userPreferences.js';
import contextRoutes from './context.js';
import ecosystemRoutes from './ecosystem.js';
import esgRoutes from './esg.js';
import drpRoutes from './drp.js';
import adminRevenueRoutes from './admin/revenue.js';
import adminPacksRoutes from './admin/packs.js';
import landingRoutes from './landing.js';
import webauthnRoutes from './webauthn.js';
import verifiableCredentialsRoutes from './verifiable_credentials.js';
import identityRoutes from './identity.js';
import predictionRoutes from './predictions.js';
import predictionLearningRoutes from './prediction-learning.js';
import predictionRustRoutes from './predictions-rust.js';
import metrologyRoutes from './metrology.js';
import groundTruthRoutes from './groundTruth.js';
import viabilityRoutes from './viability.js';
import autonomousRustRoutes from './autonomous-rust.js';
import oracleFlowRoutes from './oracleFlow.js';
import systemRoutes from './system.js';
import compassRoutes from './compass.js';
import squareRoutes from './square.js';
import aritaRoutes from './arita.js';
import auditRoutes from './audit.js';
import learningRoutes from './learning.js';
import generatorRoutes from './generator.js';
import { studioRouter } from './studio.js';
import { studioGalleryPhase2Router } from './studio-gallery-phase2.js';
import factcheckKeysRouter from './factcheckKeys.js';
import factcheckBillingRouter from './factcheckBilling.js';
import factcheckVerifyRouter from './factcheckVerify.js';
import uyPublicRouter from './uyPublic.js';
import factcheckBotRouter from './factcheckBot.js';
import { surgeonRouter } from './surgeon.js';
import { previewRouter } from './preview.js';
import { appSecretsRouter } from './appSecrets.js';
import { autonomousRouter } from './autonomous.js';
import analysisSedRoutes from './analysis_sed.js';
import { sustainabilityRouter } from './sustainability.js';
import videoRoutes from './video.js';
import imageGenerationRoutes from './image-generation.js';
import bybotbotRoutes from './bybotbot.js';
import automationRoutes from './automation.js';
import biologicalHealingRoutes from './biological_healing.js';
import quantumSwarmRoutes from './quantum_swarm.js';
import speculativeRoutes from './speculative.js';
import knowledgeSynthesizerRoutes from './knowledge_synthesizer.js';
import energyDiscoveryRoutes from './energy_discovery.js';
import neuralMediaRoutes from './neural_media.js';
import mediaLibraryRoutes from './mediaLibrary.js';
import mediaForgeRoutes from './mediaForge.js';
import mediaRoutes from './media.js';
import tasacionRoutes from './tasacion.js';
import tasacionKeysRoutes from './tasacionKeys.js';
import tasacionAppraisalRoutes from './tasacion-appraisal.js';
import benchRoutes from './bench.js';
import pnlRoutes from './pnl.js';
import i18nLiveRoutes from './i18nLive.js';
import aiOrchestratorRoutes from './ai_orchestrator.js';
import subagentsRoutes from './subagents.js';
import socialGuardRoutes from './socialGuard.js';
import autorouterRoutes from './autorouter.js';
import zkpRoutes from './zkp.js';
import marketplaceCarbonRoutes from './marketplace_carbon.js';
import marketDataRoutes from './market-data.js';
import mfaRoutes from './mfa.js';
import adaptiveVideoRoutes from './adaptive_video.js';
import smartBriefRoutes from './smartBrief.js';
// Multi-Model Billing Routes
import performanceBillingRoutes from './performanceBilling.js';
import esgCertificationRoutes from './esgCertification.js';
import esgOnchainRoutes from './esgOnchain.js';
import dataAnalyticsRoutes from './dataAnalytics.js';
import biccMonetizationRoutes from './bicc-monetization.js';
import predictionSaasRoutes from './prediction-saas.js';
import voiceRoutes from './voice.js';
import dashboardRoutes from './dashboard.js';
import dashboardIndexRoutes from './dashboard/index.js';
import consultingRoutes from './consulting.js';
import metricsRoutes from './metrics.js';
import blockchainRoutes from './blockchain.js';
import { blockchainL1Routes, blockchainEsgRoutes } from './blockchain_l1.js';
import { gameDevRoutes } from './game_dev.js';
import { casinoFloorRoutes } from './casino_floor.js';
import speechRoutes from './speech.js';
import analyzeRoutes from './analyze.js';
import avatarCodeRoutes from './avatarCode.js';
import avatarMintRoutes from './avatars.js';
import gifRoutes from './gif_explanations.js';
import trainingFeedbackLoopsRoutes from './training-feedback-loops.js';
import marketingRoutes from './marketing.js';
import publishQueueRoutes from './publish-queue.js';
import growthRoutes, { growthQrRouter } from './growth.js';
import platformWebhooksRoutes from './platform-webhooks.js';
import codeCloneArmyRoutes from './codeCloneArmy.js';
import ecoPointsRoutes from './ecoPoints.js';
import contentGenerationRoutes from './content-generation.js';
import wiringAuditRoutes from './wiringAudit.js';
import assetTrackerRoutes from './assetTracker.js';
import referralsRoutes from './referrals.js';
import verticalPricingRoutes from './verticalPricing.js';
import externalDataRoutes from './externalData.js';
import agentMarketplaceRoutes from './agent-marketplace.js';
import chatHubRoutes from './chatHub.js';
import provenanceRoutes from './provenance.js';
import glyphRoutes from './glyphs.js';
import marketReportRoutes from './marketReports.js';
import { custodyRouter, trackRouter } from './custody.js';
import claimsRoutes from './claims.js';
import studio3dRoutes from './studio3d.js';
import studio3dApiRoutes from './studio-3d-api.js';
import { studioDeployRouter } from './studio-deploy.js';

export function loadRoutes(app: Express) {
  // HMAC service-to-service: todo request axios que ya lleve x-sidecar-key
  // recibe x-sidecar-ts + x-sidecar-sig automáticos (migración gradual;
  // los guards Rust los verifican siempre y los exigen con REQUIRE_HMAC=1).
  installSidecarAxiosInterceptor();
  const apiV1Router = Router();

  // 1. Core & Auth
  // /auth/mfa va ANTES de /auth: authRoutes no tiene rutas /mfa y caería en 404
  // del sub-router (aunque Express hace fallthrough, el orden explícito es más seguro).
  apiV1Router.use('/auth/mfa', authRateLimiter, mfaRoutes);
  apiV1Router.use('/auth', authRateLimiter, authRoutes);
  apiV1Router.use('/auth/webauthn', webauthnRoutes);
  apiV1Router.use('/auth/signup', authRateLimiter, signupRoutes);
  apiV1Router.use('/kyc', extractJWT(), authenticateUser(), kycRoutes);
  apiV1Router.use(
    '/organizations',
    organizationRateLimiter,
    extractJWT(),
    authenticateUser(),
    organizationRoutes
  );
  apiV1Router.use(
    '/organizations',
    organizationRateLimiter,
    extractJWT(),
    authenticateUser(),
    organizationPeopleRoutes
  );
  apiV1Router.use('/enterprise-sso', enterpriseSSORoutes);
  apiV1Router.use('/me', userRateLimiter, meRoutes);
  apiV1Router.use('/user', userProfileRoutes);
  apiV1Router.use('/sso', ssoRoutes);
  apiV1Router.use('/oauth', oauthRoutes);
  apiV1Router.use('/consent', consentRoutes);
  apiV1Router.use('/permission-requests', permissionRequestsRoutes);
  apiV1Router.use('/age-verification', userRateLimiter, ageVerificationRoutes);
  apiV1Router.use('/minor-protection', userRateLimiter, minorDataProtectionRoutes);

  // Programa de referidos (dashboard /referidos + claim post-registro).
  // optionalAuth: GET y claim exigen req.user dentro del router; la
  // validación de código (POST sin claim) puede ser anónima.
  apiV1Router.use('/referrals', optionalAuth, referralsRoutes);
  // Vertical Pricing Intelligence — pricing dinámico cuántico
  apiV1Router.use('/pricing', extractJWT(), authenticateUser(), verticalPricingRoutes);
  // External Data Connectors — integración con APIs públicas globales
  apiV1Router.use('/external', extractJWT(), authenticateUser(), externalDataRoutes);
  // Agent Marketplace - capability marketplace con leaderboard
  apiV1Router.use('/agent-marketplace', agentMarketplaceRoutes);
  apiV1Router.use('/chat-hub', chatHubRoutes);

  // 2. Devices & Agent
  apiV1Router.use('/devices/enrollment', deviceEnrollmentRoutes);
  // Device endpoints have rate limiting to prevent abuse
  // - /register: 20 req/min per user (device registration)
  // - /heartbeat: 60 req/min per device (heartbeat polling)
  // - /list: 60 req/min per user (list devices)
  apiV1Router.use('/devices', userRateLimiter, devicesUnifiedRoutes);
  apiV1Router.use('/smart-tv', smartTvRoutes);
  // Alias para frontend /tv-fleet -> /smart-tv
  apiV1Router.use('/tv-fleet', smartTvRoutes);
  // NOTE: /child-devices is mounted directly on app (line ~212) for legacy agent v0 compatibility
  // Do NOT mount here to avoid route duplication
  apiV1Router.use('/device-updates', deviceUpdatesRoutes);
  apiV1Router.use('/device-rules', deviceRulesRoutes);
  apiV1Router.use('/schedules', schedulesRoutes);
  apiV1Router.use('/special-modes', specialModesRoutes);
  apiV1Router.use('/curfew', curfewRoutes);
  // MULTI-MOUNT /api/agent (orden = precedencia, NO reordenar):
  //  1. agentRoutes    — corre primero; su router.use(auth) aplica a TODO
  //                      request que entre al router, incluso paths que no
  //                      maneja (caen a los routers siguientes vía next()).
  //  2. tamperingRoutes— /tampering-events (GET) y POST de reporte.
  //  3. agentLearningRoutes — /learn, /learn-batch, /feedback, /stats,
  //                      /records, /health.
  // OJO: estos 3 routers SOLO están bajo /api/v1/agent. El mount legacy
  // /api/agent (app.use más abajo) monta ÚNICAMENTE agentRoutes →
  // /api/agent/tampering-events, /api/agent/learn, etc. NO son alcanzables
  // por la superficie legacy. Grep 2026-11-27: ningún caller en
  // landing-next/src usa esas paths → se deja así documentado.
  apiV1Router.use('/agent', agentRoutes);
  apiV1Router.use('/agent', tamperingRoutes);
  apiV1Router.use('/agent', agentLearningRoutes);
  // Device-agent contract (screen-time enforcement): namespace propio —
  // /api/agent/* es superficie IDE admin en producción; los agentes
  // instalados autentican con device JWT, no con usuario admin.
  apiV1Router.use('/device-agent', deviceAgentRoutes);
  apiV1Router.use('/device-agent', tamperingRoutes);

  // 3. Sidecar & Swarm
  apiV1Router.use('/relay', relayRoutes);
  apiV1Router.use('/swarm', swarmRoutes);
  apiV1Router.use('/drp', drpRoutes);

  // 4. Payments & Monetization
  apiV1Router.use('/payments', paymentRoutes);
  apiV1Router.use('/dlocal', dlocalRoutes);
  apiV1Router.use('/subscriptions', subscriptionsRoutes);
  apiV1Router.use('/upsell', upsellRoutes);
  apiV1Router.use('/admin/subscriptions', adminSubscriptionsRoutes);
  apiV1Router.use('/admin/retention', adminRetentionRoutes);
  // Multi-Model Billing Routes
  apiV1Router.use('/performance-billing', performanceBillingRoutes);
  apiV1Router.use('/esg-certifications', esgCertificationRoutes);
  // ESG on-chain surface → rust-sidecar /api/v1/esg-onchain/* (2026-11-11)
  apiV1Router.use('/esg-onchain', esgOnchainRoutes);
  apiV1Router.use('/provenance', provenanceRoutes);
  apiV1Router.use('/data-analytics', dataAnalyticsRoutes);
  apiV1Router.use('/consulting', consultingRoutes);

  // 5. Analytics, Admin & Monitoring
  apiV1Router.use('/analytics', analyticsRoutes);
  apiV1Router.use('/dashboard', dashboardRoutes);
  // MULTI-MOUNT /api/v1/dashboard (orden = precedencia, NO reordenar):
  //  1. dashboardRoutes     — /stats, /healthcare, /casino, etc. Gana
  //     primero en paths compartidos.
  //  2. dashboardIndexRoutes— sub-routers unificados (accounts, members,
  //     config, onboarding, devices, eco-points, carbon, inactive-rewards)
  //     + challenges/marketplace como paths extra bajo /dashboard/*.
  apiV1Router.use('/dashboard', dashboardIndexRoutes);
  apiV1Router.use('/dashboard-analytics', dashboardAnalyticsRoutes);
  apiV1Router.use('/enterprise-metrics', enterpriseMetricsRoutes);
  apiV1Router.use('/performance', performanceRoutes);
  apiV1Router.use('/monitoring', monitoringRoutes);
  apiV1Router.use('/ui-optimization', uiOptimizationRoutes);
  // Proof-of-Uptime: GET /status público (sin JWT — el router mismo
  // protege POST /internal/uptime/checks con x-internal-token).
  apiV1Router.use(uptimeRoutes);
  apiV1Router.use('/compliance', complianceMetricsRoutes);
  apiV1Router.use('/notifications', notificationsRoutes);
  apiV1Router.use('/reports', reportsRoutes);
  apiV1Router.use('/quality-metrics', qualityMetricsRoutes);
  apiV1Router.use('/ab-testing', abTestingRoutes);
  apiV1Router.use('/admin/ab-testing', adminAbTestingRoutes);
  // SED methodology report — internal audit surface (static fallback embeds
  // module paths, TODOs and circuit-breaker state). Admin only.
  apiV1Router.use('/analysis', requireAdmin, analysisSedRoutes);
  // Metrics API (race conditions, request metrics)
  apiV1Router.use('/metrics', metricsRoutes);
  // Landing Intelligence (Universo 1: Conversión en Tiempo Real)
  apiV1Router.use('/landing/intelligence', landingIntelligenceRoutes);
  // Landing Content Store — público GET live, admin draft/approve (2026-11-17)
  // optionalAuth: GET / queda público; las rutas admin exigen requireAdmin
  // dentro del router (req.user poblado solo si hay JWT válido).
  apiV1Router.use('/landing/content', optionalAuth, landingContentRoutes);

  // Leads del funnel de conversión (contact page, newsletter, CRM fallback).
  // POST público con honeypot; GET/PATCH admin dentro del router.
  apiV1Router.use('/leads', leadsRoutes);

  // IP Trust Layer — notice & takedown verificable (/api/v1/ip-trust/*).
  // POST /reports público con rate-limit + honeypot + token de seguimiento;
  // admin (triage/decision/evidence) protegido por requireAdmin dentro del
  // router. Spec: docs/IP_TRUST_LAYER.md.
  apiV1Router.use('/ip-trust', ipTrustRoutes);

  // Env Signals — señales externas → env_beliefs (Mind Model Fase 1.6).
  // GET /sources + /beliefs públicos (datos públicos, solo lectura);
  // POST /run + snapshots admin-only. Spec: docs/MIND_MODEL.md §4.3.
  apiV1Router.use('/env-signals', envSignalsRoutes);

  // Mind Model — actor_beliefs (Fase 1/1.5): destilación del event stream
  // (prompts del operador + razonamiento del agente) → creencias por actor.
  // GET /beliefs+/status públicos; POST /run admin. Spec: docs/MIND_MODEL.md.
  apiV1Router.use('/mind-model', mindModelRoutes);

  // Inference Triad — clasificador deductive/inductive/abductive +
  // métricas de uso. POST /classify público; GET /metrics público
  // (solo agregados). Spec: docs/INFERENCE_TRIAD_SPEC.md.
  apiV1Router.use('/inference', inferenceRoutes);

  // Norms Layer — Compliance Evidence Vertical A (Fase 1, stateless).
  // GET catálogo/local-norms públicos; POST /assess evalúa readiness con
  // evidencia declarada → reporte + pack_hash exportable. Sin persistencia
  // (schema requiere migración humana). Spec: docs/ESTRATEGIA_EVIDENCIA_VERIFICABLE_2026-12-21.md §3.1.
  apiV1Router.use('/norms', normsRoutes);
  apiV1Router.use('/user/preferences', userPreferencesRoutes);

  // Context API: dashboard_config por segmento + rag-query (Ollama local).
  // Antes /api/context/* no existía → useUserContext/AIInsightsPanel 404.
  apiV1Router.use('/context', contextRoutes);

  // 6. Environment & ESG
  apiV1Router.use('/co2', co2Routes);
  apiV1Router.use('/esg', esgRoutes);
  apiV1Router.use('/esg/unified', esgUnifiedRoutes);
  apiV1Router.use('/ads', adsRoutes);
  apiV1Router.use('/energy', energyDiscoveryRoutes);
  // Neural Media Studio (Media Generation API)
  apiV1Router.use('/media', neuralMediaRoutes);
  // Adaptive Video Generation (Innovation #3)
  apiV1Router.use('/media/adaptive', adaptiveVideoRoutes);
  // Media Studio library (proyectos + assets persistentes, auth requerida)
  apiV1Router.use('/media/library', extractJWT(), authenticateUser(), mediaLibraryRoutes);
  // MediaForge API — generación image/video por API key (bb_*) con quota
  // mensual. Auth propia dentro del router (requireApiKey); NO es la
  // superficie JWT de /media (neural_media). Rate limit incluido.
  apiV1Router.use('/mediaforge', mediaForgeRoutes);
  apiV1Router.use('/media', mediaRoutes);
  apiV1Router.use('/smart-brief', smartBriefRoutes);
  // Motor de Tasación — API B2B de proyecciones sobre :8087. Auth propia
  // (API key en el router, como mediaforge); NO es la superficie JWT de
  // /predictions (que es interna/admin). Naming público: nunca "predictor".
  apiV1Router.use('/tasacion', tasacionRoutes);

  // Motor de Tasación — Appraisal API (FASE 4)
  // Endpoint B2B de tasación integral: ground-truth + sensores + hash-chain.
  // Auth: API key (mismo mecanismo que /tasacion), quota mensual.
  apiV1Router.use('/tasacion/appraisal', tasacionAppraisalRoutes);

  // Motor de Tasación — keys self-service (JWT; emite/revona api_keys bb_*).
  // La auth va dentro del router (requireAuthDevBypass, igual que carbonOrg).
  apiV1Router.use('/tasacion-keys', tasacionKeysRoutes);
  // ByeBut Bench — API pública de benchmarking de endpoints IA (F1).
  // Auth propia dentro del router (API key bb_*), mismo patrón que tasacion.
  apiV1Router.use('/bench', benchRoutes);
  // i18n Live — traducción en vivo de strings de UI (widget flotante).
  // Público a propósito: lo usa cualquier visitante; caps anti-abuso en el
  // router (máx 40 textos × 300 chars por request, cache en memoria).
  apiV1Router.use('/i18n', i18nLiveRoutes);
  // Market Data — observaciones de mercado UY + tasador de comparables
  // (proxy a :8087 /api/v1/market-data/*). Auth JWT dentro del router.
  apiV1Router.use('/market-data', marketDataRoutes);
  // AI Orchestrator Core — approval queue + coordinator: internal control
  // surface (approve/:id ejecuta acciones semi-autónomas). Admin only.
  apiV1Router.use('/ai', requireAdmin, aiOrchestratorRoutes);
  // Rust Subagents API (for IDE Predictive UX and Learning Loops)
  apiV1Router.use(
    '/subagents',
    (req, res, next) => {
      const sidecarKey = req.header('x-sidecar-key');
      const expectedKey = process.env.SIDECAR_API_KEY || process.env.RUST_SIDECAR_KEY;
      if (
        process.env.NODE_ENV !== 'production' &&
        sidecarKey &&
        expectedKey &&
        sidecarKey === expectedKey
      ) {
        return next();
      }
      return extractJWT()(req, res, (err) => {
        if (err) return next(err);
        return authenticateUser()(req, res, next);
      });
    },
    subagentsRoutes
  );
  // Oracle Flow — timeline/stats agregados del flujo predictivo (admin only,
  // gate dentro del router). Solo lectura sobre JSONL del swarm.
  apiV1Router.use('/oracle-flow', extractJWT(), authenticateUser(), oracleFlowRoutes);
  // Social Guard — detector de manipulación/ingeniería social self-service
  // (ArgosAgent mode=detect/scan_batch). Auth de usuario, no admin.
  apiV1Router.use('/social-guard', extractJWT(), authenticateUser(), socialGuardRoutes);
  // Training Feedback Loops API (Phase 1-2: Continuous LLM Training for Agents, 2026-11-06)
  apiV1Router.use('/training', extractJWT(), authenticateUser(), trainingFeedbackLoopsRoutes);
  // AI Sovereign Orchestrator - AutoRouter with NEXUS (Multi-Agent Swarm Intelligence)
  apiV1Router.use('/autorouter', autorouterRoutes);
  // Schnorr proof-of-knowledge verifier; it does not authorize dispatch.
  apiV1Router.use('/zkp', zkpRoutes);
  // Unverified, in-memory carbon listing demonstration; settlement is disabled.
  apiV1Router.use('/carbon-marketplace', marketplaceCarbonRoutes);
  // Ecosystem Fusion (Wellbeing + Energy + Carbon + $BYE)
  apiV1Router.use('/ecosystem', ecosystemRoutes);
  // Sustainability Excellence Routes (Advanced ESG, Gamification, Marketplace, Tokenization)
  apiV1Router.use('/sustainability', extractJWT(), authenticateUser(), sustainabilityRouter);
  // carbon-log (new unified dashboard endpoint) must be registered before legacy carbonRoutes
  // MULTI-MOUNT /api/v1/carbon (orden = precedencia, NO reordenar):
  //  1. carbonLogRoutes   — endpoints unificados del dashboard nuevo.
  //  2. carbonRoutes      — router legacy /carbon/*.
  //  3. carbonOrgRoutes   — scopes/EACs/forecast a nivel org (School/Enterprise).
  //  4. /carbon/offset    — marketplace de offsets (mount separado, más abajo).
  // Un path que matchea en el router 1 nunca llega a 2/3; si ninguno matchea,
  // el request cae al siguiente use() de Express.
  // Demo pública CBAM para la landing /carbon — ANTES de los routers /carbon
  // (que aplican requireAuthDevBypass a todo el prefijo).
  apiV1Router.use('/carbon/demo', carbonDemoRoutes);
  apiV1Router.use('/carbon', carbonLogRoutes);
  apiV1Router.use('/carbon', carbonRoutes);
  // Org-level carbon reporting (School/Enterprise): scopes, EACs, forecast
  apiV1Router.use('/carbon', carbonOrgRoutes);
  // carbon offset marketplace (task 3.7) — POST /api/carbon/offset/purchase
  apiV1Router.use('/carbon/offset', carbonOffsetRoutes);
  apiV1Router.use('/carbon-credits', carbonCreditsRoutes);
  apiV1Router.use('/vc', verifiableCredentialsRoutes);
  // Sovereign Identity (DIDs, personas, selective disclosure, ZK-SSO,
  // recovery Shamir+timelock, web attestation) — rust-sidecar /api/identity/*
  apiV1Router.use('/identity', identityRoutes);
  apiV1Router.use('/nft', nftMarketplaceRoutes);
  apiV1Router.use('/enterprise/nft', extractJWT(), authenticateUser(), enterpriseNFTRouter);
  apiV1Router.use('/mobile-bridge', mobileBridgeRoutes);

  // Marketplace browse (unified platform dashboard — spec task 3.9)
  // Requires user auth via extractJWT + authenticateUser (applied inside the router)
  apiV1Router.use('/marketplace', extractJWT(), authenticateUser(), marketplaceBrowseRouter);

  // 7. Gamification & Simulator
  apiV1Router.use('/gamification', gamificationEventsRoutes);
  // MULTI-MOUNT challenges (NO hay conflicto real de paths):
  //  - /api/v1/challenges            → dashboardChallengesRoutes
  //  - /api/v1/simulator/challenges  → challengeRoutes (simulador)
  // Son namespaces distintos; se montan juntos por claridad, no por orden.
  apiV1Router.use('/simulator/challenges', challengeRoutes);
  apiV1Router.use('/challenges', dashboardChallengesRoutes);
  apiV1Router.use('/sponsored-challenges', sponsoredChallengesRoutes);
  apiV1Router.use('/simulator/habits', habitRoutes);
  apiV1Router.use('/simulator/rewards', rewardRoutes);
  apiV1Router.use('/simulator/messages', messageRoutes);
  apiV1Router.use('/simulator/quests', questRoutes);
  apiV1Router.use('/simulator/medals', medalRoutes);
  apiV1Router.use('/simulator', stateRoutes);
  // Alias: el frontend (simulatorApi/gamificationApi en landing-next/src/lib/api.ts)
  // llama /api/simulator/state y /api/simulator/state/initialize — con el mount
  // '/simulator' a secas el path interno quedaba '/state' (inexistente → 404
  // post-auth). Este segundo mount mapea '/simulator/state' → '/' e
  // '/initialize' de stateRoutes sin tocar el router ni romper '/api/v1/simulator/'.
  apiV1Router.use('/simulator/state', stateRoutes);
  apiV1Router.use('/leaderboard', leaderboardRoutes);

  // 8. Misc / Integrations
  apiV1Router.use('/generator', extractJWT(), authenticateUser(), generatorRoutes);
  apiV1Router.use('/generator', extractJWT(), authenticateUser(), previewRouter);
  apiV1Router.use('/generator', extractJWT(), authenticateUser(), appSecretsRouter);
  apiV1Router.use('/studio', extractJWT(), authenticateUser(), studioRouter);
  apiV1Router.use('/studio/gallery', extractJWT(), authenticateUser(), studioGalleryPhase2Router);
  apiV1Router.use('/studio/apps', extractJWT(), authenticateUser(), studioDeployRouter);
  apiV1Router.use('/studio3d', extractJWT(), authenticateUser(), studio3dRoutes);
  // Studio 3D Public API (S3D-005): JWT requerido + rate limit global /api
  // (100 req/min). Reusa el pipeline byebut-sculpt de model3dRoutes
  // (/generate, /models/:id, /render, /status, /setup, /image-to-3d)
  // más los endpoints propios de studio-3d-api (/parse-prompt, /templates, /textures).
  apiV1Router.use('/studio-3d', extractJWT(), authenticateUser(), model3dRoutes, studio3dApiRoutes);
  apiV1Router.use('/factcheck-keys', extractJWT(), authenticateUser(), factcheckKeysRouter);
  // Verify pública same-origin (:8087 factcheck*) — sin JWT: la auth es la
  // API key de producto que reenvía el proxy. Rutas exactas: /billing/*
  // sigue cayendo al billing router de abajo.
  apiV1Router.use('/factcheck', factcheckVerifyRouter);
  // Indicadores públicos UY (:8087 uy_public) — read-only, sin JWT.
  apiV1Router.use('/uy', uyPublicRouter);
  apiV1Router.use('/factcheck', extractJWT(), authenticateUser(), factcheckBillingRouter);
  // FactCheck bot (WhatsApp/Telegram) — webhooks públicos: la auth es la
  // firma de Twilio / secret token de Telegram, no JWT. Kill-switch
  // BYEBUT_FC_BOT_ENABLED=on dentro del router.
  apiV1Router.use('/bots', factcheckBotRouter);
  apiV1Router.use('/surgeon', extractJWT(), authenticateUser(), surgeonRouter);
  apiV1Router.use('/autonomous', extractJWT(), authenticateUser(), autonomousRouter);
  apiV1Router.use('/bybotbot', extractJWT(), authenticateUser(), bybotbotRoutes);
  // Automation Metrics API (2026-10-06)
  apiV1Router.use('/automation', automationRoutes);
  // Biological Self-Healing System API (2026-10-13)
  apiV1Router.use('/biological', biologicalHealingRoutes);
  // Quantum Swarm Copilot API (2026-10-13)
  apiV1Router.use('/quantum', quantumSwarmRoutes);
  // Speculative Execution Engine — fan-out real de candidatos al swarm
  // con medición wall-clock y collapse. POST admin-gated dentro del router.
  apiV1Router.use('/speculative', extractJWT(), authenticateUser(), speculativeRoutes);
  // Knowledge Synthesizer (Hybrid RAG + IAEA nuclear knowledge)
  apiV1Router.use('/knowledge', knowledgeSynthesizerRoutes);
  // 3D Model Generation — byebut-sculpt integration for CAD/3D mesh generation
  apiV1Router.use('/assets', model3dRoutes);
  // Asset Tracker - Sistema unificado de tracking de activos con gamificación
  apiV1Router.use('/assets', extractJWT(), authenticateUser(), assetTrackerRoutes);
  apiV1Router.use('/video/image', imageGenerationRoutes); // No auth global: tiene propio verifyAuth con dev bypass
  // videoRoutes maneja su propio verifyAuth (con dev-bypass en /generate).
  // NO montar /video/generate separado — causa doble-prefix /video/generate/generate.
  apiV1Router.use('/video', videoRoutes);
  // Alias para frontend /video-studio -> /video
  apiV1Router.use('/video-studio', videoRoutes);
  apiV1Router.use('/geo-routing', geoRoutingRoutes);
  apiV1Router.use('/ai-ml', aiMLRoutes);
  apiV1Router.use('/screen-time', screenTimeRoutes);
  apiV1Router.use('/settings', settingsRoutes);
  apiV1Router.use('/schools', schoolsRoutes);
  apiV1Router.use('/downloads', downloadRoutes);
  apiV1Router.use('/white-label', whiteLabelRoutes);
  apiV1Router.use('/public/v1', publicApiRoutes);
  apiV1Router.use('/validation', validationRoutes);
  // Rate limit: /status/:email expone estado de verificación por email
  // (enumeración) y /generate envía códigos — frenar fuerza bruta.
  apiV1Router.use('/verification', userRateLimiter, verificationRoutes);
  apiV1Router.use('/data', dataOperationsRoutes);
  apiV1Router.use('/dpa', dpaManagementRoutes);
  apiV1Router.use('/content', contentRoutes);
  // /marketing/queue/process es un job interno: se autentica con
  // x-internal-token dentro del router, no con JWT de usuario. Sin este
  // bypass el extractor JWT lo rechaza con 401 antes de llegar al check.
  const marketingAuth = (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && req.path === '/queue/process') return next();
    extractJWT()(req, res, () => authenticateUser()(req, res, next));
  };
  apiV1Router.use('/marketing', marketingAuth, marketingRoutes);
  apiV1Router.use('/marketing', marketingAuth, publishQueueRoutes);
  // Dogfood Ads — motor de crecimiento programático (interno, admin-gated
  // dentro del router). /q/:code es redirect público de QR offline.
  apiV1Router.use('/growth', growthRoutes);
  apiV1Router.use('/community', communityRoutes);
  apiV1Router.use('/child-profiles', childProfilesRoutes);
  apiV1Router.use('/family-calendar', familyCalendarRoutes);
  apiV1Router.use('/family-agreements', familyAgreementsRoutes);
  apiV1Router.use('/family-chat', familyChatRoutes);
  apiV1Router.use('/casino-limits', casinoLimitsRoutes);
  apiV1Router.use('/verticals', verticalStatusRoutes);
  apiV1Router.use('/verticals/:vertical', verticalSpecificsRoutes);
  // Vertical Hub genérico (Tier-B) — /dashboard + /items con contrato
  // title/category/status/value/description sobre vertical_hub_items.
  // Se monta ANTES de officeMetricsRoutes, verticalSpecificsRoutes y de los
  // routers dedicados (hospitality/legal/nonprofit/revenue/sales/service):
  // - officeMetricsRoutes / verticalSpecificsRoutes aplicaban router.use(requireAuth)
  //   estricto y devolvían 401 antes de llegar al factory (shadowing de auth).
  // - Los routers dedicados clonados solo exponían el contrato viejo (name/data/revenue).
  for (const v of TIER_B_VERTICALS) {
    apiV1Router.use(`/${v}`, createVerticalHubRouter(v));
  }
  // Verticales con HubDashboard propio y mismo contrato items — antes
  // tenían routers clonados con schema viejo (name/data/revenue) que la
  // UI nunca pudo usar. energy_discovery sigue montado en /energy más
  // arriba para los endpoints de laboratorio.
  for (const v of HUB_CONTRACT_VERTICALS) {
    apiV1Router.use(`/${v}`, createVerticalHubRouter(v));
  }
  // Métricas y specifics por vertical (rutas propias: /metrics y /specifics)
  // Montados DESPUÉS del factory para no shadowear /dashboard ni /items.
  apiV1Router.use('/office', officeMetricsRoutes);
  apiV1Router.use('/office', verticalSpecificsRoutes);
  apiV1Router.use('/retail', officeMetricsRoutes);
  apiV1Router.use('/government', officeMetricsRoutes);
  apiV1Router.use('/healthcare', officeMetricsRoutes);
  apiV1Router.use('/retail', verticalSpecificsRoutes);
  apiV1Router.use('/government', verticalSpecificsRoutes);
  apiV1Router.use('/healthcare', verticalSpecificsRoutes);
  for (const v of [
    'hospitality',
    'nonprofit',
    'revenue',
    'ads',
    'marketing',
    'api',
    'data',
    'content',
    'pricing-intelligence',
  ]) {
    apiV1Router.use(`/${v}`, verticalSpecificsRoutes);
  }
  // Nuevos verticales (2026-12-01) — dashboards B2B por industria.
  // real-estate/fintech/energy/logistics/manufacturing quedan shadowed por
  // el factory de arriba (mismo criterio que los Tier-B: el router dedicado
  // se conserva montado por si expone rutas extra en el futuro).
  apiV1Router.use('/real-estate', realEstateRoutes);
  apiV1Router.use('/fintech', fintechRoutes);
  apiV1Router.use('/energy', energyRoutes);
  apiV1Router.use('/logistics', logisticsRoutes);
  apiV1Router.use('/sales', salesRoutes);
  apiV1Router.use('/service', serviceRoutes);
  apiV1Router.use('/agro', agroRoutes);
  apiV1Router.use('/rf', rfRoutes);
  apiV1Router.use('/manufacturing', manufacturingRoutes);
  apiV1Router.use('/legal', legalRoutes);
  apiV1Router.use('/hospitality', hospitalityRoutes);
  apiV1Router.use('/nonprofit', nonprofitRoutes);
  apiV1Router.use('/sports', sportsRoutes);
  apiV1Router.use('/revenue', revenueRoutes);
  apiV1Router.use('/storage', storageRoutes);
  apiV1Router.use('/metaverse', metaverseRoutes);
  // MULTI-MOUNT /api/v1/webhooks (orden = precedencia, NO reordenar):
  //  1. webhookRoutes (este mount) — webhooks de usuario/salientes.
  //  2. platformWebhooksRoutes (más abajo) — ingesta de métricas de
  //     plataformas (X, Instagram, YouTube) con firma HMAC.
  // Si un path matchea en webhookRoutes, platformWebhooksRoutes nunca lo ve.
  apiV1Router.use('/webhooks', webhookRoutes);

  // Prediction Engine - Proxy to rust-prediction-sidecar — PRIMERO (rutas públicas: /landing/*, /health, /recommendations, /metrics)
  // MULTI-MOUNT /api/v1/predictions (orden = precedencia, NO reordenar):
  //  1. predictionRustRoutes    — proxy al sidecar Rust; rutas públicas y
  //     passthrough. Si matchea, los routers siguientes no ven el request.
  //  2. predictionRoutes        — mercados de predicción + auditoría
  //     blockchain + auto-learning (auth requerida).
  //  3. predictionLearningRoutes— prediction learning por dominio (auth).
  apiV1Router.use('/predictions', predictionRustRoutes);
  // Metrology — capa de certificación digital de calibración (interno,
  // proxy a :8087). Montado antes de los routers de predicción para que
  // /api/v1/metrology/* no quede capturado por ningún scope ajeno.
  apiV1Router.use('/metrology', metrologyRoutes);
  apiV1Router.use('/ground-truth', groundTruthRoutes);
  // Viability Oracle — oráculo universal de viabilidad (proxy a :8087
  // /api/v1/viability/*). Auth JWT dentro del router (requireAuth).
  apiV1Router.use('/viability', viabilityRoutes);
  // Prediction Markets & Blockchain Audit & Auto-Learning (tasks 7-9) — requieren auth
  apiV1Router.use('/predictions', predictionRoutes);
  // Prediction Learning with Domain Support (2026-10-15) — requieren auth
  apiV1Router.use('/predictions', predictionLearningRoutes);
  // Autonomous Sidecar - Proxy to rust-autonomous-sidecar (2026-10-28)
  apiV1Router.use('/autonomous-rust', extractJWT(), authenticateUser(), autonomousRustRoutes);
  // Control Center interno — telemetría viva (eventos, logs, battery).
  // requireAdmin va dentro del router: TODO el surface es admin-only.
  apiV1Router.use('/system', extractJWT(), authenticateUser(), systemRoutes);
  // ByeBut Compass — motor de navegación estratégica (2026-11-21).
  // Auth dual dentro del router: admin JWT o x-sidecar-key (agentes).
  // compassAuth (dentro del router) maneja JWT admin + service key —
  // NO montar extractJWT acá: rechaza requests sin Bearer token.
  apiV1Router.use('/compass', compassRoutes);
  // Arita — orquestador-verificable (spec docs/ARITA_SPEC.md): status,
  // scoreboard del bench, runs con budget-vs-real y /goal con health-gate.
  // Auth dual dentro del router (aritaAuth): service key + admin JWT.
  apiV1Router.use('/arita', aritaRoutes);
  // ByeBut Square (Escuadra) — motor de conformidad (2026-11-27).
  // Misma auth dual que compass: admin JWT o x-sidecar-key (GET + /sweep).
  apiV1Router.use('/square', squareRoutes);
  apiV1Router.use('/audit', auditRoutes);
  // Detector de wiriado real (2026-11-13): auditoría estática de todas las
  // conexiones — Express↔frontend, sidecars Rust↔proxies, huérfanos, env vars.
  // Wiring audit — dump estático de arquitectura interna (rutas sidecar,
  // env vars, huérfanos). Admin only.
  // Auth dual dentro del router (wiringAuditAuth): service key x-sidecar-key
  // para WiringAuditAgent del swarm + JWT admin para humanos. Si requireAdmin
  // viviera en el mount, el service key moriría con 401 antes del router.
  apiV1Router.use('/wiring-audit', wiringAuditRoutes);
  apiV1Router.use('/learning', learningRoutes);

  // ByeBut Chain L1 Native Blockchain & $BYE Token
  apiV1Router.use('/blockchain', blockchainRoutes);
  // Extended L1 surface (~75 handlers) + ESG on-chain — authenticated proxy
  apiV1Router.use('/blockchain-l1', blockchainL1Routes);
  // Fallback wildcard de /esg-onchain: las rutas específicas montadas en
  // :281 (proxy a rust-sidecar /api/v1/esg-onchain/*) tienen precedencia —
  // Express matchea en orden de registro. Este mount solo captura los
  // métodos/paths que el router específico no lista (PUT/DELETE, paths
  // no implementados) y los proxea vía blockchainEsgRoutes.
  apiV1Router.use('/esg-onchain', blockchainEsgRoutes);

  // Game Dev Sidecar — proxy autenticado a rust-game-dev-sidecar:8090
  // (Unity/Unreal/Godot asset gen, design, code translation, learning)
  apiV1Router.use('/game-dev', gameDevRoutes);

  // PNL (Procedural Neural Lite) — proxy honesto a rust-pnl-sidecar:8095
  apiV1Router.use('/pnl', pnlRoutes);

  // Voice Orchestrator — /command ejecuta agentes autónomos y /confirm
  // aprueba acciones. Superficie de control interna: admin only.
  apiV1Router.use('/voice', requireAdmin, voiceRoutes);
  // Speech-to-Text (Whisper local, zero-egress)
  apiV1Router.use('/speech', speechRoutes);
  // File & image analysis — proxy multipart al monolito :8080
  // (api/analysis.rs). Consumido por la consola del agente del IDE.
  apiV1Router.use('/analyze', analyzeRoutes);
  // Avatar 3D "code soul": estado del repo (git branch/dirty/commits,
  // URLs de sidecars, agentes) + chat por LLM sidecar. Interno: admin only.
  apiV1Router.use('/avatar', requireAdmin, avatarCodeRoutes);
  // Avatar forge mint: registro + anclaje L1 (auth dentro del router).
  apiV1Router.use('/avatars', avatarMintRoutes);
  // GIF Generator (GIF explicativos)
  apiV1Router.use('/gif', gifRoutes);

  // Monetization routes — /bicc expone usage/billing por tenant y
  // /provision escribe. Infra interna de monetización: admin only.
  apiV1Router.use('/bicc', requireAdmin, biccMonetizationRoutes);
  apiV1Router.use('/predictions-saas', predictionSaasRoutes);
  apiV1Router.use('/tokens', tokensRoutes);
  apiV1Router.use('/layer2', layer2WalletRoutes);
  apiV1Router.use('/data-consent', dataConsentRoutes);
  apiV1Router.use('/insurance', insuranceRoutes);
  apiV1Router.use('/admin/revenue', adminRevenueRoutes);
  apiV1Router.use('/admin/packs', adminPacksRoutes);

  // Public API routes (with API key auth)
  apiV1Router.use('/public', publicApiRoutes);
  apiV1Router.use('/public/data-packages', b2bMarketplaceRoutes);

  // Landing page public routes (no auth required)
  apiV1Router.use('/landing', landingRoutes);

  // Platform Webhooks for Metrics Ingestion (X, Instagram, YouTube)
  // NO requieren auth (solo verificación de firma HMAC)
  apiV1Router.use('/webhooks', platformWebhooksRoutes);

  // Code Clone Army - License and Payment Backend
  // Router público a propósito: el CLI `cca` y la landing /code-clone-army
  // llaman sin sesión. La seguridad es inherente al recurso:
  //  - /validate: license key de 32 chars CSPRNG (~160 bits), lookup por hash SHA-256
  //  - /checkout: crea preferencia MP (rate-limited globalmente)
  //  - /generate: verifica el pago server-side contra la API de MP antes de emitir
  //  - /status: requiere external_reference "cca-<uuid>" (unguessable)
  apiV1Router.use('/code-clone-army', codeCloneArmyRoutes);

  // Recovered orphan routers (2026-11-11) — mounted with auth since they had
  // no middleware of their own.
  // NOTE: routes/runMigrations.ts intentionally NOT mounted — self-described
  // temporary admin endpoint that executes raw SQL migrations.
  apiV1Router.use('/eco-points', extractJWT(), authenticateUser(), ecoPointsRoutes);
  apiV1Router.use('/content-generation', extractJWT(), authenticateUser(), contentGenerationRoutes);

  // BYEGlyph — credenciales visuales densas (/api/v1/glyphs/*) y Market
  // Reports — informes con claims attestados (/api/v1/market-reports/*).
  // Sin middleware de mount: la auth vive dentro de cada router
  // (requireIssuer/requireConsumer en glyphs, requireReportAuth en reports).
  // Siguen detrás del panicModeMiddleware de index.ts: en panic un glifo
  // no autoriza ejecución ni se emiten informes — correcto.
  apiV1Router.use('/glyphs', glyphRoutes);
  apiV1Router.use('/market-reports', marketReportRoutes);

  // Custody Scan-Chain — dominio logístico/custodia (/api/v1/custody/* auth,
  // /api/v1/track/* público rate-limited). Diseño: docs/CUSTODY_SCAN_CHAIN_DESIGN.md
  apiV1Router.use('/custody', custodyRouter);
  apiV1Router.use('/track', trackRouter);

  // Claims ledger — persistencia y verificación de claims de agentes (/api/v1/claims)
  apiV1Router.use('/claims', claimsRoutes);

  // Internal broadcast endpoint (no /api/v1 prefix — internal only)
  // POST /broadcast  →  forward WebSocket event to Rust sidecar
  // Protected by x-internal-broadcast-secret header
  app.use('/broadcast', broadcastRouter);

  // Dogfood Ads — redirect público de QR offline (/q/BBXXXXXXXXXXXX).
  // Rate-limited + validación de formato/firma; inserta qr_scan best-effort.
  app.use('/q', growthQrRouter);

  // Legacy device agent API (v0 compatibility)
  // Mounted at /api/child-devices (without /v1 prefix)
  // Used by device-agent/main.py (Python agent)
  // MUST be mounted BEFORE /api/v1 to avoid conflict with /api/v1/child-devices
  app.use('/api/child-devices', childDevicesRoutes);
  app.use('/api/casino/floor', casinoFloorRoutes);

  // Direct mount for agent API (chat, audio, monetization)
  // NOTA multi-mount: este mount legacy monta SOLO agentRoutes. Las rutas
  // /tampering y /learning de tampering.ts/agent_learning.ts NO están
  // disponibles acá — solo vía /api/v1/agent/*. Grep 2026-11-27: ningún
  // caller en landing-next/src usa la superficie legacy para esos paths.
  app.use('/api/agent', agentRoutes);

  // Mount API v1
  app.use('/api/v1', apiV1Router);

  // NOTE: /api/v2 mount removed (2026-11-27) — apiV2Router was an empty
  // Router with zero routes; requests to /api/v2/* now 404 via apiV1Router.

  // Deprecation Middleware for Legacy Routes
  app.use('/api', (req, res, next) => {
    if (!req.path.startsWith('/v1') && !req.path.startsWith('/v2')) {
      res.setHeader('X-API-Deprecation', 'true');
      res.setHeader('X-API-Deprecation-Date', '2026-12-31');
      res.setHeader('X-API-Migrate-To', '/api/v1' + req.path);
    }
    next();
  });

  // Mount Legacy Routes (Alias of v1)
  app.use('/api', apiV1Router);
}
