# PROMPT MAESTRO — Reparación UX total + ESPAÑOL ÚNICO EN TODO EL REPO

> Uso: pegarle a un agente con acceso al repo (Devin, Cursor, Claude Code) o partirlo
> en misiones para el swarm (:8084). Está escrito para ejecutarse por fases.
> Fecha: 2026-12-08. Ordenado por el usuario.
>
> **ACLARACIÓN CRÍTICA DEL USUARIO (misma sesión, refinada)**: la regla de
> español NO es para docs viejos (esos quedan como están, no se traducen) —
> es para **TODO LO QUE SE VE Y TODO LO QUE SE OFRECE**: la app entera, sus
> textos, sus emails, sus errores, y todo contenido nuevo que se genere de
> aquí en adelante. El usuario está cansado de leer inglés y lo considera
> bloqueante. Regla permanente en `.agents/rules/espanol-unico.md`.
>
> **Las dos misiones:**
>
> - **FRENTE A — Experiencia de usuario**: los dashboards y el onboarding
>   están rotos a nivel producto. Auditarlos como USUARIO NUEVO real y
>   repararlos.
> - **FRENTE B — Español único en TODO el repo**: no solo la UI — también
>   docs, comentarios, reportes y cualquier texto que el usuario lea.

---

## CONTEXTO QUE EL AGENTE TIENE QUE SABER

Sos un agente senior de producto+ingeniería en el monorepo ByeBut Remix
(Next.js en `landing-next/`, Express en `server/`, sidecars Rust). La app se
sirve en `http://localhost:3100` (frontend) y `http://localhost:3102` (API) —
si no están corriendo: `npm run dev:all`. Hay 9 sidecars sanos en pm2.

**La misión tiene DOS frentes igual de importantes:**

- **FRENTE A — Experiencia de usuario**: los dashboards y el onboarding están
  rotos a nivel producto. Hay que auditarlos como un USUARIO NUEVO real y
  repararlos.
- **FRENTE B — Idioma**: el producto es para Latinoamérica y se vende en
  español. Hoy hay inglés mezclado por todos lados ("School", "engagement",
  "reporting", "energy saving", "compliance", "setup", "breaks", "seats",
  "tiers", "B2B", "API", etc.). El usuario fue explícito: **un solo idioma,
  español. Cero híbridos.**

**Regla de oro del idioma (innegociable):**

- TODO texto visible para el usuario final va en **español rioplatense**:
  labels, botones, títulos, tooltips, placeholders, mensajes de error,
  estados vacíos ("no hay datos"), emails, notificaciones, metadatos de
  páginas (title/description), textos alternativos de imágenes, JSON-LD/SEO,
  PDFs/reportes generados, respuestas de formularios.
- **Prohibido el spanglish**: ni una palabra en inglés suelta dentro de una
  frase en español. Si un término técnico no tiene traducción natural, se
  explica en español (ej. "API" → "interfaz de programación" o directamente
  "conexión automática"; "dashboard" → "panel"; "setup" → "configuración";
  "break" → "descanso"; "compliance" → "cumplimiento normativo";
  "energy saving" → "ahorro de energía"; "reporting" → "informes";
  "engagement" → "participación"; "school" → "escuela"; "seats" → "puestos";
  "tier" → "plan").
- Los **nombres propios de producto** (ByeBut, Mercado Pago) quedan igual.
- Si una librería o componente tiene strings en inglés hardcodeados, se
  traducen en el punto de uso o se envuelve — no se deja ni uno.
- Si el usuario final fuera yanqui/árabe/ruso/chino/indio, ESE cliente paga
  traducción — no es problema nuestro. Nosotros: español único.

---

## FASE 0 — Mapeo (no tocar nada todavía)

Antes de cambiar una línea, producir el inventario real:

1. **Mapa de superficies**: listar TODAS las rutas públicas
   (`landing-next/src/app/**/page.tsx`), los 8 flujos de onboarding
   (`/onboarding/{family,school,enterprise,government,healthcare,office,retail,casino}`),
   los ~40 dashboards de verticales (`/dashboard/*`), admin interno, checkout,
   páginas de estado (success/failure/pending), emails transaccionales
   (`server/services/*mail*`, templates), y mensajes de error del API que
   llegan al usuario.
2. **Detector de inglés**: script o búsqueda sistemática que liste strings
   visibles con palabras inglesas (allowlist solo nombres propios y código).
   Guardar el inventario en `docs/audits/english-strings-YYYY-MM-DD.md`.
3. **Mapa del flujo de usuario nuevo**: documentar el camino real
   `landing → signup → onboarding → dashboard → primer uso → paywall →
   billing`, con capturas o descripción de cada pantalla.

**Entregable Fase 0**: los dos documentos de inventario + plan de ataque
ordenado por impacto.

---

## FASE A — Onboarding (usuario nuevo de verdad)

Auditar los 8 flujos de onboarding como si FUERAS el usuario que llega por
primera vez, sin conocer el producto. Para CADA vertical responder:

- ¿La primera pantalla explica qué es esto en lenguaje humano y por qué me
  sirve? ¿O es jerga interna?
- ¿Cuántos pasos tiene? ¿Cuáles son realmente necesarios y cuáles son
  relleno?
- ¿Pide datos que no necesita en el paso 1? ¿Puede completarse después?
- ¿Qué pasa si abandono a mitad de camino? ¿Retoma donde quedó?
- ¿Hay estados de error claros o pantallas rotas/503/mock?
- ¿El vocabulario del flujo coincide con el de la landing y el dashboard?

