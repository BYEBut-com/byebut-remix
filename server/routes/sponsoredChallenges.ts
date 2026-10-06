/**
 * ByeBut Backend - Corporate Sponsored Challenges Routes
 *
 * Manages global corporate-sponsored disconnection challenges (Nike, Samsung, etc.).
 * Encourages kids, teens, and families to disconnect and earn real-world rewards.
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logger } from '../services/logger.js';

const router = express.Router();

router.use(requireAuth);

/**
 * DEFAULT SPONSORED CHALLENGES LIST
 * These are mock challenges supported by real corporate sponsors for digital wellness.
 */
const SPONSORED_CHALLENGES = [
  {
    id: 'nike-active-weekend',
    sponsor: 'Nike',
    logo_url: '/assets/sponsors/nike.png',
    title: 'Desafío Fin de Semana Activo',
    description:
      'Mantén tu tiempo de pantalla móvil por debajo de 2 horas en total el sábado y domingo, y haz al menos 30 minutos de actividad física.',
    duration_days: 2,
    xp_reward: 200,
    coins_reward: 100,
    reward_description: 'Cupón de 20% de descuento en Nike Store',
    terms: 'Válido para compras online en Uruguay.',
  },
  {
    id: 'samsung-sleep-well',
    sponsor: 'Samsung',
    logo_url: '/assets/sponsors/samsung.png',
    title: 'Desafío Duerme Mejor',
    description:
      'Desconéctate y bloquea tu celular a partir de las 22:00 horas durante 5 noches seguidas.',
    duration_days: 5,
    xp_reward: 350,
    coins_reward: 150,
    reward_description: 'Participación en el sorteo mensual de unos Galaxy Buds',
    terms: 'Sorteo válido para usuarios registrados en LatAm.',
  },
  {
    id: 'ceibal-digital-balance',
    sponsor: 'Plan Ceibal',
    logo_url: '/assets/sponsors/ceibal.png',
    title: 'Desafío Balance Digital Ceibal',
    description:
      'Limita el uso de redes sociales a menos de 45 minutos diarios durante 7 días escolares.',
    duration_days: 7,
    xp_reward: 500,
    coins_reward: 250,
    reward_description: 'Certificado de Bienestar Digital Oficial Ceibal',
    terms: 'Exclusivo para escuelas y estudiantes de Ceibal/ANEP.',
  },
];

/**
 * GET /api/v1/sponsored-challenges
 * List all available corporate sponsored challenges and user enrollment status
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    // Get user's organization/family to find enrolled challenges in metadata
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id, settings')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(200).json({ challenges: SPONSORED_CHALLENGES });
      return;
    }

    const enrolledList = org.settings?.enrolled_sponsored_challenges || [];

    const challengesWithStatus = SPONSORED_CHALLENGES.map((challenge) => {
      const enrollment = enrolledList.find((e: any) => e.challenge_id === challenge.id);
      return {
        ...challenge,
        status: enrollment ? enrollment.status : 'not_started',
        enrolled_at: enrollment ? enrollment.enrolled_at : null,
        progress_percentage: enrollment ? enrollment.progress_percentage || 0 : 0,
      };
    });

    res.status(200).json({ challenges: challengesWithStatus });
  })
);

/**
 * POST /api/v1/sponsored-challenges/:id/join
 * Join a sponsored challenge
 */
router.post(
  '/:id/join',
  asyncHandler(async (req: Request, res: Response) => {
    const challengeId = req.params.id;
    const userId = req.user!.id;

    const challenge = SPONSORED_CHALLENGES.find((c) => c.id === challengeId);
    if (!challenge) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Challenge not found' });
      return;
    }

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id, settings')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    const metadata = org.settings || {};
    const enrolledList = metadata.enrolled_sponsored_challenges || [];

    if (enrolledList.some((e: any) => e.challenge_id === challengeId)) {
      res
        .status(400)
        .json({ error: 'ALREADY_JOINED', message: 'You have already joined this challenge' });
      return;
    }

    enrolledList.push({
      challenge_id: challengeId,
      status: 'active',
      enrolled_at: new Date().toISOString(),
      progress_percentage: 10,
    });

    metadata.enrolled_sponsored_challenges = enrolledList;

    const { error: updateError } = await supabaseAdmin
      .from('organizations')
      .update({ settings: metadata })
      .eq('id', org.id);

    if (updateError) {
      res.status(500).json({ error: 'DB_ERROR', message: updateError.message });
      return;
    }

    res.status(200).json({ success: true, message: `Successfully joined ${challenge.title}!` });
  })
);

/**
 * POST /api/v1/sponsored-challenges/:id/complete
 * Claim reward / Complete a sponsored challenge
 */
router.post(
  '/:id/complete',
  asyncHandler(async (req: Request, res: Response) => {
    const challengeId = req.params.id;
    const userId = req.user!.id;

    const challenge = SPONSORED_CHALLENGES.find((c) => c.id === challengeId);
    if (!challenge) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Challenge not found' });
      return;
    }

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('id, settings')
      .eq('owner_user_id', userId)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    const metadata = org.settings || {};
    const enrolledList = metadata.enrolled_sponsored_challenges || [];
    const index = enrolledList.findIndex((e: any) => e.challenge_id === challengeId);

    if (index === -1) {
      res
        .status(400)
        .json({ error: 'NOT_JOINED', message: 'You have not joined this challenge yet' });
      return;
    }

    if (enrolledList[index].status === 'completed') {
      res.status(400).json({
        error: 'ALREADY_COMPLETED',
        message: 'Challenge already completed and reward claimed',
      });
      return;
    }

    // Set as completed
    enrolledList[index].status = 'completed';
    enrolledList[index].progress_percentage = 100;
    enrolledList[index].completed_at = new Date().toISOString();

    // Generate reward mock code
    const mockPromoCodes: Record<string, string> = {
      'nike-active-weekend': 'NIKE-BYEBUT-ACTIVE20',
      'samsung-sleep-well': 'SAMSUNG-BUDS-RAFFLE-ENTRY-BB',
      'ceibal-digital-balance': 'CEIBAL-CERT-WELLNESS-2026',
    };
    const promoKey: string = typeof challengeId === 'string' ? challengeId : String(challengeId);
    enrolledList[index].promo_code = mockPromoCodes[promoKey] || 'BYEBUT-REWARD';

    metadata.enrolled_sponsored_challenges = enrolledList;

    const { error: updateError } = await supabaseAdmin
      .from('organizations')
      .update({ settings: metadata })
      .eq('id', org.id);

    if (updateError) {
      res.status(500).json({ error: 'DB_ERROR', message: updateError.message });
      return;
    }

    // Award XP/Coins to the profile (using gamification system)
    logger.info(
      `[SponsoredChallenge] User completed challenge ${challengeId}, awarding ${challenge.xp_reward} XP`
    );

    res.status(200).json({
      success: true,
      message: `Congratulations! Challenge completed.`,
      reward: {
        description: challenge.reward_description,
        promo_code: enrolledList[index].promo_code,
      },
    });
  })
);

export default router;
