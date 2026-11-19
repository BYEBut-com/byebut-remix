/**
 * Family Agreements Routes
 * Endpoints for family agreements (FASE 6)
 */
import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';

const router = express.Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { data: agreements, error } = await supabaseAdmin
      .from('family_agreements')
      .select('*')
      .eq('parent_user_id', userId)
      .order('created_at', { ascending: false });
    if (error) return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
    res.status(200).json({ agreements: agreements || [] });

    return;
  })
);

router.post(
  '/',
  validateBody([
    rules.string('title', true, 1, 200),
    rules.enum(
      'agreement_type',
      ['screen_time_contract', 'behavior_agreement', 'device_usage_policy', 'chore_exchange'],
      true
    ),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { title, description, agreement_type, participant_child_ids, terms } = req.body;
    const { data: agreement, error } = await supabaseAdmin
      .from('family_agreements')
      .insert({
        family_id: userId,
        parent_user_id: userId,
        title,
        description,
        agreement_type,
        participant_child_ids,
        terms: terms || {},
        status: 'draft',
      })
      .select()
      .single();
    if (error) return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
    res.status(201).json({ message: 'Family agreement created successfully', agreement });

    return;
  })
);

router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { data: agreement, error } = await supabaseAdmin
      .from('family_agreements')
      .update({ ...req.body, parent_user_id: userId })
      .eq('id', req.params.id)
      .eq('parent_user_id', userId)
      .select()
      .maybeSingle();
    if (error) return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
    if (!agreement)
      return res.status(404).json({ error: 'UPDATE_FAILED', message: 'Resource not found' });
    res.status(200).json({ message: 'Family agreement updated successfully', agreement });

    return;
  })
);

export default router;
