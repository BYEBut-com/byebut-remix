# Manual de Diseño — ByeBut

> **Qué es**: el lenguaje visual del producto — tokens, componentes base, patrones UX.
> **Público vs interno**: el diseño del dashboard/verticales es para el usuario final; el IDE y `/admin/internal/*` tienen su propio tema oscuro operativo (`#0B0F19`, Monaco) y no comparten lenguaje con el producto.
> **Invalidan este manual**: cambio de tokens en `globals.css`, nuevo componente base en `components/ui/`, decisión de theming del usuario.

## 1. Tokens y tema

- Fuente de tokens: `landing-next/src/app/globals.css` (CSS variables shadcn-style: `--background`, `--card`, `--primary`, `--muted`, `--border`, más variantes dark/light).
- Tema operativo del IDE: `#0B0F19` (slate-950-ish) — hardcodeado en componentes IDE, NO usar en dashboards de usuario.
- Doc de referencia: `docs/THEME_SYSTEM.md` · spec de theming por usuario: `docs/DASHBOARD_THEMING_SPEC.md` (preferencias: fondo, densidad, módulos — pendiente de implementación).

## 2. Componentes base

`landing-next/src/components/ui/` — sobre `components/ui/dialog.tsx` se construyó el sistema de confirmación:

- **`confirm-dialog.tsx`**: `ConfirmProvider` (montado UNA vez en `dashboard/layout.tsx`) + `useConfirm()` → `confirm({title?, message, confirmLabel?, cancelLabel?, destructive?}): Promise<boolean>`.
  - `useConfirm()` devuelve la función directamente (NO `{confirm}`).
  - Fuera de provider hace fallback a `window.confirm` (tests/storybooks) — en producto siempre hay provider.
  - REGLA: nunca `window.confirm`/`window.alert`/`alert()` nativo en código nuevo de dashboards.
- **Spinner**: componente de loading canónico — reemplaza texto plano "Cargando…" en estados de carga (caption corta OK si va acompañada del spinner).
- **Dialog**: base de modales; overlays deben atrapar foco (focus-trap) y cerrar con Escape.

## 3. Patrones UX verificados

- **Grids responsivos + skeletons**: auditoría FASE 4 (2026-12-17) dejó dark theme consistente y grids responsivos en dashboards.
- **Feedback**: `toast` (sonner-style) para errores/éxitos; `confirm` destructivo solo para acciones irreversibles (eliminar, cancelar suscripción).
- **Loading**: skeleton/spinner, nunca texto plano solo.
- **i18n**: español rioplatense en toda copy visible al usuario (voseo).

## 4. Accesibilidad

- `docs/ACCESIBILIDAD_WCAG_AA.md` + `docs/ACCESSIBILITY_GUIDELINES.md` — objetivo WCAG AA.
- Mínimos: contraste, focus visible, focus-trap en modales, labels en inputs, `aria-*` en grids interactivos.

## 5. Docs de diseño históricas (referencia, NO verdad actual)

Auditorías y análisis fechados en `docs/` (UX_VISUAL_COHERENCE, MICRO_INTERACCIONES_GUIA, CASINO_UX_*, PROMPT_MAESTRO_UX): útiles como contexto, verificar contra código antes de afirmar nada.
