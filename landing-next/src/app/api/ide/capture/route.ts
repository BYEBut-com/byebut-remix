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

const CAPTURES_DIR = '.ide-captures';
const MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function extFor(contentType: string): string {
  if (contentType.includes('jpeg') || contentType.includes('jpg')) return 'jpg';
  if (contentType.includes('webp')) return 'webp';
  return 'png';
}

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
    const mime = contentType.split(';')[0].trim().toLowerCase();

    let bytes: Buffer;
    let filename: string;

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Campo "file" requerido' }, { status: 400 });
      }
      if (file.size > MAX_BYTES) {
        return NextResponse.json({ error: 'Archivo demasiado grande' }, { status: 413 });
      }
      bytes = Buffer.from(await file.arrayBuffer());
      filename = file.name || `capture.${extFor(file.type || mime)}`;
    } else {
      if (!ALLOWED_TYPES.has(mime)) {
        return NextResponse.json(
          { error: `Content-Type no soportado: ${mime}. Usar image/png, image/jpeg o image/webp` },
          { status: 415 }
        );
      }
      bytes = Buffer.from(await request.arrayBuffer());
      if (bytes.length === 0) {
        return NextResponse.json({ error: 'Body vacío' }, { status: 400 });
      }
      if (bytes.length > MAX_BYTES) {
        return NextResponse.json({ error: 'Archivo demasiado grande' }, { status: 413 });
      }
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      filename = `capture-${stamp}-${crypto.randomBytes(3).toString('hex')}.${extFor(mime)}`;
    }

    const repoRoot = getRepoRoot();
    const capturesDir = path.join(repoRoot, CAPTURES_DIR);
    fs.mkdirSync(capturesDir, { recursive: true });

    const safeName = path.basename(filename).replace(/[^\w.\-]/g, '_');
    const finalName = safeName.startsWith('capture-') ? safeName : `capture-${safeName}`;
    const dest = path.join(capturesDir, finalName);
    fs.writeFileSync(dest, bytes);

    const relPath = `${CAPTURES_DIR}/${finalName}`;
    return NextResponse.json({
      success: true,
      path: relPath,
      absolutePath: dest,
      sizeBytes: bytes.length,
      contentType: mime,
    });
  } catch (error) {
    console.error('[ide/capture] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error interno' },
      { status: 500 }
    );
  }
}
