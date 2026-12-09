/**
 * Family Chat Routes — chat familiar persistente.
 *
 * Mismo modelo de ownership que familyCalendar/familyAgreements:
 * `owner_user_id = req.user.id` (la cuenta del adulto agrupa a los hijos
 * vía `participant_child_ids`/`sender_child_id`).
 *
 * Endpoints:
 * - GET    /conversations              lista con preview + unread_count
 * - POST   /conversations              crea conversación
 * - GET    /conversations/:id/messages historial (más viejo → más nuevo)
 * - POST   /conversations/:id/messages envía mensaje (actualiza preview)
 * - POST   /conversations/:id/read     marca leída (read_marks[userId]=now)
 */

import { Router, Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = Router();
router.use(requireAuth);
// El dev-bypass inyecta ids no-UUID ('dev-user-123') y las columnas
// owner_user_id son uuid — sin este guard Postgres devuelve 500.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
router.use((req: Request, res: Response, next) => {
  const id = (req as Request & { user?: { id?: string } }).user?.id;
  if (id && !UUID_RE.test(id)) {
    return res
      .status(400)
      .json({ error: 'INVALID_USER_ID', message: 'Sesión sin UUID de usuario' });
  }
  return next();
});

const CONV_TYPES = ['one_to_one', 'group', 'family', 'parent_child'] as const;
const MSG_TYPES = ['text', 'image', 'voice', 'file', 'location', 'system', 'reaction'] as const;

function isConvType(v: unknown): v is (typeof CONV_TYPES)[number] {
  return typeof v === 'string' && (CONV_TYPES as readonly string[]).includes(v);
}
function isMsgType(v: unknown): v is (typeof MSG_TYPES)[number] {
  return typeof v === 'string' && (MSG_TYPES as readonly string[]).includes(v);
}

function previewOf(content: string): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  return flat.length > 80 ? `${flat.slice(0, 77)}…` : flat;
}

async function ownedConversation(userId: string, id: string) {
  const { data } = await supabaseAdmin
    .from('family_chat_conversations')
    .select('*')
    .eq('id', id)
    .eq('owner_user_id', userId)
    .maybeSingle();
  return data;
}

router.get(
  '/conversations',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const { data: convs, error } = await supabaseAdmin
      .from('family_chat_conversations')
      .select('*')
      .eq('owner_user_id', userId)
      .order('last_message_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });
    if (error) return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });

    const list = convs ?? [];
    // unread_count = mensajes creados después del read_mark del usuario en esa
    // conversación. Una sola query traída y agrupada en JS (escala familiar).
    const convIds = list.map((c: any) => c.id);
    const unreadByConv = new Map<string, number>();
    if (convIds.length > 0) {
      const { data: msgs } = await supabaseAdmin
        .from('family_chat_messages')
        .select('conversation_id, created_at')
        .in('conversation_id', convIds)
        .eq('owner_user_id', userId)
        .limit(2000);
      for (const m of msgs ?? []) {
        const conv = list.find((c: any) => c.id === m.conversation_id);
        const mark = conv?.read_marks?.[userId];
        if (!mark || m.created_at > mark) {
          unreadByConv.set(m.conversation_id, (unreadByConv.get(m.conversation_id) ?? 0) + 1);
        }
      }
    }

    res.status(200).json({
      conversations: list.map((c: any) => ({
        id: c.id,
        conversation_name: c.conversation_name,
        conversation_type: c.conversation_type,
        participant_user_ids: c.participant_user_ids ?? [],
        participant_child_ids: c.participant_child_ids ?? [],
        last_message_at: c.last_message_at,
        last_message_preview: c.last_message_preview,
        is_pinned: c.is_pinned,
        unread_count: unreadByConv.get(c.id) ?? 0,
        created_at: c.created_at,
      })),
    });

    return;
  })
);

router.post(
  '/conversations',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { conversation_name, conversation_type, participant_child_ids, participant_user_ids } =
      req.body ?? {};

    const { data: conv, error } = await supabaseAdmin
      .from('family_chat_conversations')
      .insert({
        owner_user_id: userId,
        conversation_name:
          typeof conversation_name === 'string' && conversation_name.trim()
            ? conversation_name.trim().slice(0, 120)
            : 'Chat familiar',
        conversation_type: isConvType(conversation_type) ? conversation_type : 'family',
        participant_child_ids: Array.isArray(participant_child_ids)
          ? participant_child_ids.slice(0, 50)
          : [],
        participant_user_ids: Array.isArray(participant_user_ids)
          ? participant_user_ids.filter((x: unknown) => typeof x === 'string').slice(0, 50)
          : [userId],
      })
      .select()
      .single();
    if (error) return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
    res.status(201).json({ conversation: conv });

    return;
  })
);

router.get(
  '/conversations/:id/messages',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const conv = await ownedConversation(userId, String(req.params.id));
    if (!conv) return res.status(404).json({ error: 'NOT_FOUND' });

    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
    const { data: msgs, error } = await supabaseAdmin
      .from('family_chat_messages')
      .select(
        'id, conversation_id, sender_user_id, sender_child_id, content, message_type, attachments, is_edited, reply_to_message_id, created_at'
      )
      .eq('conversation_id', conv.id)
      .eq('owner_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });

    res.status(200).json({ messages: (msgs ?? []).reverse() });

    return;
  })
);

router.post(
  '/conversations/:id/messages',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const conv = await ownedConversation(userId, String(req.params.id));
    if (!conv) return res.status(404).json({ error: 'NOT_FOUND' });

    const { content, message_type, sender_child_id, reply_to_message_id } = req.body ?? {};
    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'VALIDATION', message: 'content requerido' });
    }
    const now = new Date().toISOString();

    const { data: msg, error } = await supabaseAdmin
      .from('family_chat_messages')
      .insert({
        conversation_id: conv.id,
        owner_user_id: userId,
        sender_user_id: userId,
        sender_child_id: typeof sender_child_id === 'string' ? sender_child_id : null,
        content: content.trim().slice(0, 4000),
        message_type: isMsgType(message_type) ? message_type : 'text',
        reply_to_message_id: typeof reply_to_message_id === 'string' ? reply_to_message_id : null,
      })
      .select(
        'id, conversation_id, sender_user_id, sender_child_id, content, message_type, attachments, is_edited, reply_to_message_id, created_at'
      )
      .single();
    if (error) return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });

    // Preview + orden en la lista de conversaciones
    await supabaseAdmin
      .from('family_chat_conversations')
      .update({
        last_message_at: now,
        last_message_preview: previewOf(content),
        updated_at: now,
      })
      .eq('id', conv.id);

    res.status(201).json({ message: msg });

    return;
  })
);

router.post(
  '/conversations/:id/read',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const conv = await ownedConversation(userId, String(req.params.id));
    if (!conv) return res.status(404).json({ error: 'NOT_FOUND' });

    const marks = { ...(conv.read_marks ?? {}), [userId]: new Date().toISOString() };
    const { error } = await supabaseAdmin
      .from('family_chat_conversations')
      .update({ read_marks: marks, updated_at: new Date().toISOString() })
      .eq('id', conv.id);
    if (error) return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
    res.status(200).json({ ok: true });

    return;
  })
);

export default router;
