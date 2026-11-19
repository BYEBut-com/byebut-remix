/**
 * Special Modes Routes
 * Endpoints for managing special modes (FASE 5)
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
    const { data: modes, error } = await supabaseAdmin
      .from('special_modes')
      .select('*')
      .eq('parent_user_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (error) return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
    res.status(200).json({ modes: modes || [] });

    return;
  })
);

router.post(
  '/',
  validateBody([
    rules.enum(
      'mode_type',
      [
        'study_mode',
        'vacation_mode',
        'guest_mode',
        'emergency_mode',
        'quiet_hours',
        'bedtime_mode',
      ],
      true
    ),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const {
      mode_type,
      mode_config,
      applies_to_device_ids,
      applies_to_child_ids,
      start_time,
      end_time,
      is_permanent,
    } = req.body;
    const { data: mode, error } = await supabaseAdmin
      .from('special_modes')
      .insert({
        family_id: userId,
        parent_user_id: userId,
        mode_type,
        mode_config: mode_config || {},
        applies_to_device_ids,
        applies_to_child_ids,
        start_time,
        end_time,
        is_permanent: is_permanent || false,
        is_active: true,
        override_rules: {},
      })
      .select()
      .single();
    if (error) return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
    res.status(201).json({ message: 'Special mode created successfully', mode });

    return;
  })
);

router.put(
  '/:id/activate',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { data: mode, error } = await supabaseAdmin
      .from('special_modes')
      .update({ is_active: true })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) return res.status(400).json({ error: 'ACTIVATE_FAILED', message: error.message });
    res.status(200).json({ message: 'Special mode activated', mode });

    return;
  })
);

router.put(
  '/:id/deactivate',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const { data: mode, error } = await supabaseAdmin
      .from('special_modes')
      .update({ is_active: false })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) return res.status(400).json({ error: 'DEACTIVATE_FAILED', message: error.message });
    res.status(200).json({ message: 'Special mode deactivated', mode });

    return;
  })
);

export default router;
