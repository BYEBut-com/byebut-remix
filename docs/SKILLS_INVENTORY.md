# Inventario de skills del ecosistema (2026-11-20)

> Generado por `byebut-skill-forge` (discovery paso 1). Solo frontmatter;
> re-escanear si se agregan skills. Las raíces `~/.cursor`, `~/.copilot` y
> `~/.codeium/windsurf` son **espejos** del mismo set Unity — se listan una vez.

## Repo — `.agents/skills/` (canónicas ByeBut)

| Skill                                          | Propósito                                                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `byebut-asset-forge`                           | Generación/postproceso de assets de juego (chroma-key, trim, playbooks por género, rust-media :8083) |
| `byebut-domain`                                | Dominio canónico `byebut.com` — toda URL pública                                                     |
| `byebut-excellence`                            | Routing de tareas a agentes especializados del swarm (:8084)                                         |
| `byebut-nervio`                                | Coordinación multi-agente: intents, commitments, CLI nervio, gate del enjambre                       |
| `byebut-skill-forge`                           | **Meta-skill**: crear/auditar/deduplicar skills en todas las raíces                                  |
| `supabase`, `supabase-postgres-best-practices` | Supabase (auth, RLS, schema, skills oficiales)                                                       |

## Repo — `.devin/skills/`

| Skill                                          | Propósito                                         |
| ---------------------------------------------- | ------------------------------------------------- |
| `supabase`, `supabase-postgres-best-practices` | (espejo de las de `.agents/skills/` — duplicadas) |
| `declarative-repo-setup`                       | Generar `environment.yaml` para Devin snapshots   |
| `upload-secrets`                               | Subir secrets a Devin Cloud sin exponerlos        |

## Usuario — `~/.agents/skills/` y `~/.claude/skills/`

| Skill               | Propósito                                                     |
| ------------------- | ------------------------------------------------------------- |
| `use-railway`       | Operar Railway (deploys, domains, variables, troubleshooting) |
| `microsoft-foundry` | Azure AI Foundry: agents, evals, fine-tuning, RAG             |

## Usuario — `~/.cursor|copilot|codeium` (espejo Unity, ~34 skills)

Set completo de skills Unity (URP, 2D, UI Toolkit, multiplayer, Vivox,
localization, shaders, playbooks de optimización, `unity-cli`,
`unity-pipeline`, etc.). Mismo contenido replicado en las 3 raíces.

## Dedup detectado

- `supabase` + `supabase-postgres-best-practices` existen en `.agents/skills/`
  Y `.devin/skills/` — candidata a consolidar si divergen.
- `use-railway` existe en `~/.agents` y `~/.claude` — mismo espejo.
- Las 34 skills Unity son un solo set espejado ×3 raíces.

## Cómo mantener este archivo

Re-correr el paso 1 de `byebut-skill-forge` cuando se agreguen skills.
Si una skill nueva es canónica del repo → `.agents/skills/byebut-*`;
si es del entorno del usuario → raíz `~/` correspondiente (no se commitea).
