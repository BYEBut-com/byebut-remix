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
    const resolvedPath = path.resolve(repoRoot, filePath);

    if (!resolvedPath.startsWith(repoRoot)) {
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

    if (!filePath || typeof content !== 'string') {
      return NextResponse.json({ error: 'path y content son requeridos' }, { status: 400 });
    }

    const repoRoot = getRepoRoot();
    const resolvedPath = path.resolve(repoRoot, filePath);

    if (!resolvedPath.startsWith(repoRoot)) {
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

    // Asegurar directorio padre
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(resolvedPath, content, 'utf-8');

    return NextResponse.json({
      success: true,
      path: filePath,
      bytesWritten: Buffer.byteLength(content, 'utf-8'),
    });
  } catch (error) {
    console.error('Error al guardar archivo en IDE:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error al guardar el archivo' },
      { status: 500 }
    );
  }
}
