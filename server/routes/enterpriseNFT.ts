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

export const enterpriseNFTRouter = Router();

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
  const orgId = (req as any).user?.organizationId;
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
  const orgId = (req as any).user?.organizationId;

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
  const orgId = (req as any).user?.organizationId;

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
