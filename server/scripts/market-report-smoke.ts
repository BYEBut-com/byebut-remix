import 'dotenv/config';
import { writeFileSync } from 'node:fs';
import { generateMarketReport, getMarketReport } from '../services/marketReportService.js';
const main = async () => {
  const report = await generateMarketReport({
    topic: 'mercado de energía solar en Uruguay',
    depth: 'fast',
  });
  console.log(
    'REPORT',
    report.report_id,
    'claims:',
    report.claims_count,
    'sources:',
    report.sources_retrieved
  );
  const c = report.claims[0];
  if (!c) throw new Error('Market report returned no claims');
  console.log('CLAIM0', c.n, c.provider, '|', c.text.slice(0, 90));
  console.log('GLYPH0', c.glyph.slice(0, 50) + '…', 'id:', c.glyph_id);
  const back = await getMarketReport(report.report_id);
  console.log('STORE_ROUNDTRIP', back?.report_id === report.report_id ? 'OK' : 'FAIL');
  writeFileSync(
    'server/scripts/.report-smoke.out',
    JSON.stringify({ id: report.report_id, glyph: c.glyph })
  );
};
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('FATAL', e?.message || e);
    process.exit(1);
  });
