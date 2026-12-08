import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { authorizeIDEAccess } from '@/lib/ide-access';
import { cookies } from 'next/headers';

function getRepoRoot(): string {
  const current = process.cwd();
  if (path.basename(current).toLowerCase() === 'landing-next') {
    return path.resolve(current, '..');
  }
  return current;
}

const DANGEROUS_PATTERNS = ['.env', '.pem', '.key', 'id_rsa', 'credential'];

class IDEWriteIntentError extends Error {
  constructor(
    message: string,
    readonly status: 409 | 503
  ) {
    super(message);
  }
}

function isWithinRoot(root: string, candidate: string): boolean {
  const relativePath = path.relative(root, candidate);
  return (
    relativePath === '' ||
    (relativePath !== '..' &&
      !relativePath.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relativePath))
  );
}

function resolveWorkspacePath(root: string, filePath: string): string | null {
  const resolvedPath = path.resolve(root, filePath.replace(/[\\/]/g, path.sep));
  return isWithinRoot(root, resolvedPath) ? resolvedPath : null;
}

function isRealPathWithinRoot(root: string, candidate: string): boolean {
  return isWithinRoot(fs.realpathSync(root), fs.realpathSync(candidate));
}

async function recordNervioWriteIntent(relativePath: string): Promise<void> {
  const sidecarUrl = process.env.RUST_SIDECAR_URL?.replace(/\/+$/, '');
  const apiKey = process.env.SIDECAR_API_KEY?.trim();
  if (!sidecarUrl || !apiKey) {
    throw new IDEWriteIntentError('Nervio no está configurado; no se guardó el archivo.', 503);
  }

  let response: Response;
  try {
    response = await fetch(`${sidecarUrl}/api/swarm/nervio/event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sidecar-key': apiKey,
      },
      body: JSON.stringify({
        from: 'web',
        kind: 'write_intent',
        paths: [relativePath],
        note: 'IDE file save',
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    console.error('[ide/file] Nervio intent request failed:', error);
    throw new IDEWriteIntentError('Nervio no está disponible; no se guardó el archivo.', 503);
  }

  const result = (await response.json().catch(() => null)) as {
    status?: string;
    decisions?: Array<{ kind?: string }>;
  } | null;
  if (!response.ok || result?.status !== 'ok') {
    throw new IDEWriteIntentError('Nervio no aceptó la intención de escritura.', 503);
  }
  if (result.decisions?.some((decision) => decision.kind === 'reject')) {
    throw new IDEWriteIntentError('Nervio rechazó la escritura por conflicto de ownership.', 409);
  }
}

export async function GET(request: NextRequest) {
  try {
    const access = await authorizeIDEAccess(
      request.headers,
      (await cookies()).get('byebut_session')?.value
    );
    if (!access.allowed) {
      return NextResponse.json({ error: 'Autenticación requerida' }, { status: access.status });
    }

    const { searchParams } = new URL(request.url);
    const filePath = searchParams.get('path');

    if (!filePath) {
      return NextResponse.json({ error: 'Parámetro path es requerido' }, { status: 400 });
    }

    const repoRoot = getRepoRoot();
    const resolvedPath = resolveWorkspacePath(repoRoot, filePath);
    if (!resolvedPath) {
      return NextResponse.json(
        { error: 'Acceso no permitido fuera del repositorio' },
        { status: 403 }
      );
    }

    const lower = filePath.toLowerCase();
    if (DANGEROUS_PATTERNS.some((pat) => lower.includes(pat))) {
      return NextResponse.json(
        { error: 'Acceso denegado a archivos con credenciales o secretos' },
        { status: 403 }
      );
    }

    if (!fs.existsSync(resolvedPath)) {
      return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
    }

    if (!isRealPathWithinRoot(repoRoot, resolvedPath)) {
      return NextResponse.json(
        { error: 'Acceso denegado a rutas enlazadas fuera del repositorio' },
        { status: 403 }
      );
    }

    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      return NextResponse.json({ error: 'La ruta no es un archivo' }, { status: 400 });
    }

    // Limit maximum file size to read (2MB)
    if (stat.size > 2 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'Archivo demasiado grande para el editor web (>2MB)' },
        { status: 413 }
      );
    }

    const content = fs.readFileSync(resolvedPath, 'utf-8');

    return NextResponse.json({
      path: filePath,
      content,
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
    });
  } catch (error) {
    console.error('Error al leer archivo en IDE:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error al leer el archivo' },
      { status: 500 }
    );
  }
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

    const body = await request.json();
    const { path: filePath, content } = body;

    if (typeof filePath !== 'string' || !filePath || typeof content !== 'string') {
      return NextResponse.json({ error: 'path y content son requeridos' }, { status: 400 });
    }
    if (Buffer.byteLength(content, 'utf-8') > 2 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'Archivo demasiado grande para el editor web (>2MB)' },
        { status: 413 }
      );
    }

    const repoRoot = getRepoRoot();
    const resolvedPath = resolveWorkspacePath(repoRoot, filePath);
    if (!resolvedPath) {
      return NextResponse.json(
        { error: 'Acceso no permitido fuera del repositorio' },
        { status: 403 }
      );
    }

    const lower = filePath.toLowerCase();
    if (DANGEROUS_PATTERNS.some((pat) => lower.includes(pat))) {
      return NextResponse.json(
        { error: 'No se permite escribir en archivos con secretos' },
        { status: 403 }
      );
    }

    const dir = path.dirname(resolvedPath);
    let existingAncestor = dir;
    while (!fs.existsSync(existingAncestor)) {
      const parent = path.dirname(existingAncestor);
      if (parent === existingAncestor) {
        return NextResponse.json({ error: 'Directorio de destino no válido' }, { status: 400 });
      }
      existingAncestor = parent;
    }

    if (
      !fs.statSync(existingAncestor).isDirectory() ||
      !isRealPathWithinRoot(repoRoot, existingAncestor)
    ) {
      return NextResponse.json(
        { error: 'Acceso denegado a rutas enlazadas fuera del repositorio' },
        { status: 403 }
      );
    }

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!isRealPathWithinRoot(repoRoot, dir)) {
      return NextResponse.json(
        { error: 'Acceso denegado a rutas enlazadas fuera del repositorio' },
        { status: 403 }
      );
    }
    if (fs.existsSync(resolvedPath) && !isRealPathWithinRoot(repoRoot, resolvedPath)) {
      return NextResponse.json(
        { error: 'Acceso denegado a archivos enlazados fuera del repositorio' },
        { status: 403 }
      );
    }

    await recordNervioWriteIntent(path.relative(repoRoot, resolvedPath).replace(/\\/g, '/'));
    fs.writeFileSync(resolvedPath, content, 'utf-8');

    return NextResponse.json({
      success: true,
      path: filePath,
      bytesWritten: Buffer.byteLength(content, 'utf-8'),
      nervio_intent_recorded: true,
    });
  } catch (error) {
    console.error('Error al guardar archivo en IDE:', error);
    if (error instanceof IDEWriteIntentError) {
      return NextResponse.json(
        { error: error.message, code: 'NERVIO_WRITE_INTENT_FAILED' },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error al guardar el archivo' },
      { status: 500 }
    );
  }
}
