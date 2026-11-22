/**
 * Formatea el reporte del factcheck como mensaje corto para WhatsApp/Telegram.
 * ES rioplatense neutro, emojis de veredicto, link al reporte completo.
 */

import { PUBLIC_URL } from './config.js';
import type { FactCheckReport, FactCheckClaim } from './types.js';

const VERDICT_ICON: Record<string, string> = {
  supported: '✅',
  partially_supported: '🟡',
  contradicted: '❌',
  insufficient_evidence: '❓',
};

const VERDICT_LABEL: Record<string, string> = {
  supported: 'Verdadero',
  partially_supported: 'Parcialmente verdadero',
  contradicted: 'Falso',
  insufficient_evidence: 'Sin evidencia suficiente',
};

function fmtClaim(c: FactCheckClaim, idx: number): string {
  const icon = VERDICT_ICON[c.verdict] ?? '❓';
  const label = VERDICT_LABEL[c.verdict] ?? c.verdict;
  const conf = typeof c.confidence === 'number'
    ? ` (${Math.round(c.confidence * 100)}%)`
    : '';
  const claim = c.claim.length > 140 ? `${c.claim.slice(0, 137)}...` : c.claim;

  let out = `${idx + 1}. ${icon} *${label}*${conf}\n   "${claim}"`;

  const topEvidence = c.evidence?.find((e) => e.snippet || e.source);
  if (topEvidence) {
    const src = topEvidence.source || topEvidence.url || '';
    const snip = (topEvidence.snippet || '').slice(0, 120);
    if (src) out += `\n   📎 ${src}${snip ? ` — ${snip}` : ''}`;
  }
  return out;
}

const MAX_LEN = 4000; // margen bajo el límite de WhatsApp (4096)

export function formatReport(report: FactCheckReport): string {
  const claims = report.claims ?? [];

  if (report.status !== 'ok' || claims.length === 0) {
    return (
      'No pude verificar eso: no encontré afirmaciones chequeables en el texto. ' +
      'Probá pegar la frase exacta del post o el link de la nota. ' +
      `Más info: ${PUBLIC_URL()}/factcheck`
    );
  }

  const header =
    `🔍 *ByeBut FactCheck* — ${claims.length} afirmaci${claims.length > 1 ? 'ones' : 'ón'} verificada${claims.length > 1 ? 's' : ''}` +
    (report.country ? ` · ${report.country.toUpperCase()}` : '');

  const body = claims.map(fmtClaim).join('\n\n');
  const footer = `\n\n_Verificación automática con fuentes oficiales. No sustituye criterio periodístico._\n${PUBLIC_URL()}/factcheck`;

  const full = `${header}\n\n${body}${footer}`;
  if (full.length <= MAX_LEN) return full;

  // Truncar body si excede el límite
  const allowed = MAX_LEN - header.length - footer.length - 30;
  return `${header}\n\n${body.slice(0, Math.max(allowed, 200))}...\n\n[Ver reporte completo]\n${footer}`;
}

export function formatUpsell(used: number, limit: number): string {
  return (
    `Alcanzaste tu límite de ${limit} verificaciones gratis por hoy (${used}/${limit}).\n\n` +
    `Para seguir verificando sin límite:\n` +
    `• Plan Pro: 1.000 verificaciones/día — $49/mes\n` +
    `• Créditos pay-per-use: pagás solo lo que usás\n\n` +
    `👉 ${PUBLIC_URL()}/factcheck\n\n` +
    `_Los límites se reinician mañana (UTC)._`
  );
}

export function formatWelcome(): string {
  return (
    '👋 *Hola, soy ByeBut FactCheck* 🔍\n\n' +
    'Mandame el texto de un post, una noticia o un forward viral y te digo ' +
    'si es verdadero, falso o si no hay evidencia suficiente — con fuentes.\n\n' +
    '*Cómo usarme:*\n' +
    '• Pegá el texto directamente\n' +
    '• O mandame el link de la nota\n' +
    '• `/ayuda` para ver comandos\n\n' +
    `_Tenés verificaciones gratis por día. Planes en ${PUBLIC_URL()}/factcheck_`
  );
}

export function formatHelp(): string {
  return (
    '*ByeBut FactCheck — comandos*\n\n' +
    '• Mandá texto o link → verifico las afirmaciones\n' +
    '• `/verificar <texto>` → verificar explícito\n' +
    '• `/ayuda` → esta ayuda\n\n' +
    'Veredictos: ✅ verdadero · 🟡 parcial · ❌ falso · ❓ sin evidencia\n' +
    'Cobertura: ~110 países, fuentes oficiales (INE, BCRA, BCB, FRED, Eurostat, World Bank).\n\n' +
    `${PUBLIC_URL()}/factcheck`
  );
}
