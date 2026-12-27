# Benchmark GGPoker (GGNetwork) → ByeBut

> **Creado**: 2026-12-27 · **Estado**: ✅ analizado y absorbido
> **Material**: ggpoker.com/es (landing, torneos, casino, promociones),
> ggpoker.net (Terms v3.0 2026-10-02, House Rules), ggpartners.com,
> prensa de industria (PokerSitesRanking, PokerListings, Pokerfuse,
> Pokertube, vip-grinders, sigma.world, onlinegamblers), reguladoras
> (Isle of Man GSC/OGRA, UKGC, MGA, BMM Testlabs, GamCare, GambleAware,
> GamStop) y marco legal uruguayo (Ley 19.535 arts. 244-245, Decreto
> 366/017, DNLQ).
> **Nota de acceso**: ggpoker.com bloquea fetch automatizado (Cloudflare);
> los datos de producto salen de ggpoker.net (espejo de contenido) y
> fuentes terciarias fechadas. Donde una cifra es de tercero y no del
> operador, está marcado.

---

## 1. Mapa del producto

GGPoker **no es un sitio web donde se juega: es un gateway hacia un
cliente**. No hay versión browser — el sitio existe para descargar la app
de escritorio o mobile, crear la cuenta y entrar. La landing es un
embudo de descarga, no un lobby.

Pilares del menú: **Poker · Tournaments · Casino · Promotions** +
secciones de partners (Affiliate Program, Channeling Solution), GGTeam
(embajadores), Blog y 7 redes sociales.

### Channeling Solution (el negocio B2B de verdad)

Es el producto que el usuario pidió auditar — "quick-fire turnkey online
poker" para terceros:

- Integración "en horas" vs. meses de integración tradicional.
- **Tres vías de alta de jugador**: página web dedicada embebida,
  registro en GGPoker.com con bonus code trackeado a tu marca, o alta
  manual desde tu back-office.
- **Brand exposure**: el sistema detecta jugadores tagged y muestra tu
  logo en la app y en el feltro de la mesa.
- **Back-office propio**: gestión de clientes, carga/débito de fondos,
  player control, reporting, **sistema de agentes/sub-agentes**
  (modelo MLM de captación), mensajes directos a jugadores.
- **Soporte 100% gestionado**: email, live chat, Discord, Telegram +
  buzón dedicado help@ggpoker.com.
- Compliance: KYC gestionado, producto "responsible-gaming compliant".
- **250+ métodos de pago**, cashouts "típicamente <24h".
- Acceso al **player pool global** (la verdadera mercancía: liquidez).

### GGNetwork: el modelo skin

GGPoker **no licencia su software** — opera una red. Los skins comparten
software, pool de jugadores y juegos; difieren en marca, licencia,
cashier, promociones y región. Ontario corre pool separado.

| Skin / marca | Mercado |
| ------------ | ------- |
| GGPoker.com (flagship) | Internacional |
| GGPoker local sites | UK, Alemania, Países Bajos, Bélgica, Suecia, Ontario, Filipinas… |
| Natural8 | Asia-Pacífico |
| PokerOK | CIS / Rusia |
| GGPuke | China continental, HK, Macao |
| 7XL Poker | Israel |
| OlyBet Poker | Estonia, Letonia |
| PokerArabia | Líbano |
| PlayGG | Rumania |
| BetKings, Danske Spil, WSOP-branded rooms | Partners varios |

**Tres entidades legales** según mercado (de los propios términos de
afiliados, actualizados 2024-03):

| Operás en | Empresa | Regulador |
| --------- | ------- | --------- |
| Ontario | NSUS Limited | AGCO + iGaming Ontario |
| UK | NSUS Limited | UK Gambling Commission (cuenta 47768) |
| Países Bajos / Alemania / mercados MGA | NSUS Malta Limited | KSA / GGL / MGA |
| Resto del mundo | GG International Limited | Isle of Man GSC |

En ggpoker.net (el espejo analizado) el operador declarado es **Puretech
International Limited** (Belice, Kahnawake) — el network rota razones
sociales por jurisdicción; el footer es la fuente de verdad por mercado.

---

## 2. Lógica de torneos (cómo la presentan y cómo funciona)

### Las dos marcas-ancla

