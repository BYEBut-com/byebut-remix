import { Router, Request, Response } from 'express';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { extractJWT, authenticateUser } from '../middleware/auth.js';

const router = Router();
const rustBridge = new RustSidecarBridge();

// ============================================================================
// NETWORK & NODE ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/blockchain/health
 * Public health check for the ByeBut Chain L1 RPC node
 */
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const health = await rustBridge.getBlockchainHealth();
    return res.status(200).json(health);
  } catch (error: any) {
    return res.status(503).json({
      status: 'UNAVAILABLE',
      error: error?.message || 'Failed to reach ByeBut Chain L1 node',
    });
  }
});

/**
 * GET /api/v1/blockchain/chain-id
 * ByeBut Chain L1 identifier
 */
router.get('/chain-id', async (_req: Request, res: Response) => {
  try {
    const data = await rustBridge.getBlockchainChainId();
    return res.status(200).json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Error fetching chain id' });
  }
});

/**
 * GET /api/v1/blockchain/network-stats
 * Realtime P2P and Consensus status
 */
router.get('/network-stats', async (_req: Request, res: Response) => {
  try {
    const stats = await rustBridge.getBlockchainNetworkStats();
    return res.status(200).json(stats);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Error fetching network stats' });
  }
});

/**
 * GET /api/v1/blockchain/validators
 * List active Proof-of-Impact validators
 */
router.get('/validators', async (_req: Request, res: Response) => {
  try {
    const validators = await rustBridge.getBlockchainValidators();
    return res.status(200).json(validators);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Error fetching validators' });
  }
});

/**
 * GET /api/v1/blockchain/validator/:id/impact-score
 */
router.get('/validator/:id/impact-score', async (req: Request, res: Response) => {
  try {
    const validatorId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!validatorId) {
      return res.status(400).json({ error: 'Validator id is required' });
    }
    const score = await rustBridge.getValidatorImpactScore(validatorId);
    return res.status(200).json(score);
  } catch (error: any) {
    return res
      .status(500)
      .json({ error: error?.message || 'Error fetching validator impact score' });
  }
});

/**
 * GET /api/v1/blockchain/block/:number
 */
router.get('/block/:number', async (req: Request, res: Response) => {
  try {
    const rawNumber = Array.isArray(req.params.number) ? req.params.number[0] : req.params.number;
    if (!rawNumber) {
      return res.status(400).json({ error: 'Block number is required' });
    }
    const blockNum = parseInt(rawNumber, 10);
    if (isNaN(blockNum)) {
      return res.status(400).json({ error: 'Invalid block number' });
    }
    const block = await rustBridge.getBlockchainBlockByNumber(blockNum);
    return res.status(200).json(block);
  } catch (error: any) {
    return res.status(404).json({ error: error?.message || 'Block not found' });
  }
});

// ============================================================================
// $BYE L1 TOKEN ENDPOINTS
// ============================================================================

/**
 * GET /api/v1/blockchain/token/balance/:account
 */
router.get('/token/balance/:account', async (req: Request, res: Response) => {
  try {
    const account = Array.isArray(req.params.account) ? req.params.account[0] : req.params.account;
    if (!account) {
      return res.status(400).json({ error: 'Account is required' });
    }
    const balance = await rustBridge.getL1TokenBalance(account);
    return res.status(200).json(balance);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Error retrieving token balance' });
  }
});

/**
 * GET /api/v1/blockchain/token/supply
 */
router.get('/token/supply', async (_req: Request, res: Response) => {
  try {
    const supply = await rustBridge.getL1TokenSupply();
    return res.status(200).json(supply);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Error retrieving token supply' });
  }
});

/**
 * GET /api/v1/blockchain/token/history/:account
 */
router.get('/token/history/:account', async (req: Request, res: Response) => {
  try {
    const account = Array.isArray(req.params.account) ? req.params.account[0] : req.params.account;
    if (!account) {
      return res.status(400).json({ error: 'Account is required' });
    }
    const history = await rustBridge.getL1TokenHistory(account);
    return res.status(200).json(history);
  } catch (error: any) {
    return res
      .status(500)
      .json({ error: error?.message || 'Error retrieving transaction history' });
  }
});

/**
 * POST /api/v1/blockchain/token/transfer
 * Requires user authentication
 */
router.post(
  '/token/transfer',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const { from, to, amount, esg_meta } = req.body;
      if (!from || !to || !amount) {
        return res.status(400).json({ error: 'Missing required parameters: from, to, amount' });
      }
      const receipt = await rustBridge.transferL1Tokens({ from, to, amount, esg_meta });
      return res.status(200).json(receipt);
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || 'Token transfer failed' });
    }
  }
);

/**
 * POST /api/v1/blockchain/token/stake
 * Requires user authentication
 */
router.post(
  '/token/stake',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const { account_id, amount } = req.body;
      if (!account_id || !amount) {
        return res.status(400).json({ error: 'Missing required parameters: account_id, amount' });
      }
      const receipt = await rustBridge.stakeL1Tokens(account_id, amount);
      return res.status(200).json(receipt);
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || 'Token staking failed' });
    }
  }
);

/**
 * POST /api/v1/blockchain/token/unstake
 * Requires user authentication
 */
router.post(
  '/token/unstake',
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const { account_id } = req.body;
      if (!account_id) {
        return res.status(400).json({ error: 'Missing required parameter: account_id' });
      }
      const receipt = await rustBridge.unstakeL1Tokens(account_id);
      return res.status(200).json(receipt);
    } catch (error: any) {
      return res.status(400).json({ error: error?.message || 'Token unstake failed' });
    }
  }
);

/**
 * POST /api/v1/blockchain/token/mint
 * Mint $BYE for verified Proof-of-Impact
 */
router.post('/token/mint', async (req: Request, res: Response) => {
  try {
    const { validator_id, impact_score, proof_id } = req.body;
    if (!validator_id || !impact_score || !proof_id) {
      return res
        .status(400)
        .json({ error: 'Missing required parameters: validator_id, impact_score, proof_id' });
    }
    const receipt = await rustBridge.mintL1TokensForImpact({
      validator_id,
      impact_score,
      proof_id,
    });
    return res.status(200).json(receipt);
  } catch (error: any) {
    return res.status(400).json({ error: error?.message || 'Impact token minting failed' });
  }
});

export default router;
