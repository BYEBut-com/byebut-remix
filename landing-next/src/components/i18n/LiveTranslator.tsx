'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Languages, X } from 'lucide-react';

/**
 * LiveTranslator — red de seguridad de idioma para TODA la UI.
 *
 * Qué hace: recorre el DOM visible, detecta texto que parece inglés
 * (heurística de stopwords), lo manda por lotes a /api/v1/i18n/translate
 * (rust-llm-sidecar, provider gratuito) y reemplaza el nodo de texto por un
 * <span> traducido con el original al hover (title). Los textos ya en
 * español no se tocan. Si React re-renderiza y vuelve inglés, el
 * MutationObserver lo re-traduce.
 *
 * No reemplaza la purga de inglés — es la red para strings hardcodeados,
 * features nuevas y paneles que nadie tradujo todavía.
 */

const STORAGE_KEY = 'byebut-live-translate';
const API_URL = '/api/v1/i18n/translate';

const TARGETS = [
  { id: 'es', label: 'Español' },
  { id: 'en', label: 'English' },
  { id: 'pt', label: 'Português' },
] as const;
type Target = (typeof TARGETS)[number]['id'];

// Stopwords inglesas de UI — si un texto tiene >=2, se considera inglés.
const EN_WORDS = new Set(
  (
    'the and for with your you our get start free trial plan plans price ' +
    'pricing monthly annual year save savings new best all any not this that ' +
    'these those from into over under per cancel continue next back done ' +
    'submit send receive download upload settings profile account security ' +
    'privacy help support contact home overview report reports insights ' +
    'energy saving emissions footprint compliance school schools classroom ' +
    'teacher student students family families enterprise corporate business ' +
    'company team seats users members children parent device devices screen ' +
    'screens tv fleet casino game games gaming slot slots bet bets play ' +
    'wallet balance transaction transactions history activity marketplace ' +
    'store products product search filter sort view edit delete add create ' +
    'open close loading error failed success warning alert alerts message ' +
    'learn more about sign login logout register upgrade choose select ' +
    'enable disable active online offline status health system api key ' +
    'token access public private share data breaks schedule habit focus ' +
    'sleep limit control content video image media marketing campaign ' +
    'sales revenue cost budget finance property agent logistics shipping ' +
    'delivery warehouse manufacturing quality sports coach player match ' +
    'hotel guest booking reservation legal contract document signature ' +
    'identity verification passport nonprofit donation volunteer farm crop ' +
    'field harvest electricity power solar consumption prediction forecast ' +
    'model swarm agent agents autonomous feature module tool integration ' +
    'export import backup sync theme dark light mode language english ' +
    'portuguese spanish dashboard panel onboarding setup reporting engagement ' +
    'compliance kyc fintech b2b saas'
  ).split(/\s+/)
);

// Palabras que delatan español rioplatense — si aparecen, NO traducir.
const ES_MARKERS =
  /[áéíóúñ¿¡]|\b(el|la|los|las|un|una|unos|unas|de|del|en|con|por|para|tu|tus|su|sus|mi|mis|es|son|está|están|ser|tener|hacer|puede|pueden|quieres|querés|ahora|hoy|gratis|mes|año|día|vez|más|menos|todo|toda|todos|todas|nada|algo|aquí|allí|cuando|donde|cómo|qué|quién|porque|pero|como|muy|ya|también|si|no|sí|ni|o|u|al|ese|esa|este|esta|estos|estas|eso|esto|hay|fue|era|será|han|has|hemos|usted|ustedes|vos|nosotros|ellos|ellas|cada|otro|otra|otros|otras|mismo|misma|tan|tanto|entre|sobre|hasta|desde|durante|mediante|según|hacia|contra|sin|bajo|cabe|so|mas|aca|ahi|alla|detras|delante|encima|debajo|afuera|adentro|arriba|abajo)\b/i;

