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

interface SearchResult {
  file: string;
  line?: number;
  snippet?: string;
}

function searchRecursive(
  dir: string,
  repoRoot: string,
  query: string,
  results: SearchResult[],
  maxResults = 30
) {
  if (results.length >= maxResults) return;

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      if (results.length >= maxResults) break;
      if (IGNORED_DIRS.has(entry.name)) continue;

      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(repoRoot, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        searchRecursive(fullPath, repoRoot, query, results, maxResults);
      } else if (entry.isFile()) {
        // Match by filename
        if (entry.name.toLowerCase().includes(query.toLowerCase())) {
          results.push({
            file: relativePath,
            snippet: `Archivo coincidente: ${entry.name}`,
          });
        } else {
          // If small text file, search content
          try {
            const stat = fs.statSync(fullPath);
            if (stat.size < 500000) {
              const content = fs.readFileSync(fullPath, 'utf-8');
              const lines = content.split('\n');
              for (let i = 0; i < lines.length; i++) {
                if (lines[i].toLowerCase().includes(query.toLowerCase())) {
                  results.push({
                    file: relativePath,
                    line: i + 1,
                    snippet: lines[i].trim().slice(0, 150),
                  });
                  if (results.length >= maxResults) break;
                }
              }
            }
          } catch {
            // Ignore binary/read errors
          }
        }
      }
    }
  } catch {
    // Ignore permissions or directory errors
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
    const query = searchParams.get('q');

    if (!query || query.trim().length < 2) {
      return NextResponse.json({ results: [] });
    }

    const repoRoot = getRepoRoot();
    const results: SearchResult[] = [];
    searchRecursive(repoRoot, repoRoot, query.trim(), results, 30);

    return NextResponse.json({ query, results });
  } catch (error) {
    console.error('Error en búsqueda IDE:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Error en la búsqueda' },
      { status: 500 }
    );
  }
}
