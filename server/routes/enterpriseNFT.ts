/**
 * ByeBut Backend — Enterprise NFT Routes
 *
 * Rutas B2B para organizaciones enterprise:
 *  POST /api/v1/enterprise/bulk-mint   → Mint batch de miners para empleados
 *  GET  /api/v1/enterprise/team-stats  → Métricas ESG agregadas del equipo
 *  GET  /api/v1/enterprise/team-miners → Lista de todos los miners del equipo
 */

import { Router, Request, Response } from 'express';
import { logger } from '../services/logger.js';
import { nftMintingService } from '../services/nftMinting.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export const enterpriseNFTRouter = Router();

// ─── Resolución de org por membresía (mismo patrón que tasacion.ts) ──────────
// Antes leía req.user.organizationId que authenticateUser nunca puebla →
// orgId undefined y minting sin scope. Ahora: org_id explícito (body/query)
// validado contra membresía, o la primera org del usuario.

type SessionOrg = { id: string; name: string | null; role: string };

async function memberOrgsForUser(userId: string): Promise<SessionOrg[]> {
  const [{ data: owned }, { data: memberships }] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('id, name')
      .or(`owner_id.eq.${userId},owner_user_id.eq.${userId}`),
    supabaseAdmin
      .from('organization_members')
      .select('org_id, role, organizations(id, name)')
      .eq('user_id', userId)
      .not('accepted_at', 'is', null),
  ]);

  const orgs: SessionOrg[] = (owned ?? []).map((o: any) => ({
    id: o.id,
    name: o.name ?? null,
    role: 'owner',
  }));
  const seen = new Set(orgs.map((o) => o.id));
  for (const m of memberships ?? []) {
    const org = (m as any).organizations;
    if (org && !seen.has(org.id)) {
      seen.add(org.id);
      orgs.push({ id: org.id, name: org.name ?? null, role: m.role });
    }
  }
  return orgs;
}

/**
 * Resuelve la org del request autenticado. `write` exige rol owner/admin
 * (bulk-mint tiene costo real: crea NFTs on-chain). null + respuesta enviada
 * si no hay acceso.
 */
async function resolveOrg(
  req: Request,
  res: Response,
  opts: { write: boolean }
): Promise<SessionOrg | null> {
  const userId = (req as AuthenticatedRequest).user?.id;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }

  const requested =
    typeof (req.body as any)?.org_id === 'string'
      ? (req.body as any).org_id
      : typeof req.query.org_id === 'string'
        ? req.query.org_id
        : null;

  const orgs = await memberOrgsForUser(userId);
  const org = requested ? orgs.find((o) => o.id === requested) : orgs[0];

  if (requested && !org) {
    res.status(403).json({ error: 'No sos miembro de esa organización' });
    return null;
  }
  if (!org) {
    res.status(404).json({ error: 'No pertenecés a ninguna organización' });
    return null;
  }
  if (opts.write && org.role !== 'owner' && org.role !== 'admin') {
    res.status(403).json({ error: 'Se requiere rol owner o admin para mintear' });
    return null;
  }
  return org;
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface BulkMintEmployee {
  walletAddress: string;
  co2Grams: number;
  employeeName: string;
  email?: string;
}

interface BulkMintResult {
  employeeName: string;
  walletAddress: string;
  tokenId: string;
  status: 'minted' | 'error';
  errorMsg?: string;
}

// ─── POST /api/v1/enterprise/bulk-mint ────────────────────────────────────────

