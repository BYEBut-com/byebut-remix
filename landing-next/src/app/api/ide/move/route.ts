import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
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

const DANGEROUS_PATTERNS = ['.env', '.pem', '.key', 'id_rsa', 'credential'];

function isDangerous(relPath: string): boolean {
  const lower = relPath.toLowerCase();
  return DANGEROUS_PATTERNS.some((pat) => lower.includes(pat));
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
    const { from, toDir } = body as { from?: string; toDir?: string };

    if (!from || typeof from !== 'string') {
      return NextResponse.json({ error: 'Parámetro "from" es requerido' }, { status: 400 });
    }
    const destDir = typeof toDir === 'string' ? toDir : '';

    const repoRoot = getRepoRoot();
    const resolvedFrom = path.resolve(repoRoot, from);
    const resolvedToDir = path.resolve(repoRoot, destDir);

    if (!resolvedFrom.startsWith(repoRoot) || !resolvedToDir.startsWith(repoRoot)) {
      return NextResponse.json(
        { error: 'Acceso no permitido fuera del repositorio' },
        { status: 403 }
      );
    }

    if (isDangerous(from) || isDangerous(destDir)) {
      return NextResponse.json(
        { error: 'No se permite mover archivos o carpetas con secretos' },
        { status: 403 }
      );
    }

    if (!fs.existsSync(resolvedFrom)) {
      return NextResponse.json({ error: 'Origen no encontrado' }, { status: 404 });
    }

    // Mover una carpeta dentro de sí misma o de un descendiente
    const fromWithSep = resolvedFrom.endsWith(path.sep) ? resolvedFrom : resolvedFrom + path.sep;
    if (resolvedToDir === resolvedFrom || resolvedToDir.startsWith(fromWithSep)) {
      return NextResponse.json(
        { error: 'No se puede mover una carpeta dentro de sí misma' },
        { status: 400 }
      );
    }

    if (!fs.existsSync(resolvedToDir)) {
      return NextResponse.json({ error: 'Directorio destino no encontrado' }, { status: 404 });
    }
    const toStat = fs.statSync(resolvedToDir);
    if (!toStat.isDirectory()) {
      return NextResponse.json({ error: 'El destino no es un directorio' }, { status: 400 });
    }

    const destPath = path.join(resolvedToDir, path.basename(resolvedFrom));
    if (fs.existsSync(destPath)) {
      return NextResponse.json(
        { error: `Ya existe "${path.basename(resolvedFrom)}" en el destino` },
        { status: 409 }
      );
    }

    fs.renameSync(resolvedFrom, destPath);

    const newRelPath = path.relative(repoRoot, destPath).replace(/\\/g, '/');
    return NextResponse.json({ success: true, path: newRelPath });
  } catch (error) {
    console.error('Error al mover en IDE:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error al mover' },
      { status: 500 }
    );
  }
}
