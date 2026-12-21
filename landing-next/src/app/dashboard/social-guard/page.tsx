'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { authenticatedFetch } from '@/lib/api';
import { ShieldCheck, ShieldAlert, Loader2, Sparkles } from 'lucide-react';

interface TacticMatch {
  pattern?: string;
  evidence?: string;
  source?: string;
}

interface Tactic {
  id: string;
  label_es: string;
  category?: string;
  matches?: TacticMatch[];
}

interface ScanResult {
  risk_score: number;
  severity: string;
  summary_es: string;
  tactics: Tactic[];
  recommendations_es: string[];
  analysis_method?: string;
  llm_used?: boolean;
  llm_error?: string;
  semantic?: { llm_summary_es?: string | null };
}

const SEVERITY_STYLE: Record<string, string> = {
  none: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  low: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  critical: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
};

const SEVERITY_LABEL: Record<string, string> = {
  none: 'Sin riesgo',
  low: 'Riesgo bajo',
  medium: 'Riesgo medio',
  high: 'Riesgo alto',
  critical: 'Riesgo crítico',
};

export default function SocialGuardPage() {
  const [text, setText] = useState('');
  const [useLlm, setUseLlm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);

  async function scan() {
    if (!text.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/social-guard/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), ...(useLlm ? { use_llm: true } : {}) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || data?.detail || `Error ${res.status}`);
        setResult(null);
        return;
      }
      // La respuesta del sidecar viene envuelta: { success, result: {...} }
      const inner = (data?.result ?? data) as ScanResult;
      setResult(inner);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo contactar el servidor');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  const severity = result?.severity ?? 'none';

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <ShieldCheck className="h-6 w-6" /> Social Guard
          </h1>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
            Sector: Familia
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Pegá un mensaje sospechoso (SMS, email, chat) y detectamos tácticas de manipulación:
          urgencia, suplantación, pedidos de dinero o claves, aislamiento, chantaje y más.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Analizar mensaje</CardTitle>
          <CardDescription>
            El análisis es privado: el texto viaja solo a tu backend, no se guarda.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Pegá acá el mensaje sospechoso…"
            rows={8}
            maxLength={20000}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={scan} disabled={loading || !text.trim()}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Analizar
            </Button>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={useLlm}
                onChange={(e) => setUseLlm(e.target.checked)}
                className="h-4 w-4"
              />
              <Sparkles className="h-3.5 w-3.5" />
              Análisis semántico (más profundo, más lento)
            </label>
          </div>
          {error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Resultado</CardTitle>
              <Badge className={SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.none}>
                {SEVERITY_LABEL[severity] ?? severity} · {result.risk_score}/100
              </Badge>
            </div>
            <CardDescription>{result.summary_es}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {result.tactics.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">Tácticas detectadas</p>
                <ul className="space-y-2">
                  {result.tactics.map((t) => (
                    <li key={t.id} className="rounded-md border p-3 text-sm">
                      <div className="flex items-center gap-2 font-medium">
                        <ShieldAlert className="h-4 w-4 text-amber-500" />
                        {t.label_es}
                        {t.category === 'llm_semantic' && (
                          <Badge variant="secondary" className="text-xs">
                            semántico
                          </Badge>
                        )}
                      </div>
                      {t.matches?.slice(0, 3).map((m, i) => (
                        <p key={i} className="mt-1 text-xs text-muted-foreground">
                          “{m.evidence}”
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No se detectaron tácticas de manipulación conocidas.
              </p>
            )}

            {result.recommendations_es?.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Qué hacer</p>
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {result.recommendations_es.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Método: {result.analysis_method ?? 'desconocido'}
              {result.llm_used ? ' · LLM usado' : ''}
              {result.llm_error ? ` · LLM falló: ${result.llm_error}` : ''}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
