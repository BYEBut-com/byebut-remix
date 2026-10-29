/**
 * ByeBut Backend - Content Management Routes
 *
 * Purpose:
 * - Blog content management
 * - PDF guides delivery
 * - Content categories and tags
 * - Content analytics
 *
 * Endpoints:
 *   GET    /api/content/blog/posts              - List blog posts
 *   GET    /api/content/blog/posts/:id          - Get single blog post
 *   POST   /api/content/blog/posts              - Create blog post (admin)
 *   PUT    /api/content/blog/posts/:id          - Update blog post (admin)
 *   DELETE /api/content/blog/posts/:id          - Delete blog post (admin)
 *   GET    /api/content/guides                  - List PDF guides
 *   GET    /api/content/guides/:id               - Get guide download link
 *   POST   /api/content/guides                  - Create guide (admin)
 *   GET    /api/content/categories              - List content categories
 *   GET    /api/content/tags                    - List content tags
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateBody, schemas } from '../middleware/validation.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getDownloadUrl } from '../services/storageR2.js';

const router = express.Router();

// Public routes (no auth required for reading content)
router.get('/blog/posts', async (req: Request, res: Response) => {
  try {
    const { category, tag, limit = 10, offset = 0, published = true } = req.query;

    let query = supabaseAdmin
      .from('blog_posts')
      .select(
        `
        *,
        categories!inner(name, slug),
        tags!inner(name, slug)
      `
      )
      .eq('published', published === 'true')
      .order('published_at', { ascending: false })
      .range(Number(offset), Number(offset) + Number(limit) - 1);

    if (category) {
      query = query.eq('categories.slug', category);
    }

    if (tag) {
      query = query.eq('tags.slug', tag);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[Content] Blog posts error:', error);
      res.status(400).json({ error: 'QUERY_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ posts: data || [] });
  } catch (error) {
    console.error('[Content] Blog posts error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch blog posts' });
  }
});

router.get('/blog/posts/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabaseAdmin
      .from('blog_posts')
      .select(
        `
        *,
        categories(name, slug),
        tags(name, slug)
      `
      )
      .eq('id', id)
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Blog post not found' });
      return;
    }

    // Increment view count
    await supabaseAdmin
      .from('blog_posts')
      .update({ view_count: (data.view_count || 0) + 1 })
      .eq('id', id);

    res.status(200).json({ post: data });
  } catch (error) {
    console.error('[Content] Blog post error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch blog post' });
  }
});

// Admin routes (require authentication)
router.post('/blog/posts', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const {
      title,
      content,
      excerpt,
      category_id,
      tag_ids,
      featured_image,
      published,
      published_at,
    } = req.body;
    const userId = req.user!.id;

    // Generate slug from title
    const slug = title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const { data, error } = await supabaseAdmin
      .from('blog_posts')
      .insert({
        title,
        slug,
        content,
        excerpt,
        category_id,
        featured_image,
        published: published || false,
        published_at: published_at || (published ? new Date().toISOString() : null),
        author_id: userId,
        view_count: 0,
      })
      .select()
      .single();

    if (error) {
      console.error('[Content] Create blog post error:', error);
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    // Associate tags if provided
    if (tag_ids && tag_ids.length > 0) {
      const tagAssociations = tag_ids.map((tag_id: string) => ({
        post_id: data.id,
        tag_id,
      }));

      await supabaseAdmin.from('blog_post_tags').insert(tagAssociations);
    }

    res.status(201).json({ post: data });
  } catch (error) {
    console.error('[Content] Create blog post error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create blog post' });
  }
});

router.put('/blog/posts/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const { data, error } = await supabaseAdmin
      .from('blog_posts')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Blog post not found' });
      return;
    }

    res.status(200).json({ post: data });
  } catch (error) {
    console.error('[Content] Update blog post error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update blog post' });
  }
});

router.delete('/blog/posts/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { error } = await supabaseAdmin.from('blog_posts').delete().eq('id', id);

    if (error) {
      console.error('[Content] Delete blog post error:', error);
      res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ message: 'Blog post deleted successfully' });
  } catch (error) {
    console.error('[Content] Delete blog post error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to delete blog post' });
  }
});

// PDF Guides routes
router.get('/guides', async (req: Request, res: Response) => {
  try {
    const { category, free = true } = req.query;

    let query = supabaseAdmin
      .from('pdf_guides')
      .select('*')
      .eq('published', true)
      .eq('free', free === 'true')
      .order('created_at', { ascending: false });

    if (category) {
      query = query.eq('category', category);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[Content] PDF guides error:', error);
      res.status(400).json({ error: 'QUERY_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ guides: data || [] });
  } catch (error) {
    console.error('[Content] PDF guides error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch PDF guides' });
  }
});

router.get('/guides/:id/download', requireAuth, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const { data: guide, error: guideError } = await supabaseAdmin
      .from('pdf_guides')
      .select('*')
      .eq('id', id)
      .single();

    if (guideError || !guide) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Guide not found' });
      return;
    }

    // Check if user has access (free guides or paid subscriber)
    if (!guide.free) {
      // Check if user has active subscription
      const { data: subscription } = await supabaseAdmin
        .from('subscriptions')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .single();

      if (!subscription) {
        res
          .status(403)
          .json({ error: 'FORBIDDEN', message: 'Premium guide requires active subscription' });
        return;
      }
    }

    // Generate presigned URL for download using R2 storage
    const downloadUrl = await getDownloadUrl(guide.file_key, 3600);

    // Log download
    await supabaseAdmin.from('guide_downloads').insert({
      guide_id: id,
      user_id: userId,
    });

    res.status(200).json({ downloadUrl, fileName: guide.file_name });
  } catch (error) {
    console.error('[Content] Guide download error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate download link' });
  }
});

router.post('/guides', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { title, description, price, category, file_key, file_name, free = true } = req.body;

    const { data, error } = await supabaseAdmin
      .from('pdf_guides')
      .insert({
        title,
        description,
        price,
        category,
        file_key,
        file_name,
        free,
        published: true,
        download_count: 0,
      })
      .select()
      .single();

    if (error) {
      console.error('[Content] Create guide error:', error);
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    res.status(201).json({ guide: data });
  } catch (error) {
    console.error('[Content] Create guide error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create guide' });
  }
});

// Categories and tags
router.get('/categories', async (req: Request, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('content_categories')
      .select('*')
      .order('name');

    if (error) {
      console.error('[Content] Categories error:', error);
      res.status(400).json({ error: 'QUERY_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ categories: data || [] });
  } catch (error) {
    console.error('[Content] Categories error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch categories' });
  }
});

router.get('/tags', async (req: Request, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin.from('content_tags').select('*').order('name');

    if (error) {
      console.error('[Content] Tags error:', error);
      res.status(400).json({ error: 'QUERY_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ tags: data || [] });
  } catch (error) {
    console.error('[Content] Tags error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch tags' });
  }
});

export default router;
