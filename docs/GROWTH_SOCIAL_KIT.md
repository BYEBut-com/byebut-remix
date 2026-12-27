# Kit Operativo de Crecimiento y Distribución Social — ByeBut (`byebut.com`)

**Creado:** 2026-12-27  
**Última verificación:** 2026-12-27  
**Mercado base:** Uruguay & LatAm (`es-UY`, español rioplatense)  
**Dominio canónico:** `https://byebut.com` (SSOT: `docs/DOMAIN.md`)  
**Código fuente asociado:**
- `landing-next/src/lib/socialChannels.ts` (registro central de las 13 redes + builders UTM y Share Intents)
- `landing-next/src/components/growth/SocialShareBar.tsx` (barra reutilizable de compartir con UTM)
- `landing-next/src/components/video/VideoStudioDistributionPanel.tsx` (panel de salida multi-canal en `/video-studio`)
- `landing-next/src/app/video-studio/layout.tsx` (SEO metadata + `SoftwareApplication` JSON-LD)
- `landing-next/src/app/demo/page.tsx` (hub de demos y gancho gratuito `FactCheck` sin cuenta + `SocialShareBar`)
- `landing-next/src/lib/leadAttribution.ts` (atribución `utm_source` / `utm_medium` / `utm_campaign` / `utm_content`)

> **Regla de veracidad:** Ningún texto, bio o guion de este kit incluye porcentajes de ahorro inventados, clientes ficticios, certificaciones no auditadas ni promesas de rentabilidad sobre `$BYE` (experimental).

---

## 1. Matriz del ecosistema (13 redes)

| Red | Tier en código | Env var (`landing-next`) | Visible en UI hoy | Rol estratégico | Automatización sin costo / gate |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **YouTube** | `primary` | `NEXT_PUBLIC_SOCIAL_YOUTUBE_URL` | Al cargar URL | Descubrimiento orgánico (Shorts 9:16 + demos 16:9) | `manual_review` (aprobación antes de subir) |
| **Telegram** | `primary` | `NEXT_PUBLIC_SOCIAL_TELEGRAM_URL` | Al cargar URL | Canal broadcast directo + alertas RSS | `bot_api` (Telegram Bot API gratis; requiere `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHANNEL_ID`) |
| **Facebook** | `primary` | `NEXT_PUBLIC_SOCIAL_FACEBOOK_URL` | Al cargar URL | Alcance masivo UY/LatAm + Reels + grupos | `share_intent` / publicación revisada |
| **Instagram** | `primary` | `NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL` | Al cargar URL | Marca visual, Reels y carruseles | `manual_review` (sin auto-post sin aprobación) |
| **GitHub** | `primary` | `NEXT_PUBLIC_SOCIAL_GITHUB_URL` | **Sí** (`https://github.com/byebut`) | Confianza técnica, CLI, docs y releases | `github_actions` (release notes / webhooks) |
| **X** | `extended` | `NEXT_PUBLIC_SOCIAL_X_URL` | Opcional | Hilos cortos, build-in-public, clipping | `share_intent` (API de X tiene costo/límites) |
| **Substack** | `extended` | `NEXT_PUBLIC_SOCIAL_SUBSTACK_URL` | Opcional | Ensayos técnicos, transparencia y SEO largo | `rss_webhook` (RSS nativo gratis → Telegram/Discord) |
| **Discord** | `extended` | `NEXT_PUBLIC_SOCIAL_DISCORD_URL` | Opcional | Comunidad de builders y soporte técnico | `rss_webhook` (Webhooks nativos gratis; `DISCORD_WEBHOOK_URL`) |
| **Twitch** | `extended` | `NEXT_PUBLIC_SOCIAL_TWITCH_URL` | Opcional | Build-in-public y demos en vivo | `manual_review` (recortes exportados desde Video Studio) |
| **WhatsApp** | `extended` | `NEXT_PUBLIC_SOCIAL_WHATSAPP_URL` | Opcional | Canal/difusión de baja fricción en UY/LatAm | `share_intent` (WhatsApp Business API solo con aprobación) |
| **Reddit** | `extended` | `NEXT_PUBLIC_SOCIAL_REDDIT_URL` | Opcional | Tráfico técnico de alta intención (factcheck, tools) | `share_intent` (participación humana anti-spam) |
| **Binance Square** | `crypto` | `NEXT_PUBLIC_SOCIAL_BINANCE_URL` | Opcional | Notas de producto y transparencia `$BYE` (experimental) | `manual_review` (sin claims financieros) |
| **CoinMarketCap** | `crypto` | `NEXT_PUBLIC_SOCIAL_CMC_URL` | Opcional | Updates de ecosistema (solo si `$BYE` está listado) | `manual_review` (requiere verificación oficial) |

