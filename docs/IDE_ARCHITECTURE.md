# Arquitectura del IDE de ByeBut (Reingeniería Chat-First)

> **Creado:** 2026-12-27 · **Última verificación:** 2026-12-27 · **Referencia:** `.harness/ide-redesign-prompt.md`

## Resumen

El dashboard IDE (`landing-next/src/components/ide/IDEDashboard.tsx`, 5.819 líneas) está siendo migrado progresivamente desde un monolito GUI-first con 26+ modos de sidebar hacia una arquitectura **chat-first, modular y on-demand** inspirada en flujos minimalistas.

## Módulos nuevos (base modular)

| Módulo | Responsabilidad |
| --- | --- |
| `landing-next/src/components/ide/icons/IDEIcons.tsx` | Iconos SVG atómicos reutilizables (sin SVGs inline duplicados). |
| `landing-next/src/components/ide/panels/panelRegistry.ts` | Registro de paneles por tier (`essential`, `on-demand`, `lab`), aliases slash (`/git`, `/nervio`, `/quantum`, etc.) y tabla canónica de shortcuts. |
| `landing-next/src/components/ide/chat/ChatFirstBar.tsx` | Barra de comandos chat-first que resuelve intención libre o invocación de paneles ocultos bajo demanda, con feedback estructurado (`success`, `pending`, `error`). |

## Tiers de paneles

- **Essential (visibles por defecto — 4):** `explorer`, `search`, `git`, `activity`.
- **On-demand (invocados desde chat o palette):** `chat-build`, `problems`, `testing`, `metrics`, `workflows`, `nervio-monitor`, `duo-playground`, `panel-order`.
- **Lab (ocultos por defecto, comando `/alias`):** `predictions`, `app-generator`, `topology-3d`, `auto-discovery`, `evolution-ledger`, `technical-debt`, `local-rust`, `full-stack`, `continuous-learning`, `tech-radar`, `biological-systems`, `multiverse`, `quantum-swarm`, `quantum-speculative`, `knowledge-synthesizer`, `energy-lab`, `self-play`, `voice-commands`, `audio-recorder`.

## Shortcuts canónicos (5)

| Shortcut | Acción |
| --- | --- |
| `Ctrl+P` | Quick Open (archivos) |
| `Ctrl+Shift+P` | Command Palette (comandos y paneles lab) |
| ``Ctrl+` `` | Mostrar / ocultar terminal |
| `Ctrl+B` | Mostrar / ocultar sidebar |
| `Escape` | Cerrar modal o panel activo |

## Próximos pasos de migración

1. Montar `ChatFirstBar` en `IDEDashboard.tsx` y conectar `onSubmitIntent` al agente (`ByeButAgentConsole`).
2. Filtrar `SemanticSidebar` por defecto a `ESSENTIAL_SIDEBAR_MODES` y abrir paneles `on-demand`/`lab` desde `panelRegistry`.
3. Reemplazar los SVGs inline en `IDEDashboard.tsx` por `IDEIcons.tsx`.
4. Extraer hooks de learning y lógica de terminal a `hooks/ide/`.
