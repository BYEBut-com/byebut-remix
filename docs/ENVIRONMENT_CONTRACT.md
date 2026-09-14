# Environment Contract

`config/env-contract.json` is the canonical list of environment variable names, scopes, required values, and safe examples.

## Workflow

- `npm run config:sync` updates only tracked public templates with missing placeholder entries.
- `npm run config:check` fails when a template is missing a contract variable, contains a secret value, or a runtime check receives a placeholder.
- CI runs `npm run config:check` before lint, typecheck, and tests.

## Secrets

Production credentials belong only in the provider secret stores:

- GitHub Actions Secrets for CI and deployments
- Railway Variables for backend and Rust services
- Vercel Environment Variables for frontend values, only when they are `NEXT_PUBLIC_*`
- Local `.env*` files for development, never committed

The contract intentionally does not contain credential values. Provider synchronization must be performed by an authenticated operator or a secrets manager, and should fail when a required secret is unavailable.

## Rules

- Never copy `.env` into `.env.example`.
- Never put service-role keys, database URLs with passwords, provider tokens, or signing secrets in documentation.
- Use `config:sync` after adding a variable to application code.
- Run `config:check` before deployment and after changing provider variables.
- Rotate every credential that has appeared in repository history or chat before using it in production.
