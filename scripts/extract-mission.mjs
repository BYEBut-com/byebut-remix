import fs from 'node:fs';

const [,, file, out] = process.argv;
const j = JSON.parse(fs.readFileSync(file, 'utf8'));
const steps = j.response?.result?.results || j.response?.result?.steps || [];
let text = '';
steps.forEach((s, i) => {
  text += `\n===== STEP ${i} ${s.agent_name} ok=${s.success} ms=${s.execution_time_ms} =====\n`;
  const r = typeof s.result === 'string' ? s.result : JSON.stringify(s.result);
  try {
    const p = JSON.parse(r);
    if (p.matches) {
      for (const m of p.matches) text += `${m.file}:${m.line} | ${m.text}\n`;
    } else if (p.assembled_context) {
      text += p.assembled_context.slice(0, 6000) + '\n';
    } else {
      text += r.slice(0, 4000) + '\n';
    }
  } catch {
    text += String(r).slice(0, 4000) + '\n';
  }
});
fs.writeFileSync(out, text);
console.log('written', text.length, 'chars ->', out);
