import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { authorizeIDEAccess } from '@/lib/ide-access';
import { cookies } from 'next/headers';

// Root of ByeBut Remix repository (one level above landing-next)
function getRepoRoot(): string {
  const current = process.cwd();
  if (path.basename(current).toLowerCase() === 'landing-next') {
    return path.resolve(current, '..');
  }
  return current;
}

const UPLOADS_DIR = '.ide-uploads';
const MAX_BYTES = 50 * 1024 * 1024; // 50 MB

// Extensiones bloqueadas: ejecutables y scripts que podrían ser payloads
const BLOCKED_EXTENSIONS = new Set([
  'exe',
  'dll',
  'so',
  'dylib',
  'bat',
  'cmd',
  'ps1',
  'psm1',
  'sh',
  'msi',
  'com',
  'scr',
  'vbs',
  'js',
  'mjs',
  'cjs',
  'jar',
  'apk',
]);

export async function POST(request: NextRequest) {
  try {
    const access = await authorizeIDEAccess(
      request.headers,
      (await cookies()).get('byebut_session')?.value
    );
    if (!access.allowed) {
      return NextResponse.json({ error: 'Autenticación requerida' }, { status: access.status });
    }

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json(
        { error: 'Se requiere multipart/form-data con campo "file"' },
        { status: 415 }
      );
    }

    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Campo "file" requerido' }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: 'Archivo vacío' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Archivo demasiado grande (máx 50 MB)' }, { status: 413 });
    }

    const originalName = file.name || 'upload.bin';
    const ext = path.extname(originalName).slice(1).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      return NextResponse.json({ error: `Tipo de archivo no permitido: .${ext}` }, { status: 415 });
    }

    const repoRoot = getRepoRoot();
    const uploadsDir = path.join(repoRoot, UPLOADS_DIR);
    fs.mkdirSync(uploadsDir, { recursive: true });

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const rand = crypto.randomBytes(3).toString('hex');
    const safeBase =
      path
        .basename(originalName, path.extname(originalName))
        .replace(/[^\w.\-]/g, '_')
        .slice(0, 80) || 'file';
    const finalName = `${stamp}-${rand}-${safeBase}${ext ? `.${ext}` : ''}`;
    const dest = path.join(uploadsDir, finalName);
    fs.writeFileSync(dest, Buffer.from(await file.arrayBuffer()));

    return NextResponse.json({
      success: true,
      path: `${UPLOADS_DIR}/${finalName}`,
      originalName,
      sizeBytes: file.size,
      contentType: file.type || 'application/octet-stream',
    });
  } catch (error) {
    console.error('[ide/upload] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error interno' },
      { status: 500 }
    );
  }
}
