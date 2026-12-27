# Teardown Looka (logo maker) → ByeBut

> **Creado**: 2026-12-27 · **Estado**: ✅ analizado y absorbido
> **Material**: source HTML completo del index de looka.com provisto por
> el usuario (SPA `logojoy-root`, build `5.97.1-am-100-web-test`).
> Lectura línea por línea de todo el `<head>`: consent, tag managers,
> session replay, soporte, afiliados, referidos, auth-stash,
> anti-clickjack. Estado ByeBut verificado contra `landing-next/src`.

---

## 1. Qué es y qué página es esta

Looka (antes LogoJoy) es un **logo maker con IA**: subís el nombre de tu
marca, la IA genera cientos de opciones, pagás por los archivos. El HTML
analizado es el shell de su SPA — todo el contenido lo renderiza
`main.e601175dfd5a327297de.looka.js` en `#logojoy-root`.

Señales de que esta variante es un **funnel/landing específica, no la
home**: `robots noindex,nofollow`, Intercom solo para usuarios que ya
iniciaron checkout, FullStory solo para `brandKitUser`. Es la página
de mayor intención del funnel, no el escaparate.

## 2. El head como sistema de marketing (auditado)

### Consentimiento — la pieza mejor resuelta de toda la página

Looka implementa **Google Consent Mode v2 region-scoped** correctamente:

- `gtag('consent','default', {todo denied, wait_for_update:2000,
  region:[38 países EEA+UK+CH+NO/IS/LI]})` — en Europa el default es
  denied hasta que CookieYes actualice; **en el resto del mundo el
  default es granted** (ausencia de `region` en la segunda llamada
  implícita / default global).
- `url_passthrough: true` — las URLs de ads no pierden parámetros gclid
  cuando hay denied.
- **Bing UET tiene su propio consent mode** espejado (`uetq.push
  consent`) con el mismo region list — no delegan Bing a Google.
- CookieYes (`cdn-cookieyes.com/.../bdb96bfea0c771c915c7167a/script.js`)
  como CMP; los listeners `cookieyes_consent_update` y
  `cookieyes_banner_load` actualizan AMBOS consent modes (Google y
  Bing) según la categoría `analytics`.
- Doble config GA: `UA-37702167-22` (legacy Universal Analytics, muerto
  pero aún configurado) + `AW-863143512` (Google Ads, con
  `allow_enhanced_conversions`) + `G-9JGGYFWTKQ` (GA4 con
  `debug_mode:true` — sloppy, debug mode en producción infla latencia
  y puede ensuciar datos).

### Session replay y soporte — gating por valor del usuario

- **FullStory solo si `window.state.brandKitUser`** — el session replay
  (el producto más caro por GB de todos los scripts del head) solo se
  carga para usuarios de alto valor (brand kit = clientes que ya
  pagaron por identidad). El resto del tráfico no graba nada.
- **Intercom con triple filtro**: se salta usuarios `looka-ref` (emails
  de referidos), solo bootea si `addToIntercom !== false` (post-checkout)
  y solo si hay `user.email`. Soporte conversacional = costo por
  conversación; lo restringen al fondo del funnel.
- Patrón `window.state` en localStorage como store de sesión compartido
  entre el shell y la SPA.

### Afiliados y referidos — dos sistemas distintos

- **ShareASale** (`dwin1.com/19038.js`): red de afiliados clásica —
  merchants pagan CPA/revshare por venta referida.
- **GrowSumo** (`growsumo.min.js`, key `pk_I0Py5Y40bce5otCeKaQTuLQIMPsqbaVn`):
  programa de referidos viral B2C ("traé amigos, ambos ganan").
- Detección de referido por convención de email `looka-ref` — los
  referidos se excluyen de Intercom (son tráfico de costo bajo, no
  merecen soporte caro).

### Auth y resiliencia del shell

- **Hash-stash pre-boot**: antes de montar la SPA, un script lee
  `state`, `code` y `emailConfirmation` desde query/hash y los guarda en
  `window.__lookaAuthStash`, limpiando la URL — los callbacks de auth
  (OAuth, confirmación de email, MFA) sobreviven redirects sin ensuciar
  la ruta ni romper el router.
- **Anti-clickjack same-origin-aware**: si está en iframe de otro
  origen, redirige top; si es same-origin (overlays legítimos), NO hace
  bust — comentario explícito de que la versión vieja loopeaba.
- Cloudflare beacon (`vce701823e78c4301a35b7e07294d87301792088814092`)
  para RUM/Web Analytics.
- Assets por CDN (`cdn.logojoy.com`), manifest/PWA meta completa.

## 3. Estado ByeBut (verificado contra disco)