**GGMasters** — el torneo insignia, **freezeout** (una sola entrada, sin
re-entry):

- Domingo: main event $150 buy-in, **GTD $1.000.000** (subió de $300k al
  lanzar la marca; llegó a $10M en ediciones especiales).
- Lun–Sáb: escalera de eventos $25 (clásico, double stack, bounty,
  turbo) con GTD $40k–$100k.
- High Rollers domingo $1.050; Bounty $320 con GTD $400k.
- Estructura típica: 200bb inicial (400bb en Double Stack), niveles de
  10–15 min, late registration ~3h, paga top ~15%.

**GGMillion$** — high roller semanal de $10.300, GTD ≥$2M, final table
streameada. "GGMillion$ Week" (enero 2026): **65 eventos, >$25M GTD**,
buy-ins $525–$25.500, 60 NLH + 5 Omaha bounty.

### Mecánica de overlays (transparencia que pocos muestran)

Cuando las inscripciones no llegan al guarantee, **GGPoker pone la
diferencia** (overlay = dinero muerto al pool). Datos de
PokerSitesRanking (fuente: House Rules + historial): las 65 ediciones
regulares promedian 7.631 entries; 11 fallaron el guarantee y sumaron
~$614k en overlays; la peor edición regular dejó $104.656 de overlay.
**Lección**: publicar overlays como feature de confianza — "el pozo no
mintió" es marketing verificable.

### GGPoker Originals (formatos propietarios — el foso de producto)

| Formato | Qué es |
| ------- | ------ |
| **Spin & Gold** | Jackpot Sit & Go 3-max/6-max: ruleta de multiplicador ANTES de repartir. Buy-ins $0,25–$200, fee flat 7%. Multiplicadores y frecuencias **publicados** (x2 cae ~48% de los juegos de $5; el x200.000 que paga $1M tiene odds 1 en 10 millones). Botón "insurance" opcional que paga solo en el multiplicador más bajo. |
| **Rush & Cash** | Cash 6-max fast-fold (Fold Fast): pagás por ver 2 cartas + equity vs rango, foldeás o seguís. |
| **All-In or Fold** | Cada mano es decisión all-in/fold preflop con stacks de torneo. |
| **Mystery Battle Royale** | El pool/estructura se revela progresivamente. |
| **Flip & Go, AoF Sit & Go** | Variantes SNG de los anteriores. |

### Features sociales/comerciales dentro del cliente

- **Staking Platform**: marketplace para vender/% de tu acción en torneos.
- **Prop Bet**: apuestas entre jugadores sobre resultados.
- **EV Cashout**: vender tu equity futura en torneo antes de que termine.
- **PokerCraft**: hand tracker propio (reemplazo de PokerTracker/HM3 —
  GGPoker los bloqueó en 2024 y construyó el suyo).
- **Smart HUD / Smart Betting / Final Table Betting**: HUD integrado,
  asistencia de odds, mercado de FT.
- **Featured Final Table**: mesa final con comentarista, todos la miran.
- **Time Bank Card**, **Side Games**, **Table Social Features**.

---

## 3. Casino, promociones y economía de retención

### Casino

- ~1.000+ slots de 20+ providers (Pragmatic, NetEnt, BTG, Play'n GO,
  Yggdrasil, Playtech progressives) + **~28 títulos in-house
  "GGVegas Originals"** (Dancing Gorilla, Wild Gold Egypt, Tiger Crush…).
- Los originals tienen **RTP 94–95%** — por debajo del estándar ~96% de
  terceros; la teoría matemática completa no se publica.
- En algunos mercados faltan providers top (NoLimit City, Relax Gaming).
- Lobby débil: pocas categorías, sin filtros finos — se busca por nombre.

### Welcome bonus estructuralmente distinto

No hay wagering requirement tradicional en la pieza clave: el bono se
**desbloquea en incrementos por jugar** (ej. £1 liberado por cada £5 de
rake/fees, ventana ~90 días) → en la práctica es **~20% de rakeback
condicionado a seguir jugando**. El bono ES el programa de rakeback.

### Lealtad

- **Fish Buffet / Ocean Rewards**: Tide Points + Gems por rake; ~100 FP
  por $1 de rake en poker; en casino la conversión varía $0,67–$16,70
  **inversamente al RTP del juego** (los juegos peores para el jugador
  dan más puntos — incentivo perverso documentado por terceros).
