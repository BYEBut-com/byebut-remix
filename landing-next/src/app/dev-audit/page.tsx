import fs from 'node:fs';
import path from 'node:path';
import { notFound } from 'next/navigation';
import { buildCockpitReport, type AuditSnapshot, type BenchmarksConfig } from '@/lib/audit-cockpit';
import { CockpitDashboard } from '@/components/dev-audit/CockpitDashboard';

export const dynamic = 'force-dynamic';

export default function DevAuditPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  const auditDir = path.join(process.cwd(), 'audit');
  const snapshotPath = path.join(auditDir, 'audit-snapshot.json');
  const benchmarksPath = path.join(auditDir, 'benchmarks.json');

  if (!fs.existsSync(snapshotPath) || !fs.existsSync(benchmarksPath)) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-8"
        style={{
          backgroundColor: 'var(--le-obsidian, #0f0e0d)',
          color: 'var(--le-obsidian-text, #f6f3ec)',
        }}
      >
        <div className="max-w-lg rounded-xl border border-[#2a2622] bg-[#171513] p-6 space-y-3">
          <h1 className="text-xl font-semibold">Falta generar el snapshot</h1>
          <p className="text-sm text-[#b0a89c]">
            Ejecutá <code className="font-mono text-[#b8f53c]">npm run audit:generate</code> dentro
            de <code className="font-mono">landing-next/</code> y recargá esta página.
          </p>
        </div>
      </div>
    );
  }

  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as AuditSnapshot;
  const benchmarks = JSON.parse(fs.readFileSync(benchmarksPath, 'utf8')) as BenchmarksConfig;
  const report = buildCockpitReport(snapshot, benchmarks);

  return <CockpitDashboard report={report} />;
}
