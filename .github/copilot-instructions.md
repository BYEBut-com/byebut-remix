# GitHub Copilot Instructions — ByeBut

## Product Context

ByeBut es una **Plataforma de Bienestar Digital** multi-segmento.

| Segmento    | Prioridad | Descripción                                               |
| ----------- | --------- | --------------------------------------------------------- |
| **Familia** | PRIMARY   | Control parental, bienestar infantil, límites de uso      |
| **Empresa** | SECONDARY | Productividad, wellbeing laboral, gestión de dispositivos |
| **Escuela** | TERTIARY  | Entornos educativos seguros, monitoreo pedagógico         |

**Módulo ESG**: diferenciador opcional (carbon tracking, GRI/SASB/TCFD). No es core MVP. Roadmap Q4 2026.

## Stack Técnico

- **Frontend**: Next.js 14 (App Router) puerto 3000, PWA (`byebut-pwa`)
- **Backend**: Express.js puerto 3002
- **DB**: Supabase Postgres + `pg` client
- **Local-First**: Rust Sidecar (Actix-Web + Axum WS) puerto 8080
- **Device Agent**: Python 3.8+

## Reglas Operativas Completas

Ver instrucciones completas en la raíz del repo:

@AGENTS.md
