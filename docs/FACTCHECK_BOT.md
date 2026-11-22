# ByeBut FactCheck Bot — WhatsApp & Telegram

Bot de verificación factual para el usuario final: mandás el texto de un post,
un forward viral o el link de una nota y el bot responde veredicto por
afirmación con fuentes. Consume el factcheck existente
(`POST /api/v1/factcheck` en `rust-prediction-sidecar` :8087).

Implementado 2026-11-22 (item P1 de `docs/MONETIZATION_ANALYSIS_2026-11-22.md`).

## Arquitectura

```
WhatsApp ──Twilio──┐
                   ├─► POST /api/v1/bots/{whatsapp|telegram}  (Express :3002)
Telegram ───────────┘         │  verify firma/secret → 200 inmediato
                              ▼  process async
                    factcheckBot/bot.ts
                      ├─ comandos (/start /ayuda /verificar)
                      ├─ cuota diaria (Supabase factcheck_bot_usage)
                      ├─ linkExtractor (fetch URL → texto)
                      ├─ POST :8087/api/v1/factcheck (mode fast)
                      └─ formatter → reply por el canal
```

El bot vive en **Express**, no en el sidecar: es I/O de mensajería + cuota +
funnel de conversión — dominio de Express (Twilio, Supabase, billing).

## Endpoints

| Método | Ruta                        | Descripción                                  |
| ------ | --------------------------- | -------------------------------------------- |
| POST   | `/api/v1/bots/whatsapp`     | Webhook Twilio (form-urlencoded + firma HMAC) |
| POST   | `/api/v1/bots/telegram`     | Webhook Telegram (JSON + secret token)        |
| GET    | `/api/v1/bots/status`       | Health: creds, sidecar reachable, canales     |

Auth: **no JWT** — la firma de Twilio (`X-Twilio-Signature`) y el
`X-Telegram-Bot-Api-Secret-Token` son la autenticación. Kill-switch:
`BYEBUT_FC_BOT_ENABLED=on` (sin eso, 503).

## Qué acepta

- Texto libre → verificación directa.
- `/start`, `/ayuda`, `/verificar <texto>`.
- Links http(s) → fetch server-side + extracción de texto (cap 8K chars,
  máx 2 URLs, timeout 10s, anti-SSRFF básico por size/redirects).
- Imágenes → por ahora responde aviso (OCR es fase 2; no hay OCR funcional
  en el repo). Si viene imagen con caption, verifica el caption.

## Monetización (MVP: freemium instrumentado)

- `BYEBUT_FC_BOT_FREE_DAILY` verificaciones gratis por día (UTC, default 5)
  por remitente. El remitente se guarda **solo como hash**
  (sha256 + `BYEBUT_FC_BOT_HASH_SALT`) — nunca teléfono/username plano.
- Superada la cuota → mensaje upsell con link a `/factcheck` (planes Pro /
  créditos pay-per-use).
- **Por qué no billing por chat todavía**: primero medir. Cada evento queda
  en `factcheck_bot_events` (message/verify/upsell/error/command + veredicto
  + claim_count) y el consumo en `factcheck_bot_usage`. Con ese funnel se
  decide si mapear teléfonos a keys de créditos (fase 2).

## Setup

### Variables de entorno

Ver `.env.example` sección "FACTCHECK BOT". Resumen:

```env
BYEBUT_FC_BOT_ENABLED=on
BYEBUT_FC_BOT_API_KEY=<key del sidecar :8087>
BYEBUT_FC_BOT_FREE_DAILY=5
BYEBUT_FC_BOT_HASH_SALT=<random>
# WhatsApp (reusa TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER)
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886   # sandbox o número Business
TWILIO_WEBHOOK_URL=https://byebut.com/api/v1/bots/whatsapp
# Telegram
TELEGRAM_BOT_TOKEN=<token de @BotFather>
TELEGRAM_WEBHOOK_SECRET=<random>
```

### Base de datos

Aplicar `supabase/migrations/20261123000003_factcheck_bot.sql`
(tablas `factcheck_bot_usage` + `factcheck_bot_events`, RLS solo service_role).

### WhatsApp (Twilio)

1. Cuenta Twilio → WhatsApp Sandbox (pruebas) o número WhatsApp Business.
2. En el sandbox, cada usuario debe mandar `join <codigo>` una vez.
3. Configurar el webhook del número/sandbox a
   `https://<dominio>/api/v1/bots/whatsapp` (método POST).
   `TWILIO_WEBHOOK_URL` debe ser **exactamente** esa URL — Twilio firma la
   URL completa.

### Telegram

1. Crear bot con @BotFather → `TELEGRAM_BOT_TOKEN`.
2. ```bash
   TELEGRAM_BOT_TOKEN=... BYEBUT_PUBLIC_URL=https://byebut.com \
     npx tsx server/scripts/setupTelegramWebhook.ts
   ```
   El script llama `setWebhook` con `secret_token` y te imprime el
   `TELEGRAM_WEBHOOK_SECRET` a configurar. `--delete` quita el webhook.

## Costo y límites honestos

- Twilio WhatsApp cobra por mensaje (~USD 0.005–0.08 según país); la cuota
  gratis lo acota. Meta Cloud API directa sería más barata — el adapter
  `ChannelAdapter` ya lo permite como canal adicional.
- El factcheck en `mode:"fast"` puede tardar decenas de segundos; los
  webhooks responden 200 inmediato y procesan async (los proveedores
  reintentan si tardás).
- Anti-abuso: cuota diaria por sender + kill-switch + firma/secret
  obligatorios. Si la DB de cuota falla, el bot degrada fail-open con warn
  (la cuota es anti-abuso, no billing).

## Tests

```bash
npx vitest run --config vitest.config.ts server/services/factcheckBot
```

30 tests: formatter, comandos, linkExtractor, quota (hash), canales
(normalización, firma, send con fallback Markdown).
