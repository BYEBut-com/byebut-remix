/**
 * Media Studio — persistencia de proyectos y assets (Video Studio vertical).
 *
 * Los binarios viven en Supabase Storage (bucket privado `media-assets`),
 * las filas en media_projects / media_assets. Las URLs de lectura son
 * firmadas (signed URLs, TTL 1h) — el bucket nunca es público.
 *
 * Ownership: todas las funciones reciben ownerUserId y filtran por él —
 * la autorización es del caller (rutas con authenticateUser).
 */

import { randomUUID } from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';

const BUCKET = 'media-assets';
const SIGNED_URL_TTL_S = 3600;

let bucketEnsured = false;

/** Crea el bucket privado una sola vez por proceso (idempotente). */
async function ensureBucket(): Promise<void> {
  if (bucketEnsured) return;
  const { data: buckets, error: listError } = await supabaseAdmin.storage.listBuckets();
  if (listError) throw new Error(`Failed to list storage buckets: ${listError.message}`);
  if (!buckets?.some((b) => b.name === BUCKET)) {
    const { error } = await supabaseAdmin.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: 50 * 1024 * 1024, // 50MB — suficiente para video corto
    });
    if (error) throw new Error(`Failed to create ${BUCKET} bucket: ${error.message}`);
  }
  bucketEnsured = true;
}

// ─── Projects ────────────────────────────────────────────────────────────────

export async function createProject(
  ownerUserId: string,
  input: { name: string; description?: string; organization_id?: string }
) {
  const { data, error } = await supabaseAdmin
    .from('media_projects')
    .insert({
      owner_user_id: ownerUserId,
      organization_id: input.organization_id || null,
      name: input.name.trim(),
      description: input.description || null,
    })
    .select()
    .single();
  if (error) throw new Error(`PROJECT_INSERT_FAILED: ${error.message}`);
  return data;
}

export async function listProjects(ownerUserId: string) {
  const { data, error } = await supabaseAdmin
    .from('media_projects')
    .select('id, name, description, status, organization_id, created_at, updated_at')
    .eq('owner_user_id', ownerUserId)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(`PROJECT_LIST_FAILED: ${error.message}`);
  return data || [];
}

export async function updateProject(
  ownerUserId: string,
  projectId: string,
  input: { name?: string; description?: string | null; timeline_state?: unknown }
) {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.description !== undefined) patch.description = input.description;
  if (input.timeline_state !== undefined) patch.timeline_state = input.timeline_state;
  if (Object.keys(patch).length === 0) return getProject(ownerUserId, projectId);

  const { data, error } = await supabaseAdmin
    .from('media_projects')
    .update(patch)
    .eq('id', projectId)
    .eq('owner_user_id', ownerUserId)
    .select()
    .maybeSingle();
  if (error) throw new Error(`PROJECT_UPDATE_FAILED: ${error.message}`);
  return data;
}

export async function getProject(ownerUserId: string, projectId: string) {
  const { data, error } = await supabaseAdmin
    .from('media_projects')
    .select('*')
    .eq('id', projectId)
    .eq('owner_user_id', ownerUserId)
    .maybeSingle();
  if (error) throw new Error(`PROJECT_LOOKUP_FAILED: ${error.message}`);
  return data;
}

// ─── Assets ──────────────────────────────────────────────────────────────────

export interface SaveAssetInput {
  project_id?: string;
  organization_id?: string;
  kind: 'image' | 'video' | 'audio' | 'thumbnail' | 'other';
  prompt?: string;
  provider?: string;
  mime_type: string;
  /** Binario en base64 (sin prefijo data:). */
  data_base64: string;
  width?: number;
  height?: number;
  duration_seconds?: number;
  prompt_params?: Record<string, unknown>;
  generation_meta?: Record<string, unknown>;
}

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
};

/**
 * Guarda un asset: sube el binario a Storage y registra la fila.
 * Devuelve la fila sin URL — el caller pide signed URL aparte.
 */