---

## 2. Bios optimizadas (español rioplatense, UY/LatAm)

- **YouTube:**  
  `ByeBut — Herramientas web, agente para Windows y CLI. Demos reales de verificación factual (FactCheck), Estudio de Video, ahorro energético y desarrollo desde Uruguay para LatAm. Probá gratis en byebut.com/demo`
- **Telegram (canal broadcast):**  
  `Novedades, demos cortas y herramientas gratuitas de ByeBut (byebut.com). Probá FactCheck sin cuenta y seguí los lanzamientos de cada módulo. Hecho en Uruguay.`
- **Facebook / Instagram:**  
  `Controlá tu ecosistema digital con herramientas web, agente para Windows y CLI. Verificación factual gratis en byebut.com/factcheck · Estudio de Video · Demos en vivo.`
- **X (Twitter):**  
  `ByeBut: herramientas web, agente Windows y CLI. Verificación factual con fuentes oficiales, Carbon API, Estudio de Video y orquestación multi-agente. Build-in-public desde Montevideo.`
- **Substack:**  
  `Notas técnicas y avances reales de ByeBut: verificación factual, arquitectura Rust/Next.js, automatización y herramientas públicas. Sin humo ni métricas inventadas.`
- **Discord:**  
  `Comunidad de ByeBut para builders, devs y usuarios que prueban nuestras herramientas web, CLI, FactCheck API y Estudio de Video.`
- **Twitch:**  
  `Build-in-public y demos técnicas de ByeBut (Next.js, Express, sidecars Rust y Video Studio). Preguntas en vivo y pruebas reales.`
- **WhatsApp (Canal):**  
  `Canal oficial de ByeBut: lanzamientos, guías breves y acceso directo a nuestras demos gratuitas en byebut.com/demo.`
- **Reddit (perfil/sub):**  
  `Equipo de ByeBut (Uruguay). Compartimos herramientas técnicas verificables: API de verificación factual con fuentes oficiales, CLI y módulos de automatización.`
- **Binance Square / CoinMarketCap (cuando corresponda):**  
  `ByeBut es un ecosistema de herramientas web, agente de dispositivo y CLI. El token $BYE es experimental y no constituye asesoramiento financiero. Más info en byebut.com/legal/crypto-risk-disclosure`

---

## 3. Gancho de adquisición (Lead Magnet sin fricción)

El mejor gancho **ya existe y está en producción/disco**:
1. **`/factcheck`** (`Gratis, sin cuenta` según `landing-next/src/app/demo/page.tsx`): permite probar verificación factual contra fuentes oficiales sin registrarse. Ideal para viralizar en **Telegram, WhatsApp, X, Reddit y Shorts**.
2. **`/demo`**: concentra las demos (`FactCheck`, `Tasación`, `ROI Energético`, `Órbita`, `Games`, `Studio`). Ahora incluye metadata SEO completa y `SocialShareBar` con UTM automático.
3. **`/video-studio`**: permite producir clips y copiar el enlace con UTM para las 12 redes de distribución desde `VideoStudioDistributionPanel`.

---

## 4. Calendario de 14 días (listo para ejecutar)

