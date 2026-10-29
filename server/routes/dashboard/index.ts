/**
 * Dashboard API Routes
 *
 * Main router for unified platform dashboard endpoints.
 * Mounts all dashboard sub-routes.
 *
 * Task: 1.13 Create API route structure
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 API Endpoints
 */

import { Router } from 'express';
import { logger } from '../../services/logger';
import {
  extractJWT,
  authenticateUser,
  requireAccountAccess,
  composeAuthMiddleware,
} from '../../middleware/auth';
import { standardLimiter } from '../../middleware/rate-limit';

import accountsRouter from './accounts';
import membersRouter from './members';
import dashboardConfigRouter from './dashboard-config';
import onboardingRouter from './onboarding';
import devicesRouter from './devices';
import ecoPointsRouter from '../ecoPoints';
import challengesRouter from './challenges';
import marketplaceRouter from './marketplace';
import carbonStatsRouter from './carbon-stats';
import inactiveRewardsRouter from './inactive-rewards';

const router = Router();

// ============================================
// MIDDLEWARE
// ============================================

// Apply standard rate limiting to all dashboard routes
router.use(standardLimiter());

// Extract JWT from all dashboard requests
router.use(extractJWT());

// Authenticate user on all dashboard requests
router.use(authenticateUser());

// ============================================
// HEALTH CHECK
// ============================================

/**
 * GET /api/dashboard/health
 *
 * Check if dashboard API is healthy
 */
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'Dashboard API is healthy',
    timestamp: new Date().toISOString(),
  });
});

// ============================================
// ROUTE MOUNTING
// ============================================

/**
 * Accounts: /api/dashboard/accounts
 * - Create, list, get, update, delete accounts
 */
router.use('/accounts', accountsRouter);

/**
 * Members: /api/dashboard/members
 * - Manage account members (invite, list, update, remove)
 */
router.use('/members', membersRouter);

/**
 * Dashboard Config: /api/dashboard/config
 * - Get dashboard configuration
 * - Manage widget layouts
 * - Get dashboard stats
 */
router.use('/config', dashboardConfigRouter);

/**
 * Onboarding: /api/dashboard/onboarding
 * - Generate QR codes
 * - Generate PIN codes
 * - Verify onboarding sessions
 * - Complete device registration
 */
router.use('/onboarding', onboardingRouter);

/**
 * Devices: /api/dashboard/devices
 * - List user's devices
 * - Get device details
 * - Update device configuration
 * - Delete device
 */
router.use('/devices', devicesRouter);

/**
 * Eco Points: /api/dashboard/eco-points
 * - Get member balance
 * - List transactions
 * - Transfer between family members
 */
router.use('/eco-points', ecoPointsRouter);

/**
 * Challenges: /api/dashboard/challenges
 * - List challenges for account
 * - Create new challenge
 * - Join challenge
 * - Get challenge progress
 */
router.use('/challenges', challengesRouter);

/**
 * Marketplace: /api/dashboard/marketplace
 * - Browse NFT marketplace
 * - Purchase NFTs
 */
router.use('/marketplace', marketplaceRouter);

/**
 * Carbon Stats: /api/dashboard/carbon
 * - Get carbon statistics
 * - Get carbon leaderboard
 * - Log carbon activities
 */
router.use('/carbon', carbonStatsRouter);

/**
 * Inactive Rewards: /api/dashboard/inactive-rewards
 * - Get inactive rewards statistics
 * - See how screen time savings generate discount credits
 */
router.use('/inactive-rewards', inactiveRewardsRouter);

// ============================================
// ERROR HANDLING
// ============================================

/**
 * 404 for unknown routes
 */
router.use((req, res) => {
  logger.debug(`Dashboard API: 404 ${req.method} ${req.path}`);
  res.status(404).json({
    error: 'Not Found',
    message: `${req.method} ${req.path} is not a valid dashboard endpoint`,
  });
});

export default router;