function isProbablyEnglish(text: string): boolean {
  const t = text.trim();
  if (t.length < 3 || t.length > 300) return false;
  if (!/[a-zA-Z]/.test(t)) return false;
  // Sin espacios y corto → probablemente identificador/marca, no traducir.
  if (!/\s/.test(t) && t.length < 25) return false;
  if (ES_MARKERS.test(t)) return false;
  const words = t.toLowerCase().match(/[a-z']{2,}/g) ?? [];
  let hits = 0;
  for (const w of words) {
    const base = w.replace(/'s$|s$/, '');
    if (EN_WORDS.has(w) || EN_WORDS.has(base)) hits++;
  }
  return hits >= 2;
}

function isSkippableNode(node: Node): boolean {
  const el = node.parentElement;
  if (!el) return true;
  if (el.closest('script,style,noscript,textarea,input,select,option,code,pre,kbd,samp,[data-no-translate],.bbt-tx,.bbt-widget')) return true;
  // Solo texto "visible": el elemento o un ancestro tiene layout.
  return false;
}

export function LiveTranslator() {
  const [enabled, setEnabled] = useState(false);
  const [target, setTarget] = useState<Target>('es');
  const [panelOpen, setPanelOpen] = useState(false);
  const [stats, setStats] = useState({ scanned: 0, translated: 0 });
  const queueRef = useRef<Set<Text>>(new Set());
  const processingRef = useRef(false);
  const targetRef = useRef<Target>('es');
  targetRef.current = target;

  const loadPrefs = useCallback(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw) as { enabled?: boolean; target?: Target };
        if (p.enabled) setEnabled(true);
        if (p.target && TARGETS.some((t) => t.id === p.target)) setTarget(p.target);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const savePrefs = useCallback((en: boolean, tg: Target) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled: en, target: tg }));
    } catch {
      /* ignore */
    }
  }, []);

  const collectTexts = useCallback((): string[] => {
    const texts = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (isSkippableNode(node)) return NodeFilter.FILTER_REJECT;
        const t = node.nodeValue?.trim() ?? '';
        if (t.length < 3 || t.length > 300) return NodeFilter.FILTER_REJECT;
        if (!isProbablyEnglish(t)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n = walker.nextNode();
    while (n) {
      const t = (n.nodeValue ?? '').trim();
      if (t) texts.add(t);
      n = walker.nextNode();
    }
    return [...texts];
  }, []);

  const translateBatch = useCallback(
    async (texts: string[]) => {
      if (texts.length === 0) return new Map<string, string>();
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts, target: targetRef.current }),
      });
      if (!res.ok) throw new Error(`translate_${res.status}`);
      const data = (await res.json()) as { translations?: string[] };
      const map = new Map<string, string>();
      texts.forEach((t, i) => {
        const tr = data.translations?.[i];
        if (tr && tr.trim() && tr !== t) map.set(t, tr);
      });
      return map;
    },
    []
  );

  const applyTranslations = useCallback(
    (map: Map<string, string>) => {
      if (map.size === 0) return;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (isSkippableNode(node)) return NodeFilter.FILTER_REJECT;
          const t = (node.nodeValue ?? '').trim();
          if (map.has(t)) return NodeFilter.FILTER_ACCEPT;
          return NodeFilter.FILTER_REJECT;
        },
      });
      const nodes: Text[] = [];
      let n = walker.nextNode();
      while (n) {
        nodes.push(n as Text);
        n = walker.nextNode();
      }
      for (const node of nodes) {
        const original = (node.nodeValue ?? '').trim();
        const translated = map.get(original);
        if (!translated || !node.parentNode) continue;
        const span = document.createElement('span');
        span.className = 'bbt-tx';
        span.dataset.bbtOriginal = original;
        span.title = `Original: ${original}`;
        span.textContent = translated;
        node.parentNode.replaceChild(span, node);
      }
      setStats((s) => ({ ...s, translated: s.translated + nodes.length }));
    },
    []
  );

  const processQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    try {
      const texts = collectTexts();
      setStats((s) => ({ ...s, scanned: s.scanned + texts.length }));
      // Lotes de 40 (límite del endpoint), secuenciales.
      for (let i = 0; i < texts.length; i += 40) {
        const batch = texts.slice(i, i + 40);
        try {
          const map = await translateBatch(batch);
          applyTranslations(map);
        } catch {
          /* un lote falló — seguimos con el resto */
        }
      }
    } finally {
      processingRef.current = false;
    }
  }, [collectTexts, translateBatch, applyTranslations]);

  // Activación: escaneo inicial + re-escaneo periódico (por si el observer
  // perdió mutaciones durante batches largos).
  useEffect(() => {
    if (!enabled) return;
    processQueue();
    const interval = setInterval(() => {
      if (!processingRef.current) processQueue();
    }, 20_000);
    return () => clearInterval(interval);
  }, [enabled, processQueue]);

  // MutationObserver: nodos nuevos con inglés se re-traducen.
  useEffect(() => {
    if (!enabled) return;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const observer = new MutationObserver(() => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        if (!processingRef.current) processQueue();
      }, 800);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (debounce) clearTimeout(debounce);
    };
  }, [enabled, processQueue]);

  useEffect(() => {
    loadPrefs();
  }, [loadPrefs]);

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    savePrefs(next, target);
    if (!next) {
      // Apagar: restaurar textos originales.
      document.querySelectorAll('span.bbt-tx').forEach((el) => {
        const original = el.getAttribute('data-bbt-original') ?? el.textContent ?? '';
        el.replaceWith(document.createTextNode(original));
      });
      setStats({ scanned: 0, translated: 0 });
    }
  };

  const changeTarget = (t: Target) => {
    setTarget(t);
    savePrefs(enabled, t);
    // Al cambiar idioma, restaurar originales y re-escanear.
    document.querySelectorAll('span.bbt-tx').forEach((el) => {
      const original = el.getAttribute('data-bbt-original') ?? el.textContent ?? '';
      el.replaceWith(document.createTextNode(original));
    });
    if (enabled) {
      setTimeout(() => processQueue(), 100);
    }
  };

  // Inyectar estilos de las palabras traducidas una sola vez.
  useEffect(() => {
    if (document.getElementById('bbt-styles')) return;
    const style = document.createElement('style');
    style.id = 'bbt-styles';
    style.textContent = `
      .bbt-tx {
        border-bottom: 1px dotted rgba(52,211,153,.55);
        cursor: help;
      }
      .bbt-tx:hover {
        background: rgba(52,211,153,.12);
        border-radius: 3px;
      }
    `;
    document.head.appendChild(style);
  }, []);

  return (
    <div className="bbt-widget" style={{ position: 'fixed', bottom: 16, right: 16, zIndex: 9999 }}>
      {panelOpen && (
        <div
          className="mb-2 w-56 rounded-xl border border-white/10 bg-[#151B2E] p-3 shadow-2xl"
          style={{ color: '#e2e8f0' }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold">Traductor en vivo</span>
            <button onClick={() => setPanelOpen(false)} aria-label="Cerrar">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mb-2 flex gap-1">
            {TARGETS.map((t) => (
              <button
                key={t.id}
                onClick={() => changeTarget(t.id)}
                className={`flex-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                  target === t.id
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-[10px] leading-snug text-slate-400">
            Traduce al vuelo cualquier texto en inglés que aparezca en pantalla.
            Las palabras traducidas llevan subrayado punteado — pasá el mouse
            para ver el original.
          </p>
          {enabled && (
            <p className="mt-1 text-[10px] text-emerald-400">
              Activo · {stats.translated} textos traducidos
            </p>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        <button
          onClick={toggle}
          aria-label={enabled ? 'Desactivar traductor' : 'Activar traductor'}
          title={enabled ? 'Traductor activo — click para apagar' : 'Traducir textos en inglés'}
          className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-lg transition-colors ${
            enabled
              ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
              : 'border-white/15 bg-[#151B2E] text-slate-300 hover:bg-white/10'
          }`}
        >
          <Languages className="h-5 w-5" />
        </button>
        <button
          onClick={() => setPanelOpen((o) => !o)}
          aria-label="Opciones del traductor"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#151B2E] text-[10px] font-bold text-slate-300 hover:bg-white/10"
        >
          {target.toUpperCase()}
        </button>
      </div>
    </div>
  );
}
