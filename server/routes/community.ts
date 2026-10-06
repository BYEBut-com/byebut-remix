/**
 * ByeBut Backend - Community Features Routes
 *
 * Purpose:
 * - Community groups management
 * - Chat/messaging functionality
 * - Member management
 * - Community engagement metrics
 *
 * Endpoints:
 *   GET    /api/community/groups                    - List community groups
 *   GET    /api/community/groups/:id                - Get group details
 *   POST   /api/community/groups                    - Create group (admin)
 *   POST   /api/community/groups/:id/join           - Join group
 *   POST   /api/community/groups/:id/leave          - Leave group
 *   GET    /api/community/groups/:id/messages       - Get group messages
 *   POST   /api/community/groups/:id/messages       - Send message
 *   GET    /api/community/groups/:id/members        - Get group members
 *   POST   /api/community/groups/:id/members        - Invite member (admin)
 *   DELETE /api/community/groups/:id/members/:userId - Remove member (admin)
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateBody, schemas } from '../middleware/validation.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

// All community routes require authentication
router.use(requireAuth);

// Groups routes
router.get('/groups', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { type = 'public' } = req.query;

    // Get groups where user is member
    const { data: memberGroups, error: memberError } = await supabaseAdmin
      .from('community_members')
      .select(
        `
        role,
        joined_at,
        community_groups (
          id,
          name,
          description,
          type,
          member_count,
          created_at,
          updated_at
        )
      `
      )
      .eq('user_id', userId)
      .eq('community_groups.type', type);

    if (memberError) {
      console.error('[Community] Member groups error:', memberError);
      res.status(400).json({ error: 'QUERY_FAILED', message: memberError.message });
      return;
    }

    // Get public groups available to join
    const { data: publicGroups, error: publicError } = await supabaseAdmin
      .from('community_groups')
      .select('*')
      .eq('type', 'public')
      .order('member_count', { ascending: false });

    if (publicError) {
      console.error('[Community] Public groups error:', publicError);
      res.status(400).json({ error: 'QUERY_FAILED', message: publicError.message });
      return;
    }

    // Filter out groups user is already member of
    const memberGroupIds = (memberGroups || []).map((m: any) => m.community_groups.id);
    const availableGroups = (publicGroups || []).filter((g: any) => !memberGroupIds.includes(g.id));

    res.status(200).json({
      memberGroups: (memberGroups || []).map((m: any) => ({
        ...m.community_groups,
        userRole: m.role,
        joinedAt: m.joined_at,
      })),
      availableGroups,
    });
  } catch (error) {
    console.error('[Community] Groups error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch groups' });
  }
});

router.get('/groups/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Check if user is member
    const { data: membership, error: membershipError } = await supabaseAdmin
      .from('community_members')
      .select('*')
      .eq('user_id', userId)
      .eq('group_id', id)
      .single();

    if (membershipError && membershipError.code !== 'PGRST116') {
      console.error('[Community] Membership check error:', membershipError);
      res.status(400).json({ error: 'QUERY_FAILED', message: membershipError.message });
      return;
    }

    // If private group and not member, deny access
    if (!membership) {
      const { data: group } = await supabaseAdmin
        .from('community_groups')
        .select('type')
        .eq('id', id)
        .single();

      if (group?.type === 'private') {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Private group - join to access' });
        return;
      }
    }

    const { data, error } = await supabaseAdmin
      .from('community_groups')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Group not found' });
      return;
    }

    res.status(200).json({
      group: {
        ...data,
        isMember: !!membership,
        userRole: membership?.role || null,
      },
    });
  } catch (error) {
    console.error('[Community] Group error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch group' });
  }
});

router.post('/groups', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { name, description, type = 'public', max_members } = req.body;
    const userId = req.user!.id;

    // Generate slug from name
    const slug = name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const { data, error } = await supabaseAdmin
      .from('community_groups')
      .insert({
        name,
        slug,
        description,
        type,
        max_members: max_members || null,
        member_count: 0,
        created_by: userId,
      })
      .select()
      .single();

    if (error) {
      console.error('[Community] Create group error:', error);
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    // Add creator as admin
    await supabaseAdmin.from('community_members').insert({
      user_id: userId,
      group_id: data.id,
      role: 'admin',
    });

    // Update member count
    await supabaseAdmin.from('community_groups').update({ member_count: 1 }).eq('id', data.id);

    res.status(201).json({ group: data });
  } catch (error) {
    console.error('[Community] Create group error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create group' });
  }
});

router.post('/groups/:id/join', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Check if group exists and is public
    const { data: group, error: groupError } = await supabaseAdmin
      .from('community_groups')
      .select('*')
      .eq('id', id)
      .single();

    if (groupError || !group) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Group not found' });
      return;
    }

    if (group.type !== 'public') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Cannot join private group' });
      return;
    }

    // Check if already member
    const { data: existingMember } = await supabaseAdmin
      .from('community_members')
      .select('*')
      .eq('user_id', userId)
      .eq('group_id', id)
      .single();

    if (existingMember) {
      res.status(400).json({ error: 'ALREADY_MEMBER', message: 'Already a member of this group' });
      return;
    }

    // Check max members limit
    if (group.max_members && group.member_count >= group.max_members) {
      res.status(400).json({ error: 'GROUP_FULL', message: 'Group is full' });
      return;
    }

    // Add member
    const { error: joinError } = await supabaseAdmin.from('community_members').insert({
      user_id: userId,
      group_id: id,
      role: 'member',
    });

    if (joinError) {
      console.error('[Community] Join group error:', joinError);
      res.status(400).json({ error: 'JOIN_FAILED', message: joinError.message });
      return;
    }

    // Update member count
    await supabaseAdmin
      .from('community_groups')
      .update({ member_count: group.member_count + 1 })
      .eq('id', id);

    res.status(200).json({ message: 'Successfully joined group' });
  } catch (error) {
    console.error('[Community] Join group error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to join group' });
  }
});

router.post('/groups/:id/leave', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Check if member
    const { data: membership } = await supabaseAdmin
      .from('community_members')
      .select('*')
      .eq('user_id', userId)
      .eq('group_id', id)
      .single();

    if (!membership) {
      res.status(400).json({ error: 'NOT_MEMBER', message: 'Not a member of this group' });
      return;
    }

    // Remove member
    const { error } = await supabaseAdmin
      .from('community_members')
      .delete()
      .eq('user_id', userId)
      .eq('group_id', id);

    if (error) {
      console.error('[Community] Leave group error:', error);
      res.status(400).json({ error: 'LEAVE_FAILED', message: error.message });
      return;
    }

    // Update member count
    const { data: group } = await supabaseAdmin
      .from('community_groups')
      .select('member_count')
      .eq('id', id)
      .single();

    if (group && group.member_count > 0) {
      await supabaseAdmin
        .from('community_groups')
        .update({ member_count: group.member_count - 1 })
        .eq('id', id);
    }

    res.status(200).json({ message: 'Successfully left group' });
  } catch (error) {
    console.error('[Community] Leave group error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to leave group' });
  }
});

// Messages routes
router.get('/groups/:id/messages', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const { limit = 50, offset = 0 } = req.query;

    // Check if member
    const { data: membership } = await supabaseAdmin
      .from('community_members')
      .select('*')
      .eq('user_id', userId)
      .eq('group_id', id)
      .single();

    if (!membership) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Must be member to view messages' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('community_messages')
      .select(
        `
        *,
        author:profiles!author_id (
          id,
          display_name,
          avatar_url
        )
      `
      )
      .eq('group_id', id)
      .order('created_at', { ascending: false })
      .range(Number(offset), Number(offset) + Number(limit) - 1);

    if (error) {
      console.error('[Community] Messages error:', error);
      res.status(400).json({ error: 'QUERY_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ messages: data || [] });
  } catch (error) {
    console.error('[Community] Messages error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch messages' });
  }
});

router.post('/groups/:id/messages', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const { content, message_type = 'text' } = req.body;

    // Check if member
    const { data: membership } = await supabaseAdmin
      .from('community_members')
      .select('*')
      .eq('user_id', userId)
      .eq('group_id', id)
      .single();

    if (!membership) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Must be member to send messages' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('community_messages')
      .insert({
        group_id: id,
        author_id: userId,
        content,
        message_type,
      })
      .select()
      .single();

    if (error) {
      console.error('[Community] Send message error:', error);
      res.status(400).json({ error: 'SEND_FAILED', message: error.message });
      return;
    }

    res.status(201).json({ message: data });
  } catch (error) {
    console.error('[Community] Send message error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to send message' });
  }
});

// Members routes
router.get('/groups/:id/members', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    // Check if member
    const { data: membership } = await supabaseAdmin
      .from('community_members')
      .select('*')
      .eq('user_id', userId)
      .eq('group_id', id)
      .single();

    if (!membership) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Must be member to view members' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('community_members')
      .select(
        `
        role,
        joined_at,
        user:profiles!user_id (
          id,
          display_name,
          avatar_url,
          created_at
        )
      `
      )
      .eq('group_id', id)
      .order('joined_at', { ascending: false });

    if (error) {
      console.error('[Community] Members error:', error);
      res.status(400).json({ error: 'QUERY_FAILED', message: error.message });
      return;
    }

    res.status(200).json({
      members: (data || []).map((m: any) => ({
        ...m.user,
        role: m.role,
        joinedAt: m.joined_at,
      })),
    });
  } catch (error) {
    console.error('[Community] Members error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch members' });
  }
});

router.post(
  '/groups/:id/members',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { user_id, role = 'member' } = req.body;

      // Check if already member
      const { data: existingMember } = await supabaseAdmin
        .from('community_members')
        .select('*')
        .eq('user_id', user_id)
        .eq('group_id', id)
        .single();

      if (existingMember) {
        res.status(400).json({ error: 'ALREADY_MEMBER', message: 'User is already a member' });
        return;
      }

      const { error } = await supabaseAdmin.from('community_members').insert({
        user_id,
        group_id: id,
        role,
      });

      if (error) {
        console.error('[Community] Add member error:', error);
        res.status(400).json({ error: 'ADD_FAILED', message: error.message });
        return;
      }

      // Update member count
      const { data: group } = await supabaseAdmin
        .from('community_groups')
        .select('member_count')
        .eq('id', id)
        .single();

      if (group) {
        await supabaseAdmin
          .from('community_groups')
          .update({ member_count: group.member_count + 1 })
          .eq('id', id);
      }

      res.status(201).json({ message: 'Member added successfully' });
    } catch (error) {
      console.error('[Community] Add member error:', error);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to add member' });
    }
  }
);

router.delete(
  '/groups/:id/members/:userId',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const { id, userId } = req.params;

      const { error } = await supabaseAdmin
        .from('community_members')
        .delete()
        .eq('user_id', userId)
        .eq('group_id', id);

      if (error) {
        console.error('[Community] Remove member error:', error);
        res.status(400).json({ error: 'REMOVE_FAILED', message: error.message });
        return;
      }

      // Update member count
      const { data: group } = await supabaseAdmin
        .from('community_groups')
        .select('member_count')
        .eq('id', id)
        .single();

      if (group && group.member_count > 0) {
        await supabaseAdmin
          .from('community_groups')
          .update({ member_count: group.member_count - 1 })
          .eq('id', id);
      }

      res.status(200).json({ message: 'Member removed successfully' });
    } catch (error) {
      console.error('[Community] Remove member error:', error);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to remove member' });
    }
  }
);

export default router;
