import fs from 'node:fs';
import path from 'node:path';
import { notFound } from 'next/navigation';
import { DevRoutesExplorer, type DiscoveredRoute } from '@/components/dev-routes/DevRoutesExplorer';

export const dynamic = 'force-dynamic';

function classifyGroup(route: string): string {
  if (route.startsWith('/dashboard')) return 'Dashboards';
  if (route.startsWith('/admin/internal')) return 'Admin interno';
  if (route.startsWith('/ide')) return 'IDE';
  if (route.startsWith('/onboarding')) return 'Onboarding';
  if (route.startsWith('/legal') || /^\/(privacy|terms|gdpr|refund-policy)/.test(route)) {
    return 'Legal';
  }
  if (/^\/(login|register|signup)/.test(route)) return 'Auth';
  return 'Públicas';
}

function scanThemeSignals(content: string): string[] {
  const signals: string[] = [];
  if (/#F6F3EC|#EFEBE2|#0F0E0D|font-editorial|Fraunces|landing-editorial|--le-/i.test(content)) {
    signals.push('editorial');
  }
  if (/bg-emerald-|text-emerald-|#059669|#10b981/.test(content)) {
    signals.push('emerald');
  }
  if (/bg-slate-900|bg-slate-950|bg-\[#0B0F19\]|bg-\[#090D16\]|bg-\[#0f172a\]/.test(content)) {
    signals.push('slate-dark');
  }
  if (/bg-white|bg-slate-50|bg-gray-50/.test(content)) {
    signals.push('light-generic');
  }
  return signals;
}

function collectPages(dir: string, appRoot: string, out: DiscoveredRoute[]) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'api') continue;
      collectPages(full, appRoot, out);
      continue;
    }
    if (entry.name === 'page.tsx' || entry.name === 'page.ts') {
      const rel = path.relative(appRoot, path.dirname(full)).split(path.sep).join('/');
      const cleaned = rel
        .split('/')
        .filter((seg) => seg && !(seg.startsWith('(') && seg.endsWith(')')))
        .join('/');
      const route = cleaned ? `/${cleaned}` : '/';
      const content = fs.readFileSync(full, 'utf8');
      out.push({
        route,
        file: `src/app/${path.relative(appRoot, full).split(path.sep).join('/')}`,
        group: classifyGroup(route),
        isDynamic: route.includes('['),
        themeSignals: scanThemeSignals(content),
      });
    }
  }
}

export default function DevRoutesPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  const appRoot = path.join(process.cwd(), 'src', 'app');
  const routes: DiscoveredRoute[] = [];
  collectPages(appRoot, appRoot, routes);
  routes.sort((a, b) => a.route.localeCompare(b.route));

  return <DevRoutesExplorer routes={routes} />;
}
