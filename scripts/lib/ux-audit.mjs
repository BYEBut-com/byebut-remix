// Auditoría UX determinística — corre DENTRO de la página via page.evaluate.
// "Ve" la UI renderizada midiendo el DOM: overflow, contraste, targets
// táctiles, solapamientos, imágenes rotas, campos sin label, headings.
// Sin LLM: los hallazgos los genera este código; un modelo local puede
// después priorizarlos/narrarlos, pero los hechos son determinísticos.
// Compartida por scripts/browser-agent.mjs (action audit) y scripts/ux-audit.mjs.

export function uxAudit() {
  const findings = [];
  const doc = document.documentElement;
  const push = (kind, msg) => findings.push({ kind, msg });

  // 1) Overflow horizontal de página
  if (doc.scrollWidth > doc.clientWidth + 1) {
    push('overflow-x', `scrollWidth=${doc.scrollWidth} > clientWidth=${doc.clientWidth}`);
  }

  // 2) Imágenes: sin alt o rotas (naturalWidth=0 con src http)
  document.querySelectorAll('img').forEach((img, i) => {
    const src = img.currentSrc || img.src || '';
    if (!img.hasAttribute('alt')) push('a11y', `img[${i}] sin alt: ${src.slice(-70)}`);
    if (src && img.complete && img.naturalWidth === 0) push('asset', `img[${i}] rota: ${src.slice(-70)}`);
  });

  // 3) Campos sin label
  document.querySelectorAll('input, select, textarea').forEach((el, i) => {
    if (el.type === 'hidden') return;
    const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') ||
      (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.closest('label');
    if (!labelled) push('a11y', `field[${i}] <${el.tagName.toLowerCase()}> sin label name=${el.name || '-'} type=${el.type || '-'}`);
  });

  // 4) Controles clickeables sin nombre accesible
  document.querySelectorAll('button, a[href]').forEach((el, i) => {
    const named = (el.textContent || '').trim() || el.getAttribute('aria-label') ||
      el.querySelector('img[alt]:not([alt=""])');
    if (!named) push('a11y', `ctl[${i}] <${el.tagName.toLowerCase()}> sin nombre accesible`);
  });

  // 5) Headings: exactamente 1 h1 y sin saltos >1 nivel
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')];
  const h1s = headings.filter((h) => h.tagName === 'H1').length;
  if (h1s !== 1) push('structure', `h1 count=${h1s} (esperado 1)`);
  let prev = 0;
  for (const h of headings) {
    const lvl = +h.tagName[1];
    if (prev && lvl > prev + 1) push('structure', `salto h${prev}→h${lvl}: "${(h.textContent || '').trim().slice(0, 60)}"`);
    prev = lvl;
  }

  // 6) Contraste WCAG AA (muestra acotada de elementos visibles con texto)
  const lum = (r, g, b) => {
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const rgb = (s) => {
    const m = (s || '').match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  };
  const bgOf = (el) => {
    let n = el;
    while (n && n !== document.body) {
      const bg = rgb(getComputedStyle(n).backgroundColor);
      if (bg && bg.a > 0.5) return bg;
      n = n.parentElement;
    }
    return { r: 255, g: 255, b: 255 };
  };
  let contrastChecked = 0;
  const sel = 'p,span,h1,h2,h3,h4,li,a,button,label,td,th,div';
  for (const el of document.querySelectorAll(sel)) {
    if (contrastChecked >= 300) break;
    if (!(el.textContent || '').trim() || el.children.length > 3) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') continue;
    const fs = parseFloat(cs.fontSize);
    if (fs < 12) continue;
    const fg = rgb(cs.color);
    if (!fg || fg.a < 0.5) continue;
    const bg = bgOf(el);
    const ratio = (Math.max(lum(fg.r, fg.g, fg.b), lum(bg.r, bg.g, bg.b)) + 0.05) /
                  (Math.min(lum(fg.r, fg.g, fg.b), lum(bg.r, bg.g, bg.b)) + 0.05);
    const min = fs >= 18 || (fs >= 14 && +cs.fontWeight >= 700) ? 3 : 4.5;
    if (ratio < min) {
      contrastChecked++;
      push('contrast', `${ratio.toFixed(2)}:1<${min} fs=${fs}px "${(el.textContent || '').trim().slice(0, 50)}"`);
    }
  }

  // 7) Targets táctiles <32px (solo viewport angosto = mobile)
  if (window.innerWidth < 768) {
    document.querySelectorAll('a[href],button').forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32)) {
        push('touch', `target ${Math.round(r.width)}x${Math.round(r.height)}px: "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}"`);
      }
    });
  }

  // 8) Elementos visibles que desbordan horizontalmente su contenedor o el viewport
  const vw = window.innerWidth;
  document.querySelectorAll('body *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' || cs.visibility === 'hidden') return;
    if (r.right > vw + 2 && r.left < vw) {
      const txt = (el.textContent || '').trim().slice(0, 40);
      push('clip-x', `desborda viewport right+${Math.round(r.right - vw)}px: <${el.tagName.toLowerCase()}> "${txt}"`);
    }
  });

  // 9) Texto truncado: scrollWidth > clientWidth en nodos de texto inline
  document.querySelectorAll('p,span,h1,h2,h3,h4,a,button,li,td,th,label').forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
      const cs = getComputedStyle(el);
      if (cs.overflow === 'visible' && cs.textOverflow !== 'ellipsis') {
        push('truncate', `texto desbordado sin ellipsis: "${(el.textContent || '').trim().slice(0, 50)}"`);
      }
    }
  });

  // 10) Solapamientos: pares de elementos visibles que se pisan (muestra acotada)
  const boxes = [];
  document.querySelectorAll('button,a[href],input,select,textarea,[role="button"]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < window.innerHeight) {
      boxes.push({ el, r });
    }
  });
  let overlapChecked = 0;
  outer: for (let i = 0; i < boxes.length && overlapChecked < 60; i++) {
    for (let j = i + 1; j < boxes.length && overlapChecked < 60; j++) {
      const A = boxes[i].r, B = boxes[j].r;
      const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left);
      const iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
      if (ix > 4 && iy > 4) {
        // Ignora ancestro/descendiente (un link dentro de otro link no es overlap real)
        const ea = boxes[i].el, eb = boxes[j].el;
        if (ea.contains(eb) || eb.contains(ea)) continue;
        overlapChecked++;
        push('overlap', `"${(ea.textContent || '').trim().slice(0, 30)}" pisa "${(eb.textContent || '').trim().slice(0, 30)}" (${Math.round(ix)}x${Math.round(iy)}px)`);
        if (overlapChecked > 15) break outer;
      }
    }
  }

  // 11) Secciones grandes vacías (posible contenido que no cargó)
  document.querySelectorAll('section,main > div').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.height > window.innerHeight * 0.8 && (el.textContent || '').trim().length < 20) {
      push('empty', `<${el.tagName.toLowerCase()}> ${Math.round(r.height)}px casi vacío`);
    }
  });

  return findings.slice(0, 120);
}
