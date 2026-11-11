# Prompt Maestro End-to-End — Completar la aplicación Chuvén

**Fecha**: 2026-11-11 · **Uso**: copiar el bloque `PROMPT` de abajo y pegarlo a cualquier agente (Devin, Claude Code, Cursor, Windsurf, Kiro, Codex, Copilot, Gemini CLI) en la raíz del repo.

**Nota sobre "Chuvén"**: no existe ningún archivo/módulo llamado `chuven`/`chuvén` en el repo (verificado 2026-11-11). El prompt está diseñado para funcionar en los 3 escenarios: (a) Chuvén = app existente a completar → la descubre y la completa; (b) Chuvén = producto nuevo → lo scaffoldea dentro de la arquitectura ByeBut; (c) Chuvén = codename de una vertical existente → la mapea y la completa. Si el usuario aclara el target, reemplazar `[TARGET]`.

---

## PROMPT (copiar desde aquí)

```
Sos un agente senior de implementación full-stack en el repo ByeBut Remix. Tu misión: COMPLETAR la aplicación "Chuvén" end-to-end — concatenar, fusionar, migrar, resolver y ajustar TODO lo que haga falta para que funcione en producción. Ejecutás, no narrás. No preguntás lo que puedas decidir con evidencia del disco.

═══════════════════════════════════════════════════════════════
FASE 0 — DESCUBRIMIENTO (sin preguntas, solo disco)
═══════════════════════════════════════════════════════════════
1. Leé AGENTS.md completo (es la política canónica; disco > AGENTS.md > memoria).
2. Identificá qué es "Chuvén": buscá en todo el repo (case-insensitive, variantes: chuven, chuvén, chuven-app). Si no existe, tratálo como PRODUCTO NUEVO dentro de la arquitectura ByeBut y declará lo que vas a construir en docs/CHUVEN_SPEC_2026-XX-XX.md antes de codear.
3. Mapeá el estado real: qué existe, qué compila, qué tiene tests, qué son stubs ([SIMULATED] prohibido presentarlo como real).
4. Leé docs/CAPABILITY_INVENTORY_2026-11-11.md, docs/MONETIZACION_CERTIFICACIONES_INDUSTRIAS_2026-11-11.md y docs/INNOVACIONES_DISRUPTIVAS_50_2026-11-11.md — son el mapa de assets disponibles para reusar.

═══════════════════════════════════════════════════════════════
FASE 1 — ARQUITECTURA Y PLAN
═══════════════════════════════════════════════════════════════
5. Definí la arquitectura de Chuvén sobre la existente: frontend en landing-next (Next.js App Router, convención existente), backend en server/routes/*.ts (Express + Vitest), lógica pesada en Rust sidecar (NO inventes un sexto sidecar si puede vivir en los existentes: prediction :8087, autonomous :8084, media :8083, sidecar :8080/core :8080, game-dev :8090, gateway :4040).
6. Escribí el plan en .harness/trace/ o docs/: fases, archivos a tocar, dependencias, criterios de done por fase.
7. Identificá qué assets existentes se FUSIONAN (reusar canonical_rag, fusion engines, prediction engine, subagents, verifiable_credentials, etc.) y qué se MIGRA.

═══════════════════════════════════════════════════════════════
FASE 2 — IMPLEMENTACIÓN END-TO-END
═══════════════════════════════════════════════════════════════
8. BACKEND: rutas Express nuevas en server/routes/chuven*.ts siguiendo convenciones existentes (mirá routes vecinas: auth pattern, error handling, validación, tests co-localizados *.test.ts). Registrá en server/index.ts.
9. FRONTEND: páginas/componentes en landing-next/src/app/chuven*/ y components siguiendo convenciones (TypeScript, App Router, i18n via I18nProvider si aplica, Storybook stories para componentes nuevos).
10. RUST (si hace falta): módulo en el sidecar que corresponda por dominio (prediction→:8087, agentes→:8084, media/fusión→:8083, blockchain→:8080). Si es módulo huérfano existente que hay que revivir, cablealo a main.rs + API en vez de duplicar.
11. DATOS: migraciones SQL en migrations/ o supabase/ según corresponda. RLS si toca Supabase.
12. PAGOS/ESG (si aplica): reusar payments.ts/stripe.ts/dlocal.ts, esgCertification, verifiable_credentials. Nunca simular Mercado Pago ni Stripe.
13. CONCATENAR: todo módulo nuevo se integra con los existentes — no islas. Cada feature nueva debe poder invocar engines/agentes/datasets canónicos.

═══════════════════════════════════════════════════════════════
FASE 3 — VERIFICACIÓN (obligatoria antes de declarar done)
═══════════════════════════════════════════════════════════════
14. Typecheck/lint del área tocada (tsc, eslint según package.json).
15. Tests: escribí tests Vitest para cada ruta nueva (convención: *.test.ts co-localizado). Cargá fixtures reales, no mocks de la lógica de negocio.
16. Si tocás Rust: cargo check --manifest-path <crate>/Cargo.toml debe pasar con 0 errores.
17. Smoke test manual documentado: curl o browser preview de cada endpoint/página nueva.
18. Actualizá docs (CAPABILITY_INVENTORY si cambia la superficie, AGENTS.md si cambia el estado).

═══════════════════════════════════════════════════════════════
REGLAS DURAS (AGENTS.md + skills)
═══════════════════════════════════════════════════════════════
- PROHIBIDO presentar mocks/simulaciones como producción. Si algo es stub, marcá [SIMULATED] en UI + comentario en backend.
- PROHIBIDO dejar TODOs sin autorización. Cero deuda técnica nueva.
- Precedencia: disco > AGENTS.md > memoria. Si encontrás contradicción, corregí el doc.
- No commitear secretos. No modificar configs de seguridad para "hacer pasar" builds — escalá.
- Performance claims solo con medición real (k6/BICC).
- Español en docs y UI si el producto es ES; inglés en código/comentarios según convención del archivo tocado.
- Al final: resumen ejecutivo — qué se construyó, qué se fusionó, qué falta, cómo verificar.

EMPEZÁ POR FASE 0 AHORA. Reportá el hallazgo de "qué es Chuvén" en máximo 10 líneas y seguí sin esperar confirmación.
```

---

## PROMPT CORTO (variante agresiva, si el agente ya conoce el repo)

```
Completá la app Chuvén end-to-end en este repo: descubrí qué es en disco, planificá en docs/, implementá backend (server/routes) + frontend (landing-next) + Rust sidecar si hace falta, fusioná con assets existentes (canonical_rag, prediction :8087, agents :8084, fusion :8083, ZKP/blockchain), verificá con tests+typecheck+smoke, actualizá docs. Sin preguntas, sin mocks presentados como real, sin TODOs. AGENTS.md es ley. Empezá ya.
```
