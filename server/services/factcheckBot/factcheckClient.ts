/**
 * Cliente interno del bot → factcheck sidecar (:8087).
 * Misma API que docs/FACTCHECK_API.md: POST /api/v1/factcheck, mode fast.
 */

import axios from 'axios';
import { logger } from '../logger.js';
import { BOT_API_KEY, FACTCHECK_TIMEOUT_MS, SIDECAR_URL } from './config.js';
import type { FactCheckReport } from './types.js';

export async function verifyText(text: string): Promise<FactCheckReport> {
  const key = BOT_API_KEY();
  if (!key) {
    throw new Error('BYEBUT_FC_BOT_API_KEY no configurada');
  }

  const { data } = await axios.post<FactCheckReport>(
    `${SIDECAR_URL}/api/v1/factcheck`,
    {
      text,
      mode: 'fast',
      max_claims: 5,
    },
    {
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      timeout: FACTCHECK_TIMEOUT_MS(),
    }
  );

  logger.info('[FactCheckBot] verify ok', {
    status: data.status,
    claims_checked: data.claims_checked,
    country: data.country,
  });
  return data;
}