| Día | Formato principal | Tema / ángulo (100% real) | Redes prioritarias | CTA (con UTM) |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Short / Reel (30s) | "Probá verificar un dato oficial en segundos sin crear cuenta" | YouTube, Instagram, Facebook, Telegram | `/factcheck` |
| **2** | Post + Link | Lanzamiento del hub `/demo` (qué es gratis sin cuenta y qué requiere cuenta) | Telegram, WhatsApp, X | `/demo` |
| **3** | Carrusel / Hilo | Qué es ByeBut hoy: Cloud + Agent Windows + CLI (alcance real por módulo) | Instagram, X, Facebook | `/` |
| **4** | Demo técnica (45s) | Recorrido por `/video-studio`: pestañas, editor, generador y hub UTM | YouTube, Discord, Twitch | `/video-studio` |
| **5** | Ensayo corto | Por qué separamos herramientas públicas de módulos experimentales (`$BYE`) | Substack, Reddit, Binance Square | `/legal/crypto-risk-disclosure` |
| **6** | Clip (30s) | Qué es `tasación` de dominios y cómo explorarla paso a paso | YouTube, Instagram, Facebook | `/tasacion` |
| **7** | Broadcast semanal | Resumen de la semana + 1 herramienta para probar en 1 minuto | Telegram, WhatsApp, Substack | `/demo` |
| **8** | Short / Reel (35s) | Cómo funciona el tracking UTM por red sin SDKs pagos | YouTube, X, Discord | `/video-studio` |
| **9** | Post técnico | Carbon API (Scope 1/2/3 y self-attestation criptográfica transparente) | X, Substack, Reddit | `/carbon` |
| **10** | Clip en vivo | Build-in-public: cómo conectamos Rust + Next.js en ByeBut | Twitch, YouTube, GitHub | `/developers` |
| **11** | Carrusel | 3 cosas que ByeBut NO te promete (transparencia radical anti-humo) | Instagram, Facebook, Telegram | `/about` |
| **12** | Post comunidad | Pregunta abierta: ¿qué dato oficial querés verificar primero en FactCheck? | Telegram, WhatsApp, Discord | `/factcheck` |
| **13** | Update ecosistema | Estado real de la plataforma y changelog verificable | GitHub, Binance Square, CMC* | `/roadmap` |
| **14** | Resumen + invitación | Recorrido completo: entrá por `/demo`, probá FactCheck y sumate al canal | Todas las activas | `/demo` |

*CMC solo una vez verificado el listado/perfil oficial.*

---

## 5. Cinco guiones listos para Video Studio

1. **Guion 1 — FactCheck en 30s (Gancho viral)**  
   - *Hook (0-3s):* "¿Te pasan un dato económico y no sabés si es real?"  
   - *Demo (3-22s):* Mostrá `/factcheck` verificando una afirmación contra fuentes oficiales (INE, BCRA, BCB, Eurostat, World Bank).  
   - *CTA (22-30s):* "Probá gratis y sin cuenta en byebut.com/factcheck — link en la descripción."
2. **Guion 2 — Hub `/demo` en 35s**  
   - *Hook:* "Entrás a byebut.com/demo y en un clic ves qué herramientas están abiertas hoy."  
   - *Demo:* Scroll por FactCheck, Tasación, ROI Energético y Órbita.  
   - *CTA:* "Entrá y contanos en Telegram cuál te sirvió más."
3. **Guion 3 — Estudio de Video + Hub de Distribución (40s)**  
   - *Hook:* "¿Subís el mismo video a 4 redes y nunca sabés cuál te trae visitas?"  
   - *Demo:* Mostrá las pestañas de `/video-studio` y el nuevo panel "Preparar salida y tracking UTM por red".  
   - *CTA:* "Copiás tu UTM por canal y medís en serio."
4. **Guion 4 — Carbon API transparente (45s)**  
   - *Hook:* "Medir emisiones Scope 1, 2 y 3 sin vender humo de certificaciones que no son."  
   - *Demo:* Mostrá `/carbon` destacando que es self-attestation criptográfica con provenance.  
   - *CTA:* "Leé la doc en byebut.com/carbon."
5. **Guion 5 — ByeBut para devs (45s)**  
   - *Hook:* "Web, agente para Windows y CLI en un mismo ecosistema."  
   - *Demo:* `/developers` + repo en `github.com/byebut`.  
   - *CTA:* "Sumate al Discord / Telegram para seguir el desarrollo."