export async function saveAsset(ownerUserId: string, input: SaveAssetInput) {
  if (input.project_id) {
    const project = await getProject(ownerUserId, input.project_id);
    if (!project) throw new Error('PROJECT_NOT_FOUND');
  }
  if (!input.data_base64) throw new Error('INVALID_DATA');

  const buffer = Buffer.from(input.data_base64, 'base64');
  if (buffer.length === 0) throw new Error('INVALID_DATA');
  if (buffer.length > 50 * 1024 * 1024) throw new Error('ASSET_TOO_LARGE');

  await ensureBucket();

  const assetId = randomUUID();
  const ext = EXT_BY_MIME[input.mime_type] || 'bin';
  const storagePath = `${ownerUserId}/${new Date().toISOString().slice(0, 7)}/${assetId}.${ext}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(storagePath, buffer, { contentType: input.mime_type, upsert: false });
  if (uploadError) throw new Error(`ASSET_UPLOAD_FAILED: ${uploadError.message}`);

  const { data, error } = await supabaseAdmin
    .from('media_assets')
    .insert({
      id: assetId,
      project_id: input.project_id || null,
      owner_user_id: ownerUserId,
      organization_id: input.organization_id || null,
      kind: input.kind,
      prompt: input.prompt || null,
      provider: input.provider || null,
      status: 'completed',
      storage_bucket: BUCKET,
      storage_path: storagePath,
      mime_type: input.mime_type,
      size_bytes: buffer.length,
      width: input.width ?? null,
      height: input.height ?? null,
      duration_seconds: input.duration_seconds ?? null,
      prompt_params: input.prompt_params || {},
      generation_meta: input.generation_meta || {},
    })
    .select()
    .single();

  if (error) {
    // Rollback del objeto huérfano si el insert falla.
    await supabaseAdmin.storage
      .from(BUCKET)
      .remove([storagePath])
      .catch(() => {});
    throw new Error(`ASSET_INSERT_FAILED: ${error.message}`);
  }
  return data;
}

export async function listAssets(
  ownerUserId: string,
  filters: { project_id?: string; kind?: string; limit?: number } = {}
) {
  let q = supabaseAdmin
    .from('media_assets')
    .select(
      'id, project_id, kind, prompt, provider, status, mime_type, size_bytes, width, height, duration_seconds, prompt_params, created_at'
    )
    .eq('owner_user_id', ownerUserId)
    .order('created_at', { ascending: false })
    .limit(Math.min(200, filters.limit || 50));
  if (filters.project_id) q = q.eq('project_id', filters.project_id);
  if (filters.kind) q = q.eq('kind', filters.kind);
  const { data, error } = await q;
  if (error) throw new Error(`ASSET_LIST_FAILED: ${error.message}`);
  return data || [];
}

async function getAssetRow(ownerUserId: string, assetId: string) {
  const { data, error } = await supabaseAdmin
    .from('media_assets')
    .select('*')
    .eq('id', assetId)
    .eq('owner_user_id', ownerUserId)
    .maybeSingle();
  if (error) throw new Error(`ASSET_LOOKUP_FAILED: ${error.message}`);
  return data;
}

/** Signed URL de lectura (TTL 1h) para preview/descarga. */
export async function getAssetUrl(ownerUserId: string, assetId: string) {
  const asset = await getAssetRow(ownerUserId, assetId);
  if (!asset) return null;
  await ensureBucket();
  const { data, error } = await supabaseAdmin.storage
    .from(asset.storage_bucket)
    .createSignedUrl(asset.storage_path, SIGNED_URL_TTL_S);
  if (error) throw new Error(`SIGNED_URL_FAILED: ${error.message}`);
  return { asset, url: data.signedUrl };
}

/** Descarga el binario (para proxies que necesitan el contenido). */
export async function getAssetBinary(ownerUserId: string, assetId: string) {
  const asset = await getAssetRow(ownerUserId, assetId);
  if (!asset) return null;
  await ensureBucket();
  const { data, error } = await supabaseAdmin.storage
    .from(asset.storage_bucket)
    .download(asset.storage_path);
  if (error || !data) throw new Error(`ASSET_DOWNLOAD_FAILED: ${error?.message || 'empty'}`);
  return { asset, blob: data };
}

export async function deleteAsset(ownerUserId: string, assetId: string) {
  const asset = await getAssetRow(ownerUserId, assetId);
  if (!asset) return false;
  await supabaseAdmin.storage.from(asset.storage_bucket).remove([asset.storage_path]);
  const { error } = await supabaseAdmin
    .from('media_assets')
    .delete()
    .eq('id', assetId)
    .eq('owner_user_id', ownerUserId);
  if (error) throw new Error(`ASSET_DELETE_FAILED: ${error.message}`);
  return true;
}