| Capacidad Looka | ByeBut hoy | Brecha |
| --------------- | ---------- | ------ |
| Consent Mode v2 | ✅ `Analytics.tsx` — **region-scoped implementado 2026-12-27**: granted global (LatAm/UY/US sin fricción) + denied regional `['EEA','UK','CH']` hasta que un CMP actualice | Pendiente: CMP/banner para que el tráfico EEA pueda hacer opt-in (hoy queda cookieless, igual que Looka sin banner). |
| CMP (CookieYes o propio) | ❌ nada | Necesario para que tráfico EEA/UK/CH pueda hacer opt-in; hoy queda cookieless (mismo estado que Looka sin banner). Para UY/LatAm ya no hace falta. |
| Session replay gated | ⚠️ Clarity carga siempre que `NEXT_PUBLIC_CLARITY_ID` exista — sin gate por valor | Copiar el patrón: replay solo para usuarios pagos/con checkout iniciado. |
| Soporte gatillado post-checkout | ❓ sin equivalente directo (tenemos agent console interna) | Si se agrega chat público, gatillar por etapa de funnel. |
| Afiliados | ✅ sistema propio: `useReferralCapture`, `leadAttribution.ts`, `/api/referrals`, `referrals.ts`, `/dashboard/referrals` | Mejor que ShareASale para nuestro caso (mercado UY, MP). GrowSumo-style viral ya cubierto por referral dashboard. |
| Auth hash-stash | ✅ Supabase Auth maneja callbacks OAuth/email | No aplica — pero si algún día hay redirects propios con tokens en URL, copiar el patrón stash+clean. |
| Anti-clickjack | ❓ no verificado | Barato de agregar en middleware/headers si se sirve la app embebible. |
| GA4 config | ⚠️ solo `gtag('config', ga4Id)` | Sin enhanced conversions, sin Ads. Si corremos Google Ads algún día, copiar `AW-` + enhanced conversions. |

## 4. Hallazgos accionables

| # | Hallazgo | Acción | Prioridad |
| - | -------- | ------ | --------- |
| 1 | ~~Consent Mode permanently-denied~~ → **resuelto 2026-12-27**: region-scope implementado en `Analytics.tsx` (granted global, denied `EEA/UK/CH`). LatAm/UY/US recuperan analytics completo. | **Pendiente**: CMP/banner + `gtag('consent','update')` para opt-in EEA — solo si vendemos a UE/UK. Documentado como TODO en el componente. | ~~P0~~ ✅ |
| 2 | Replay/suporte caro solo para usuarios de valor | Si Clarity se activa, gatear por `checkout iniciado / plan pago` — el costo de session replay escala con tráfico, no con valor. | P1 |
| 3 | Looka excluye referidos del soporte caro (`looka-ref`) | Análogo: en nuestro funnel, usuarios referidos deberían tener CX automatizado primero, humano solo si convierten. | P2 |
| 4 | `debug_mode:true` en GA4 de Looka = sloppy | No copiar: verificar que nuestras configs GA4 no tengan debug flags en prod. | Info |
| 5 | Doble stack UA+AW+GA4 conviviendo | Si implementamos Ads: ir directo a GA4+AW, nada de UA. | Info |
| 6 | Consent espejado en Bing UET | Si usamos Bing Ads, su UET necesita su propio consent mirror — no hereda el de Google. | P2 |
| 7 | Anti-clickjack same-origin-aware | Si `/games` o iframes embebibles se sirven en dominios de partners (modelo Channeling), copiar la lógica: bust solo cross-origin. | P2 |

## 5. El insight estratégico (más allá del head)

Looka valida tres tesis que ya corremos en ByeBut:

1. **Funnel de alta intención ≠ home**: su index noindex es una landing
   de conversión pura. Nosotros ya separamos `/` (marketing) de
   `/dashboard/*` y `/ide` — mismo patrón.
2. **"Free X, pay for files"**: el logo se regala, el entregable se
   cobra. Análogo Studio: generar la app es barato, el deploy/dominio/
   brand kit es lo que se monetiza — ya está en nuestro pricing
   (`BYEPRICING`, tiers corporativos).
3. **Brand kit como producto**: `brandKitUser` es su segmento de mayor
   valor (identidad visual completa). Para nosotros: el "brand kit" del
   vertical generado (logo, paleta, dominio, claim legal-gate) es el
   upsell natural post-generación de app.

## 6. Verificación

- [x] Source HTML auditado completo (head + body shell).
- [x] `Analytics.tsx` leído — Consent Mode v2 denied global, sin update.
- [x] Grep exhaustivo `consent update|cookieyes|CookieConsent` en
      `landing-next/src` → 0 resultados fuera del default.
- [x] Referral propio verificado: `useReferralCapture.ts`,
      `leadAttribution.ts` (+test), `server/routes/referrals.ts`,
      `/dashboard/referrals`, `/api/referrals`.
- [x] Clarity sin gate confirmado en `Analytics.tsx` (carga si hay ID).
- [ ] No se verificó si existe CMP en `landing-next/public` o layouts
      raíz fuera de `src/components` — si aparece después, revisar §3.