- Gems no expiran; Tide Points resetean cada 1 de enero.
- VIP por tiers de actividad.

### Streamer Rewards (el loop de adquisición más agresivo del mercado)

**Streamer Mode** (agosto 2025):

- Requisitos: 3 meses streameando poker en Twitch/YouTube, promedio ≥40
  viewers concurrentes; aprobación vía talent@ggpoker.com.
- Beneficios: ocultar hole cards y balance del stream, panel
  multi-mesa, showcase en el lobby principal, avatar border exclusivo,
  **hasta 100% de rakeback mientras streameás**.
- Plataformas: Twitch, YouTube, Kick (junio 2026).
- Contexto declarado: el watch time de poker en Twitch cayó ~44% en
  2025 — GGPoker lo trata como canal de adquisición y subsidia al
  creador directamente.

**GGTeam** (embajadores pagados): Daniel Negreanu, Michael Mizrachi
(WSOP ME 2025) y desde nov-2026 Lex Veldhuis como Global Streaming
Ambassador (ex-PokerStars, ~330k followers Twitch).

---

## 4. Afiliados (GGPartners) y soporte

### GGPartners

- Marca de afiliados detrás de GGPoker + casino + arcade integrado
  ("ingresos incrementales desde casino").
- Modelos: **RevShare, CPA o Hybrid** — las tasas NO se publican; se
  negocian en onboarding y pueden revisarse por contrato.
- Registro gratis en affiliates.ggpartners.com, review ~3 días hábiles.
- 6 contratos territoriales distintos (Ontario, UK, NL, DE, MGA, resto);
  pagas ~30 días post-cierre mensual; payouts por múltiples métodos.
- Desks regionales separados (partners@ggpoker.com para EU/UK/LATAM,
  desks propios para Natural8/PokerOK/UUkrania).
- Banners, landing pages y links de tracking incluidos.

### Ask GG (soporte)

Chatbot IA first-line (~marzo 2026): reportó 12.000+ consultas resueltas
y 1.516 jugadores únicos, un usuario llegó a 168 interacciones. Responde
instantáneo con links directos a settings (límites, hand histories,
expiración de puntos) pero **no escala a humano por chat de forma
confiable** — el bot deriva a email. Reviews mixtas: útil para FAQ,
frágil para casos reales (casos documentados de 4+ días sin respuesta
humana).

---

## 5. Las "validan a ellos" — anatomía de la capa de confianza

Lo que el usuario pidió auditar: quiénes son los sellos del footer y qué
hace cada uno. **Son 4 capas distintas que no compiten entre sí**:

| Entidad | Qué es | Qué valida realmente |
| ------- | ------ | -------------------- |
| **Isle of Man GSC** (OGRA 2001) | Regulator | Licencia real: exige empresa manesa, 2 directores residentes, Designated Official u Operations Manager residente, **servidores en la isla**, fondos de jugadores en banco isleño. Principios: juego libre de crimen, proteger jóvenes/vulnerables, juegos justos y pagos veraces. |
| **UK Gambling Commission** | Regulator | Licencia UK de NSUS Ltd (cuenta 47768). Condiciones: **GAMSTOP obligatorio** (autoexclusión nacional multi-operador, 6m/1a/5a, operadores actualizan listas cada 24h), affordability checks (pueden pedir extractos bancarios), límites de stake, ventana de reclamos 8 semanas → ADR. |
| **MGA / KSA / GGL** | Regulators | Licencias EU (NSUS Malta) para NL/DE/MGA markets. |
| **BMM Testlabs** | Lab privado ISO 17065 | Certificación de producto: análisis matemático de RTP/odds, RNG, análisis de código fuente, volatilidad, system testing. 44 años, ONELAB para transferir certificaciones entre jurisdicciones. Es el "sello técnico" que las licencias exigen. |
| **GamCare** | ONG (National Gambling Treatment Service) | Soporte: helpline 0808 8020 133, chat, tratamiento. NO regula ni interviene en disputas. |
| **BeGambleAware / GambleAware** | ONG | Educación y prevención: auto-evaluación, calculadora de gasto, campañas. |
| **GamStop** | Registro no-profit | Autoexclusión online nacional GB; esquema separado de las ONGs de soporte. |

