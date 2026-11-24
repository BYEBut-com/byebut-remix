# BEDS-2026 — Playbook de salida al mercado (GTM Outbound)

> Fecha: 2026-11-24. Complementa `docs/BEDS_GTM_CASINO.md` (números de
> pipeline) y `docs/PORTFOLIO_METRICS.md` (modelo). Este doc es la
> **estrategia de contacto**: cómo entrar al mercado sin pedir permiso,
> con qué activos, en qué orden, y qué métricas definen que funciona.
> Todo lo que acá es canal/compliance va marcado honestamente — nada de
> trucos que quemen la marca.

## 1. La filosofía: "que se enteren sin que nos busquen"

El objetivo no es cold email masivo — es **presencia repetida y útil** en
el radar del decisor antes de que exista una reunión. Cuatro principios:

1. **El simulador ES el vendedor**: cada prospecto recibe una URL con SUS
   números (`/roi?screens=2000&industry=casino&nombre=MGM`). No vendemos
   "eficiencia energética" — les mostramos cuánto pierden hoy. La
   conversación arranca con ellos ya convencidos de la matemática.
2. **Multi-canal coordinado, no spam**: al mismo decisor le llega el link
   por email + ve el anuncio en LinkedIn + recibe el one-pager por
   WhatsApp del contacto intermedio. Nadie "hace spam" — la percepción es
   "estos tipos están en todas partes".
3. **Contenido que se autopublica**: cada piloto genera un caso de éxito
   medido que se convierte en anuncio, post y one-pager — el marketing se
   alimenta solo del producto.
4. **El estándar trabaja por nosotros**: publicar BEDS-2026 como protocolo
   abierto (después del filing) hace que otros escriban sobre nosotros.
5. **El marketing es bidireccional (co-marketing)**: el cliente también se
   alimenta de nuestro marketing — y nosotros del suyo. Un casino que
   reduce su Scope 2 reportado es un caso de éxito que ÉL quiere
   promocionar (ESG visible = reputación + CSRD compliance). Nosotros
   ofrecemos: badge "Powered by BEDS" para su sitio, co-branding del
   reporte ESG ("reporte auditado por ByeBut"), y contenido conjunto
   (webinar "Cómo [Casino X] verificó 143t CO₂e evitados"). El cliente
   gana evidencia publicable; nosotros ganamos el caso de éxito más
   creíble que existe — firmado por ellos, no por nosotros. Esto es lo
   que convierte un piloto en canal de adquisición: sus propios canales
   (web, LinkedIn, prensa ESG) hablan de nosotros.

## 2. Universo de cuentas — listo para trabajar

### Tier 1 — Resort casinos globales (~50 cuentas)

Grupos con >500 pantallas estimadas. Lista de trabajo (verificar tamaño
de flota en cada uno antes del outreach — la cifra del simulador debe ser
la real del prospecto, no genérica):

| Región     | Operadores T1                                                                                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| USA        | MGM Resorts, Caesars, Wynn, Las Vegas Sands (Venetian/Palazzo), Boyd Gaming, Penn Entertainment, Red Rock Resorts, Choice Hotels gaming, VICI Properties (REIT dueño de casinos) |
| Macao/Asia | Galaxy Entertainment, SJM Holdings, Melco, Sands China, Wynn Macau, MGM China, Paradise City (Jeju), Crown Resorts (AU)                                                          |
| Filipinas  | Bloomberry (Solaire), Okada Manila, City of Dreams (Alliance Global)                                                                                                             |
| Europa     | Entain/Flutter (online—no aplica pantallas), Casinos Austria, Sazka/Allwyn (CZ/UK), Betsson group venues                                                                         |
| LatAm      | Grupo Codere, Spielbank, Enjoy (Chile), Grupo Ruta 66, Cirsa (España/LatAm)                                                                                                      |

**Cómo conseguir las pantallas reales por cuenta**: conteo estimado por
tipo de propiedad (resort grande 1,000–3,000; casino urbano 200–800).
Fuentes: reportes anuales (10-K de los listados US), fotos satelitales/
recorridos de sala, noticias de expansiones. Para el simulador, usar el
rango medio y etiquetar "estimado".