Luego REPARAR lo encontrado, priorizando:

1. **Primera impresión**: la pantalla inicial de cada onboarding debe
   responder en 5 segundos "qué es esto y qué gano yo".
2. **Reducir fricción**: eliminar pasos que no aportan, posponer datos
   complejos, defaults sensatos, autocompletado.
3. **Honestidad**: nada de promesas que el producto no cumple; si una
   función es beta, se dice.
4. **Progreso visible**: el usuario siempre sabe en qué paso está y cuánto
   falta.
5. **Retomar**: progreso guardado; si vuelve otro día, sigue donde estaba.

---

## FASE B — Dashboards de verticales

Los dashboards son el producto que el cliente paga. Auditar cada uno de los
~40 (`/dashboard/{family,school,enterprise,healthcare,government,retail,
casino,video-studio,esg,carbon,wallet,nft,marketplace,billing,office,
referrals,tv-fleet,zkp,ads,agro,api,content,data,energy,fintech,hospitality,
identity,legal,logistics,manufacturing,marketing,nonprofit,
pricing-intelligence,real-estate,revenue,sales,service,sports}`).

Para cada uno, verificar y reparar:

- ¿Carga datos reales o muestra ceros/mock/"—" por todos lados? Si muestra
  vacío sin explicación, es una falla — debe decir QUÉ hacer para que haya
  datos.
- ¿El vocabulario es consistente con el onboarding y la landing del mismo
  vertical? (si el onboarding dice "escuela" y el dashboard dice "School",
  está roto).
- ¿Las acciones principales del vertical están a un click? ¿O hay que
  cazar botones?
- ¿Hay inglés visible? (labels, botones, headers de tabla, tooltips,
  empty states, gráficas con ejes en inglés).
- ¿Funciona en mobile? (muchos clientes entran desde el celu).
- ¿El estado vacío guía al usuario a dar el primer paso?

**No rediseñar todo de cero**: priorizar lo que está roto, engañoso o
inutilizable. Si un dashboard es un scaffold vacío disfrazado de producto,
decirlo honestamente en el reporte y marcarlo como "vertical en
construcción" en vez de fingir funcionalidad.

---

## FASE C — Español único en TODO lo visible y ofrecido

El alcance es **todo lo que el usuario ve u se le ofrece** (app, textos,
emails, errores, SEO, contenido nuevo). Los docs históricos existentes NO
se traducen — quedan como están. En orden de impacto:

1. **UI visible**: páginas públicas, verticales, checkout/billing, estados
   de pago, onboarding — detector en cero strings ingleses.
2. **Emails y notificaciones transaccionales**: licencia, bienvenida,
   recibos, alertas.
3. **Errores del API que llegan al usuario**: mensajes amigables en español.
4. **SEO/metadatos**: titles, descriptions, Open Graph, JSON-LD, sitemap.
5. **Contenido nuevo de aquí en adelante**: docs nuevos, reportes, análisis,
   comentarios de código nuevo, commits, outputs de agentes — siempre en
   español (regla `.agents/rules/espanol-unico.md`).
6. **Verificación**: re-correr el detector sobre TODA la superficie visible
   — objetivo CERO términos en inglés que el usuario lea.

---

## REGLAS DURAS

- **No romper nada**: correr `tsc --noEmit` / typecheck del paquete tocado +
  los tests específicos antes de cerrar cada fase. Reportar qué no se pudo
  verificar.
- **No mocks nuevos**: si una pantalla no tiene datos reales, se dice y se
  guía al usuario — nunca inventar números.
- **No renombrar contratos de API** por esta misión (los endpoints internos
  pueden quedar; lo que cambia es lo que VE el usuario).
- **No tocar lógica de cobro/precios** — solo textos. Los precios los define
  `packages/pricing` (fuente única); si un texto contradice el precio real,
  gana el precio real y se corrige el texto.
- **Commits chicos por fase**, mensaje en español explicando el porqué.
- Actualizar `docs/STATE.md` al final con lo que cambió (features, rutas
  nuevas, decisiones) y `docs/PENDIENTES.md` con lo que quedó.

---

## ENTREGABLES FINALES

1. `docs/audits/ux-onboarding-audit-YYYY-MM-DD.md` — hallazgos del usuario
   nuevo con evidencia.
2. `docs/audits/english-strings-YYYY-MM-DD.md` — inventario antes/después
   (debe terminar en ~0).
3. Código corregido por fases, cada una verificada.
4. Lista honesta de lo que quedó pendiente y por qué.

---

## ORDEN DE EJECUCIÓN SUGERIDO (si se parte en misiones de swarm)

- **Misión 1**: Fase 0 completa (inventarios) — solo lectura + docs.
- **Misión 2**: Fase C sobre páginas públicas y marketing (landing, pricing,
  checkout, estados) — impacto inmediato en conversión.
- **Misión 3**: Fase A — onboarding de los 8 verticales.
- **Misión 4**: Fase B oleada 1 — dashboards core de ingreso (family,
  school, enterprise, billing, carbon).
- **Misión 5**: Fase B oleada 2 — resto de verticales + admin interno.
- **Misión 6**: emails, errores API→UI, SEO/metadatos, verificación final
  del detector en cero.
- ~~**Misión 7**~~: Fase C puntos 5-7 — docs vivos, comentarios de archivos
  tocados, salidas de agentes en español → **CANCELADA por el usuario**:
  los docs existentes NO se traducen. La regla aplica de aquí en adelante.
