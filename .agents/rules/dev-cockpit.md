# Dev Cockpit & Mapa de Rutas (`landing-next`)

> **Creado:** 2026-12-30 22:29 UYT · **Alcance:** Solo entorno de desarrollo (`NODE_ENV !== 'production'`).

## Acceso rápido (con `npm run dev` en `landing-next/`)

- **Mapa de rutas:** `http://127.0.0.1:3100/dev-routes`
  - Lista en tiempo real las páginas de `landing-next/src/app/**/page.tsx` agrupadas por área, con buscador y filtro por señales de estilo (`editorial`, `emerald`, `slate-dark`, `light-generic`).
  - Bloqueada en producción con `notFound()`.
- **Dev Cockpit (cableado vs. paridad estratégica):** `http://127.0.0.1:3100/dev-audit`
  - Cruza `landing-next/audit/audit-snapshot.json` (dato real del repo) con `landing-next/audit/benchmarks.json` (referencia estratégica).
  - Muestra barras SVG de paridad, matriz esfuerzo vs. impacto, cola de prioridad por ROI, APIs sin match directo y candidatos huérfanos.
  - Bloqueada en producción con `notFound()`.

## Regenerar snapshot on-demand

```bash
cd landing-next && npm run audit:generate
```

- Ejecuta `landing-next/scripts/audit-snapshot.mjs` (zero dependencias, cero procesos en segundo plano).
- Actualiza `landing-next/audit/audit-snapshot.json`.
- Recargá `/dev-audit` en el navegador (no hace falta reiniciar el dev server).

## Enlaces discretos en el footer

- `landing-next/src/components/sections/FooterPremium.tsx` muestra los accesos `/dev-routes` y `/dev-audit` **solo** cuando `process.env.NODE_ENV !== 'production'`. En producción no renderiza nada.

## Design Tokens (Single Source of Truth)

- Fuente editorial viva: `landing-next/src/styles/landing-editorial.css`
- Espejo global en `:root`: `landing-next/src/app/globals.css` (`--le-paper`, `--le-paper-alt`, `--le-card`, `--le-obsidian`, `--le-vermilion`, `--le-lime`, `--le-font-*`, `--le-ease`).
- Regla: las páginas públicas nuevas o migradas (como `/pricing`) consumen los tokens `--le-*` de `:root`; no hardcodear paletas legacy (`emerald`/`slate`).
