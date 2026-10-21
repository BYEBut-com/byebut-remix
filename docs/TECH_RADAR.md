# Tech Radar — ByeBut Remix

> Este archivo mantiene el estado de tecnologías en el proyecto.
> Cuadrantes: Frameworks, Libraries, Tools, Platforms.
> Anillos: ADOPT, TRIAL, ASSESS, HOLD.

---

## Cómo actualizar

- Agente puede proponer "TRIAL" con justificación de 50-100 chars
- Trial = bleeding edge en staging con feature flag
- Máximo 14 días para evaluar estabilidad
- Si estable → mover a ADOPT con flag ON
- Si inestable → rollback y mover a HOLD

---

## Frameworks

| Tecnología      | Estado  | Justificación                              | Fecha       |
| --------------- | ------- | ------------------------------------------ | ----------- |
| Next.js 16      | ADOPT   | App Router, React 19, producción estable    | 2026-10-19  |
| Express.js      | ADOPT   | Backend principal, battle-tested            | 2026-10-19  |
| Rust Actix-Web  | ADOPT   | Sidecar core, performance comprobada        | 2026-10-19  |
| NestJS          | HOLD    | No adoptado por preferencia Express         | 2026-10-19  |
| tRPC            | HOLD    | No adoptado por preferencia REST/Express    | 2026-10-19  |

---

## Libraries

| Tecnología          | Estado  | Justificación                              | Fecha       |
| ------------------- | ------- | ------------------------------------------ | ----------- |
| pg (Postgres)       | ADOPT   | Cliente oficial, sin ORM overhead          | 2026-10-19  |
| Zod                 | ADOPT   | Schema validation, tipo-safe               | 2026-10-19  |
| ioredis             | ADOPT   | Redis client, estable                       | 2026-10-19  |
| Drizzle ORM         | ASSESS  | Alternativa a pg, evaluar bundle impact     | 2026-10-19  |
| Prisma              | HOLD    | No adoptado por preferencia pg directo      | 2026-10-19  |

---

## Tools

| Tecnología          | Estado  | Justificación                              | Fecha       |
| ------------------- | ------- | ------------------------------------------ | ----------- |
| winston/pino        | ADOPT   | Logging estructurado, producción            | 2026-10-19  |
| tracing (Rust)      | ADOPT   | Logging estándar Rust                       | 2026-10-19  |
| rust-analyzer      | ADOPT   | DX mejorada, check-on-save habilitado       | 2026-10-19  |
| Vitest              | ADOPT   | Testing moderno, rápido                    | 2026-10-19  |

---

## Platforms

| Tecnología          | Estado  | Justificación                              | Fecha       |
| ------------------- | ------- | ------------------------------------------ | ----------- |
| Supabase            | ADOPT   | DB, Auth, Storage                          | 2026-10-19  |
| Vercel              | ADOPT   | Frontend deployment                        | 2026-10-19  |
| Render              | ADOPT   | Backend deployment (Express + Rust)         | 2026-10-19  |
| Railway             | HOLD    | Fallback, no deployment principal            | 2026-10-19  |
| Hetzner + Coolify   | ASSESS  | Alternativa self-hosted, evaluar costos     | 2026-10-19  |

---

## Protocolo de Trial

Para probar una tecnología en TRIAL:

1. Agregar a Tech Radar con estado TRIAL
2. Implementar con feature flag: `FEATURE_{TECH}_ENABLED=false`
3. Deploy solo en staging
4. Evaluar por máximo 14 días
5. Documentar resultado en `.harness/trace/tech-trials/YYYY-MM-DD-{tech}.md`
6. Si estable → ADOPT con flag ON
7. Si inestable → HOLD + rollback

---

_Última actualización: 2026-10-19 — Refactor flexibilidad AGENTS.md_