enterpriseNFTRouter.post('/bulk-mint', async (req: Request, res: Response) => {
  const org = await resolveOrg(req, res, { write: true });
  if (!org) return;
  const orgId = org.id;
  const { employees }: { employees: BulkMintEmployee[] } = req.body;

  if (!employees || !Array.isArray(employees) || employees.length === 0) {
    return res.status(400).json({ error: 'Se requiere un array de empleados' });
  }

  if (employees.length > 1000) {
    return res.status(400).json({ error: 'Máximo 1000 miners por batch' });
  }

  logger.info(`[EnterpriseNFT] Bulk mint iniciado: ${employees.length} empleados, org=${orgId}`);

  const results: BulkMintResult[] = [];
  let mintedCount = 0;
  let errorCount = 0;

  for (const emp of employees) {
    try {
      // Validación básica de wallet address
      if (
        !emp.walletAddress ||
        !emp.walletAddress.startsWith('0x') ||
        emp.walletAddress.length !== 42
      ) {
        results.push({
          employeeName: emp.employeeName,
          walletAddress: emp.walletAddress,
          tokenId: '',
          status: 'error',
          errorMsg: 'Wallet address inválida',
        });
        errorCount++;
        continue;
      }

      // Mintear NFT via el servicio existente
      const nft = await nftMintingService.mintFromCredits({
        userId: `enterprise-${orgId ?? 'unknown'}-${emp.walletAddress.slice(2, 10)}`,
        organizationId: orgId ?? 'enterprise',
        co2Grams: emp.co2Grams,
        hoursDisconnected: emp.co2Grams / 10, // estimado
        devicesCount: 1,
        customName: `${emp.employeeName} Corporate Miner`,
      });

      // Opcional: guardar asociación empleado → tokenId en Supabase
      const { error: insertError } = await supabaseAdmin.from('enterprise_nft_assignments').insert({
        org_id: orgId,
        employee_name: emp.employeeName,
        employee_email: emp.email ?? null,
        wallet_address: emp.walletAddress,
        token_id: nft.tokenId,
        co2_grams: emp.co2Grams,
        minted_at: new Date().toISOString(),
      });

      if (insertError) {
        // Tabla puede no existir aún — no bloqueamos el mint
        logger.warn(
          `[EnterpriseNFT] No se pudo guardar en enterprise_nft_assignments: ${insertError.message}`
        );
      }

      results.push({
        employeeName: emp.employeeName,
        walletAddress: emp.walletAddress,
        tokenId: nft.tokenId,
        status: 'minted',
      });

      mintedCount++;
      logger.info(`[EnterpriseNFT] Minted token #${nft.tokenId} → ${emp.employeeName}`);
    } catch (err: any) {
      logger.error(`[EnterpriseNFT] Error minteando para ${emp.employeeName}:`, err);
      results.push({
        employeeName: emp.employeeName,
        walletAddress: emp.walletAddress,
        tokenId: '',
        status: 'error',
        errorMsg: err?.message ?? 'Error interno',
      });
      errorCount++;
    }
  }

  logger.info(`[EnterpriseNFT] Bulk mint completado: ${mintedCount} OK, ${errorCount} errores`);

  return res.json({
    success: true,
    summary: {
      total: employees.length,
      minted: mintedCount,
      errors: errorCount,
    },
    results,
    tokenIds: results.filter((r) => r.status === 'minted').map((r) => r.tokenId),
  });
});

// ─── GET /api/v1/enterprise/team-stats ───────────────────────────────────────

enterpriseNFTRouter.get('/team-stats', async (req: Request, res: Response) => {
  const org = await resolveOrg(req, res, { write: false });
  if (!org) return;
  const orgId = org.id;

  try {
    // Obtener métricas agregadas de los miners del equipo
    const { data: org, error } = await supabaseAdmin
      .from('organizations')
      .select('settings')
      .eq('id', orgId)
      .single();

    if (error || !org) {
      return res.status(404).json({ error: 'Organización no encontrada' });
    }

    const metadata = org.settings || {};
    const miners = (metadata.carbon_miners || []) as any[];

    const activeMiners = miners.filter((m) => m.status === 'active' && !m.isRetired);

    const stats = {
      totalMiners: activeMiners.length,
      totalCO2AvoidedKg: activeMiners.reduce((s: number, m: any) => s + (m.co2Kg ?? 0), 0),
      totalEnergySavedKWh: activeMiners.reduce(
        (s: number, m: any) => s + (m.energySavedKWh ?? 0),
        0
      ),
      totalDailyYieldUSD: activeMiners.reduce((s: number, m: any) => s + (m.dailyYieldUSD ?? 0), 0),
      byRarity: {
        Genesis: activeMiners.filter((m: any) => m.rarity === 'Genesis').length,
        Premium: activeMiners.filter((m: any) => m.rarity === 'Premium').length,
        Standard: activeMiners.filter((m: any) => m.rarity === 'Standard').length,
        Starter: activeMiners.filter((m: any) => m.rarity === 'Starter').length,
      },
    };

    return res.json({ success: true, stats });
  } catch (err: any) {
    logger.error('[EnterpriseNFT] Error obteniendo team-stats:', err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// ─── GET /api/v1/enterprise/team-miners ──────────────────────────────────────

enterpriseNFTRouter.get('/team-miners', async (req: Request, res: Response) => {
  const org = await resolveOrg(req, res, { write: false });
  if (!org) return;
  const orgId = org.id;

  try {
    const { data: assignments, error } = await supabaseAdmin
      .from('enterprise_nft_assignments')
      .select('*')
      .eq('org_id', orgId)
      .order('minted_at', { ascending: false });

    if (error) {
      // Tabla puede no existir aún, devolver array vacío
      return res.json({ success: true, miners: [] });
    }

    return res.json({
      success: true,
      miners: (assignments ?? []).map((a: any) => ({
        employeeName: a.employee_name,
        tokenId: a.token_id,
        walletAddress: a.wallet_address,
        co2Kg: a.co2_grams / 1000,
        mintedAt: a.minted_at,
      })),
    });
  } catch (err: any) {
    logger.error('[EnterpriseNFT] Error obteniendo team-miners:', err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  }
});
