/**
 * Family Calendar Routes
 * Endpoints for family calendar (FASE 5)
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
    const { data: events, error } = await supabaseAdmin
      .from('family_calendar')
      .select('*')
      .eq('parent_user_id', userId)
      .order('start_time', { ascending: true });
    if (error) return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
    res.status(200).json({ events: events || [] });

    return;
  })
);

router.post(
  '/',
  validateBody([
    rules.string('title', true, 1, 200),
    rules.enum(
      'event_type',
      ['study_session', 'family_activity', 'curfew_adjustment', 'vacation', 'special_event'],
      true
    ),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const {
      title,
      description,
      event_type,
      start_time,
      end_time,
      is_all_day,
      participant_child_ids,
      special_rules,
    } = req.body;
    const { data: event, error } = await supabaseAdmin
      .from('family_calendar')
      .insert({
        family_id: userId,
        parent_user_id: userId,
        title,
        description,
        event_type,
        start_time,
        end_time,
        is_all_day: is_all_day || false,
        participant_child_ids: participant_child_ids || [],
        special_rules: special_rules || {},
        status: 'scheduled',
      })
      .select()
      .single();
    if (error) return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
    res.status(201).json({ message: 'Calendar event created successfully', event });

    return;
  })
);

router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { data: event, error } = await supabaseAdmin
      .from('family_calendar')
      .update({ ...req.body, parent_user_id: userId })
      .eq('id', req.params.id)
      .eq('parent_user_id', userId)
      .select()
      .maybeSingle();
    if (error) return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
    if (!event)
      return res.status(404).json({ error: 'UPDATE_FAILED', message: 'Resource not found' });
    res.status(200).json({ message: 'Calendar event updated successfully', event });

    return;
  })
);

router.delete(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { data: event, error } = await supabaseAdmin
      .from('family_calendar')
      .delete()
      .eq('id', req.params.id)
      .eq('parent_user_id', userId)
      .select('id')
      .maybeSingle();
    if (error) return res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
    if (!event)
      return res.status(404).json({ error: 'DELETE_FAILED', message: 'Resource not found' });
    res.status(200).json({ message: 'Calendar event deleted successfully' });

    return;
  })
);

export default router;