### Tier 2 — Cadenas hoteleras (~15,000 propiedades, ~5 grupos)

Marriott (~9,000), Hilton (~7,800), IHG (~6,300), Wyndham, Accor, Choice.
El pitch hotelero es distinto al casino: no es "ahorro de luz de
pantallas" sino **"Scope 2 reportado por dispositivo para CSRD/ESRS"** —
los hoteleros listados en EU ya están obligados a reportar.

### Tier 3 — Operadores DOOH (~20 cuentas, las más grandes en pantallas)

JCDecaux (1.1M panels totales, DOOH digital ~35k+ screens), Clear Channel,
Lamar (~5,900 digital US), OUTFRONT, Ströer, VIOOH, Hivestack (tech layer),
Place Exchange (programático), Broadsign (CMS player — **competidor
potencial o canal**: su player podría correr nuestro agente).

**Insight estratégico**: Broadsign, STRATACACHE, Xibo — los CMS players
que ya corren en las pantallas. Si un CMS player adopta BEDS como capa de
eficiencia, entramos a TODAS sus pantallas de una vez. Es el camino más
rápido a escala — priorizar partnerships con 2–3 CMS players sobre
vender casino por casino.

## 3. Los activos de outreach (qué existe y qué falta)

| Activo                               | Estado          | Para qué                                                                                          |
| ------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------- |
| `/roi?screens=N&industry=X&nombre=Y` | ✅ Existe       | El link personalizado — corazón del outbound                                                      |
| `/energy` landing BEDS               | En construcción | Landing pública del estándar: problema, protocolo, verticales, números honestos, CTA a /roi y /tv |
| Badge "Powered by BEDS"              | Por diseñar     | Para sitios de clientes — co-branding del reporte ESG; componente simple SVG/imagen + snippet     |
| `/tv` agente PWA                     | ✅ Existe       | Demo en vivo que el prospecto abre en su propia pantalla                                          |
| `commercial-roi` endpoint            | ✅ Existe       | Motor de cálculo del simulador                                                                    |
| `/dashboard/tv-fleet`                | ✅ Existe       | Dashboard de flota para el cliente piloto                                                         |
| One-pager PDF/BEDS                   | ❌ Falta        | Versión imprimible/email-attach del simulador                                                     |
| Deck de 5 slides                     | ❌ Falta        | Para la reunión que el simulador genera                                                           |
| Lista de contactos por cuenta        | ❌ Falta        | Ver §4 — cómo conseguirla legalmente                                                              |
| CRM/pipeline tracker                 | ❌ Falta        | Puede ser una tabla en docs/ o el org-admin existente                                             |

## 4. Cómo conseguir los decisores (legal y ético)

- **Fuentes públicas**: LinkedIn (title: VP Operations, Director of
  Technology, Director of Facilities/Engineering, ESG/Sustainability
  lead), reportes anuales (firmas de ejecutivos), conferencias del
  sector (G2E, ICE, SBC Summit — ahí están todos los decisores de gaming).
- **La estructura de decisión en un casino**: el dueño del gasto eléctrico
  es típicamente **Director of Facilities/Engineering o VP Operations**;
  el sponsor de ESG es **Chief Sustainability Officer o SVP Corporate
  Affairs**; el gatekeeper de tecnología es **IT/AV Director** (ellos
  controlan qué corre en las pantallas). Apuntar a los 3 con mensajes
  distintos: Facilities → ahorro $; ESG → reporte CSRD; AV/IT → no
  interfiere con su CMS.
- **Herramientas**: LinkedIn Sales Navigator (~$100/mes) o Apollo.io para
  emails corporativos; nunca scrapear emails privados — usar formularios
  "contact" y recepción de las propiedades.
- **Regla de compliance**: CAN-SPAM/GDPR — cold email B2B es legal con
  opt-out claro y datos comerciales; en UE el GDPR exige interés
  legítimo documentado — el ángulo ESG/energía ES el interés legítimo.
  No comprar listas de emails personales.

## 5. La cadencia multi-canal (ejemplo para 1 cuenta T1)

Semana 0 — Preparación:

- Calcular pantallas estimadas → generar link `/roi?screens=1500&industry=casino&nombre=<Empresa>`.
- One-pager PDF con los mismos números + QR al link.

Semana 1 — Primer toque (3 canales el mismo día):

- Email al Director of Facilities: link + 3 líneas ("sus 1,500 pantallas
  consumen ~X MWh/año; esto es lo que ahorrarían — link con sus números").
- LinkedIn connection request al mismo + al CSO + al AV Director.
- Publicación orgánica: "El costo oculto de las pantallas de casino" con
  el dato genérico del mercado (no nombrar al prospecto — naming&shaming
  quema la relación antes de empezar).

Semanas 2–4 — Presencia:

- Retargeting LinkedIn al pixel del link (si el prospecto clickeó, el
  anuncio lo sigue — esto es lo que el usuario describió como "te aparece
  en tu Twitter/Facebook": se hace con ads de retargeting, no gratis).
- Email 2 al AV Director con el one-pager (ángulo técnico: "corre como
  PWA encima de cualquier CMS, no reemplaza su contenido").
- Email 3 al CSO con el ángulo ESG ("Scope 2 por dispositivo, exportable
  ESRS E1 — sus auditores lo aceptan").

Mes 2 — Cierre:

- Si clickeó el simulador: llamada/oferta de piloto de 30 días gratis en
  1 piso/zona (ya definido en GTM doc).
- Si no: mover a nurture (newsletter mensual con caso de éxito del
  vertical) y reciclar el slot para la siguiente cuenta.

**Métrica de cadencia**: ~8–12 toques distribuidos en 90 días por cuenta.
Regla: cada toque debe aportar algo nuevo (dato, caso, ángulo) — nunca
"solo pasando a saludar".

## 6. Lo que NO hacer (protección de marca)

- ❌ No mandar el simulador con números inventados o inflados — si el
  prospecto verifica y no cuadra, se acabó la confianza para siempre.
  Todo estimado va etiquetado.
- ❌ No prometer dimming físico sin agente — el PWA atenúa su propia
  página; la física requiere Fase D. El pitch es "evidencia + ahorro
  medible", no magia.
- ❌ No hacer spam masivo automatizado — LinkedIn banea cuentas, los
  dominios de mail queman reputación. Calidad > volumen.
- ❌ No entrar a casinos con enfoque de "gambling" — somos utility layer,
  no operador. El compliance de gaming es intocable.
- ❌ No publicar el estándar BEDS antes del filing provisional — la
  ventana de prioridad es 12 meses y publicarlo primero regala el claim.

## 7. Métricas del playbook (qué medir semanalmente)

| Métrica                              | Target año 1                   | Fuente               |
| ------------------------------------ | ------------------------------ | -------------------- |
| Cuentas T1/T2 contactadas            | 50–100                         | CRM/docs tracker     |
| Links `/roi` personalizados enviados | = cuentas × decisores          | Bitly/UTM en el link |
| Click-through rate del link          | >15% (es link con SUS números) | Analytics del link   |
| Reuniones calificadas                | 10–20                          | Pipeline             |
| Pilotos activos                      | 2–5                            | Contratos            |
| Conversión piloto→pago               | >50%                           | Billing              |
| Casos de éxito publicados            | 1                              | Marketing            |

**El KPI que más importa**: tiempo desde "primera reunión" hasta "piloto
firmado" — si es <60 días, el modelo de vertical es replicable; si es >120
días, el ticket/posicionamiento hay que revisarlo antes de escalar.

## 8. Decisiones que necesita el humano (no las toma el agente)

1. Aprobar el presupuesto de Sales Navigator/Apollo (~$100–300/mes).
2. Aprobar el piloto gratis de 30 días (¿gratis o $1/pantalla?).
3. Quién firma los contratos casino (¿hay estructura legal para B2B?).
4. Si se publica BEDS como estándar abierto — solo DESPUÉS del filing.
5. Qué país/región se ataca primero (Macao vs US vs LatAm — LatAm tiene
   grid más limpio pero mejor pricing de costo; US tiene más densidad de
   pantallas por cuenta).
