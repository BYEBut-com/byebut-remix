import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { authorizeIDEAccess } from '@/lib/ide-access';
import { cookies } from 'next/headers';

// Root of ByeBut Remix repository (one level above landing-next)
function getRepoRoot(): string {
  const current = process.cwd();
  // If running inside landing-next, repo root is parent; otherwise current
  if (path.basename(current).toLowerCase() === 'landing-next') {
    return path.resolve(current, '..');
  }
  return current;
}

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '.next',
  'target',
  '.venv',
  'dist',
  'dist-valuation',
  'htmlcov',
  'playwright-report',
  '.local-runtime',
]);

interface FileItem {
  name: string;
  path: string;
  type: 'file' | 'folder';
  size?: number;
  children?: FileItem[];
  hasChildren?: boolean;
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
    const subpath = searchParams.get('path') || '';
    const repoRoot = getRepoRoot();
    const targetDir = path.resolve(/*turbopackIgnore: true*/ repoRoot, subpath);

    // Security: prevent directory traversal outside repoRoot
    if (!targetDir.startsWith(repoRoot)) {
      return NextResponse.json({ error: 'Ruta fuera del espacio de trabajo' }, { status: 403 });
    }

    if (!fs.existsSync(/*turbopackIgnore: true*/ targetDir)) {
      return NextResponse.json({ error: 'Directorio no encontrado' }, { status: 404 });
    }

    const stat = fs.statSync(/*turbopackIgnore: true*/ targetDir);
    if (!stat.isDirectory()) {
      return NextResponse.json(
        { error: 'La ruta especificada no es un directorio' },
        { status: 400 }
      );
    }

    const entries = fs.readdirSync(/*turbopackIgnore: true*/ targetDir, { withFileTypes: true });

    // Sort: directories first, then files alphabetically
    const sorted = entries.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    const items: FileItem[] = [];

    for (const entry of sorted) {
      if (IGNORED_DIRS.has(entry.name)) continue;

      const fullEntryPath = path.join(/*turbopackIgnore: true*/ targetDir, entry.name);
      const relativePath = path.relative(repoRoot, fullEntryPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        let hasChildren = false;
        try {
          const subEntries = fs.readdirSync(/*turbopackIgnore: true*/ fullEntryPath);
          hasChildren = subEntries.some((sub) => !IGNORED_DIRS.has(sub));
        } catch {
          hasChildren = false;
        }

        items.push({
          name: entry.name,
          path: relativePath,
          type: 'folder',
          hasChildren,
        });
      } else if (entry.isFile()) {
        try {
          const fileStat = fs.statSync(/*turbopackIgnore: true*/ fullEntryPath);
          items.push({
            name: entry.name,
            path: relativePath,
            type: 'file',
            size: fileStat.size,
          });
        } catch {
          items.push({
            name: entry.name,
            path: relativePath,
            type: 'file',
          });
        }
      }
    }

    return NextResponse.json({
      rootName: path.basename(repoRoot),
      currentPath: subpath,
      items,
    });
  } catch (error) {
    console.error('Error al explorar el repositorio:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error al explorar el directorio' },
      { status: 500 }
    );
  }
}