**Patrón clave**: regulador (licencia) + lab (certificación técnica) +
ONGs (daño y soporte) + registro (autoexclusión) son **cuatro negocios
distintos** que el operador paga para mostrar en el footer. Ninguno es
decorativo; cada uno desbloquea un mercado o una condición de licencia.

---

## 6. Uruguay — el dato que ordena todo

**Marco legal uruguayo (verificado en disco de fuentes oficiales):**

- **Ley 19.535 (2017), arts. 244-245**: los juegos de azar/apuestas
  online sin autorización son ilegales por principio de ilegalidad
  (Ley 1.595/1882). **Los juegos de casino — póker, ruleta, slots —
  están ABSOLUTAMENTE prohibidos en modalidad distancia.**
- Única excepción histórica: certámenes de pronósticos deportivos
  internacionales del Poder Ejecutivo (art. 19 Ley 17.453) → hoy eso es
  **Supermatch**, la única plataforma de apuestas deportivas online
  autorizada (concesión DNLQ).
- **Decreto 366/017**: DNLQ vigila y puede bloquear sitios web no
  autorizados **y los flujos financieros** — desde abril 2018 los
  emisores de medios de pago regulados por BCU no pueden procesar
  pagos de juego no autorizado.
- Comunicado DNLQ agosto 2025: refuerza prohibición y sanciona
  publicidad de juego no autorizado en medios uruguayos.

**Implicancia directa para ByeBut**: el vertical casino ya está
posicionado correctamente como **B2B software provider** —
`legal-gate.json` dice "ByeBut NO opera un casino ni recibe apuestas;
ofrece software/servicios de juego" y `/dashboard/casino` redirige a
`/games/casino`. Eso es exactamente el modelo Channeling de GGPoker
pero un escalón más limpio: nosotros vendemos el pico y la pala, no
la mina. Cualquier feature que huela a "recibir apuestas reales en UY"
rompe el gate. Y el mensaje "comernos el culo a los casinos del
mundo" en UY solo es legal como **software/servicios para operadores
licenciados en otras jurisdicciones** — no como operador.

---

## 7. Cómo ByeBut "pasa a ser regulador" — ruta realista

Ser licenciatario (IoM/MGA/UKGC) exige sustancia legal real: empresa
local, directores residentes, servidores en jurisdicción, fondos en
banco local. No es un sprint, es una empresa. Pero hay una ruta
intermedia que **ya tenemos medio construida** y que ningún indie
ofrece:

### Capa 1 — El "sellado" verificable (ya tenemos el #1 del benchmark)

- `CASINO_BENCHMARK` criterio #15: **provably-fair commit-reveal = 10/10,
  somos los únicos por encima de Stake**. Convertir el Fairness Theater
  en **certificación pública**: cada juego publica seed hash antes,
  resultado verificable después, historial auditable on-chain-style
  (tenemos byebut-chain y vault merkle para anclar). Eso es lo que BMM
  hace con RTP en PDF; nosotros lo hacemos en vivo y gratis.

### Capa 2 — RG stack desde el día 1 como feature B2B

Replicar el paquete UKGC-style como checklist del producto (ya está en
`legal-gate.risk_requirements.casino`): límites de depósito/loss,
reality checks, time-outs escalonados, autoexclusión con cooling-off
no reversible, prohibición de re-apertura post-exclusión permanente.
Si nuestro software lo trae **embebido y verificable**, el operador
que nos compra hereda compliance — eso es el argumento de venta
contra un white-label pelado.

### Capa 3 — Transparencia como marketing (anti-GG)

- Publicar **RTP teórico real de cada juego** (GG no publica el de sus
  originals; nosotros podemos — el motor ya es determinista).
- Publicar **overlays/odds** estilo Spin & Gold (ellos publican
  frecuencias; copiarlo es barato y genera confianza).
- Legal-gate + claims-ledger como "sello ByeBut Verified" por vertical.

### Capa 4 — El lab propio (largo plazo)

Si el vertical crece: metodología pública de auditoría de juegos
(estilo BMM pero abierto), reports firmados con nuestro Rust math
engine (IP_REGISTRATION_RUST_MATH_ENGINE ya existe), y eventualmente
acreditación ISO 17065 — eso nos pondría en la misma mesa que BMM,
no como regulador pero como **la referencia técnica del software
indie**.