---

## 6. Plantilla de tracking UTM (compatible con `leadAttribution.ts`)

`landing-next/src/lib/leadAttribution.ts` lee `utm_source`, `utm_medium`, `utm_campaign` y `utm_content`.

| Red | `utm_source` | `utm_medium` | Ejemplo de campaña (`utm_campaign`) | Ejemplo de link |
| :--- | :--- | :--- | :--- | :--- |
| YouTube | `youtube` | `video` | `video_studio_shorts` | `https://byebut.com/factcheck?utm_source=youtube&utm_medium=video&utm_campaign=video_studio_shorts` |
| Telegram | `telegram` | `social` | `tg_broadcast_w1` | `https://byebut.com/demo?utm_source=telegram&utm_medium=social&utm_campaign=tg_broadcast_w1` |
| Facebook | `facebook` | `social` | `fb_reels_w1` | `https://byebut.com/demo?utm_source=facebook&utm_medium=social&utm_campaign=fb_reels_w1` |
| Instagram | `instagram` | `social` | `ig_bio` | `https://byebut.com/demo?utm_source=instagram&utm_medium=social&utm_campaign=ig_bio` |
| WhatsApp | `whatsapp` | `messaging` | `wa_channel_w1` | `https://byebut.com/factcheck?utm_source=whatsapp&utm_medium=messaging&utm_campaign=wa_channel_w1` |
| X | `x` | `social` | `x_thread_w1` | `https://byebut.com/developers?utm_source=x&utm_medium=social&utm_campaign=x_thread_w1` |
| Substack | `substack` | `newsletter` | `substack_digest` | `https://byebut.com/carbon?utm_source=substack&utm_medium=newsletter&utm_campaign=substack_digest` |
| Discord | `discord` | `community` | `discord_builders` | `https://byebut.com/demo?utm_source=discord&utm_medium=community&utm_campaign=discord_builders` |
| Reddit | `reddit` | `community` | `reddit_factcheck` | `https://byebut.com/factcheck?utm_source=reddit&utm_medium=community&utm_campaign=reddit_factcheck` |
| Twitch | `twitch` | `livestream` | `twitch_live_dev` | `https://byebut.com/video-studio?utm_source=twitch&utm_medium=livestream&utm_campaign=twitch_live_dev` |
| Binance Square | `binance` | `social` | `binance_update` | `https://byebut.com/?utm_source=binance&utm_medium=social&utm_campaign=binance_update` |
| CoinMarketCap | `coinmarketcap` | `social` | `cmc_update` | `https://byebut.com/?utm_source=coinmarketcap&utm_medium=social&utm_campaign=cmc_update` |

---

## 7. Checklist de automatización autónoma (cero gasto primero)

### A. Automatizable gratis hoy (sin APIs pagas)
- [ ] **Share Intents nativos (ya implementado en código):** Telegram, WhatsApp, X, Facebook y Reddit vía `SocialShareBar` y `VideoStudioDistributionPanel`.
- [ ] **RSS → Discord / Telegram:** publicar un feed RSS desde `Substack` o el blog y conectarlo a un webhook de Discord (`DISCORD_WEBHOOK_URL`) o bot de Telegram (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHANNEL_ID`).
- [ ] **GitHub Actions → Telegram/Discord:** al publicar un release o tag en `github.com/byebut`, disparar un mensaje de resumen con link UTM al canal de builders.

### B. Requiere credenciales y aprobación explícita antes de publicar
- [ ] Publicación automática en **YouTube Data API** (cuota diaria de Google Cloud + OAuth).
- [ ] Publicación automática en **Instagram Graph API / Facebook Pages API** (requiere App Meta aprobada y cuenta business).
- [ ] Publicación automática en **X API** (tiers con límites/costo).
- [ ] Publicación en **Binance Square / CoinMarketCap** (revisión manual obligatoria por sensibilidad regulatoria/crypto).
- [ ] Mensajería masiva por **WhatsApp Business Cloud API** (plantillas aprobadas y límites de sesión).