### Lo que NO podemos (honestidad KeepHonest)

- Ser regulador real: requiere licencia jurisdiccional + sustancia.
- Operar apuestas con dinero real en Uruguay: ilegal (art. 244).
- Prometer "juego certificado" sin auditoría externa: sería un claim
  sin evidencia → viola claims-ledger.

---

## 8. Lecciones accionables absorbidas

| # | Lección GGPoker | Aplicación ByeBut | Prioridad |
| - | --------------- | ----------------- | --------- |
| 1 | El sitio es gateway de descarga, no el producto | Si `/games/casino` madura, la web es embudo; el cliente/engine es el producto | Info |
| 2 | Channeling = 3 vías de alta + back-office + agente MLM | Nuestro B2B casino puede copiar: alta por link/bonus-code, back-office del partner, sub-agentes | P2 |
| 3 | Skin model: misma pool, distinta marca/licencia | Multi-tenant del casino ya es multi-vertical; el "pool compartido" = nuestro motor de juegos reusable | P2 |
| 4 | Formatos propietarios (Spin & Gold, Rush & Cash) son el foso | Ya tenemos Crash/Mines/Plinko/Dice/Roulette/Baccarat; un "formato insignia" propio es diferencial | P1 |
| 5 | Welcome bonus = rakeback disfrazado | Si hacemos promos, estructurarlas como retorno por juego, no wagering | P2 |
| 6 | Fish Buffet paga MÁS puntos en juegos de menor RTP | **Anti-patrón**: si premiamos play, NO correlacionar puntos con RTP del juego — sería exploit ético documentado | Regla |
| 7 | Streamer Mode subsidia creadores con rakeback + privacidad | Broadcast 9:16 ya está en brecha #20 del benchmark; sumar "hide balance/cards" es replicable | P1 |
| 8 | Ask GG: chatbot FAQ + escalación débil | Nuestro Ask/conciierge debe escalar a humano con SLA visible — no repetir el punto débil | P2 |
| 9 | GG no publica RTP de originals → brecha de confianza | Publicar RTP teórico + provably-fair por juego = diferenciador real | P1 |
| 10 | Footer = 4 capas (regulator+lab+ONGs+registro) | Nuestro "footer de confianza": legal-gate status + fairness verify + RG tools + claims-ledger público | P1 |
| 11 | Uruguay prohíbe casino online; solo sports betting | Casino queda B2B software; NUNCA operar apuestas en UY. Documentado en legal-gate | Hecho |
| 12 | Overlays publicados = confianza verificable | Si hay torneos/jackpots, publicar cuándo el pool supera el guarantee | P2 |

## 9. Verificación

- [x] T&C GGPoker leídos en ggpoker.net (v3.0, 2026-10-02) — operador
      declarado Puretech Int'l (Belice/Kahnawake); entidades por mercado
      desde términos GGPartners (NSUS Ltd UK/ON, NSUS Malta EU/MGA,
      GG Int'l IoM resto).
- [x] House Rules leídos: minors, RG, AML, restricted countries,
      nicknames, Ocean Rewards, multi-hand, posting fee.
- [x] Estructura de torneos verificada contra PokerListings
      (GGMillion$ Week ene-2026) y PokerSitesRanking (overlays).
- [x] Spin & Gold: odds oficiales citadas vía yourpokerdream (partner
      declarado — tratar como ~oficial pero no primario).
- [x] Uruguay: Ley 19.535 arts. 244-245 + Decreto 366/017 + comunicado
      DNLQ 2025-08-18 (fuentes oficiales impo.com.uy / loteria.gub.uy).
- [x] Reguladoras: GSC licensing requirements PDF, UKGC GAMSTOP guide,
      BMM Testlabs servicios, GamCare/GambleAware roles.
- [x] Legal-gate casino leído: status `partial`, modelo B2B confirmado.
- [ ] Pendiente: fetch directo de ggpoker.com/es/* (bloqueado por
      Cloudflare) — si se necesita el copy exacto de promociones,
      hacerlo manual desde browser.
- [ ] Pendiente: ggpartners.com/terms 403 — los 6 contratos territoriales
      se verificaron vía resumen de vip-grinders, no el texto legal.
