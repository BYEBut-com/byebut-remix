# ByeBut Games — Playbook B2B: mercado, producto, competidores, precio, evolución

> Análisis de producto/negocio para vender juegos casino como marca
> (B2B / white-label). Play-money hoy; real-money solo vía operadores
> licenciados. Última revisión: 2026-11-20.

## 1. Qué tecnología ofrecemos (el producto real)

No vendemos "juegos" — vendemos un **motor + vitrina + fairness auditado**:

| Capa                | Qué es                                                                             | Por qué vale                                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine determinista | Rust/ChaCha20, commit-reveal blake3, nonce persistente, verify público             | Provably-fair de verdad: el commit se publica ANTES de jugar. Ningún HTML5 indie lo tiene; los grandes lo tienen pero no lo exportan así de limpio. |
| Catálogo extensible | Manifests JSONL + builtins seedeados; nuevo juego = config, no código              | Un cliente puede pedir "frutita con 6 rodillos y pozo" y sale en horas.                                                                             |
| Vitrina             | Next.js + Three.js WebGL + WebAudio sintetizado + skins por tema + avatar host LLM | Game feel nivel Hacksaw a costo ~cero de assets/licencias.                                                                                          |
| Multi-marca         | Kinship (red de referidos) + skins + export package                                | Cada identidad ByeBut es un canal de distribución del mismo motor.                                                                                  |

**Diferenciador clave**: `GET /games/{id}?reveal=true` + `/verify` = el
cliente (o SU auditor) reproduce cualquier round sin nosotros. Eso es
contrato, no marketing.

## 2. A quién se lo ofrecemos (ICP)

| Segmento                                   | Por qué nos compra                                                              | Ticket típico                             |
| ------------------------------------------ | ------------------------------------------------------------------------------- | ----------------------------------------- |
| **Streamers / creators crypto**            | Provably-fair + skins propias + integración rápida; su audiencia exige fairness | Setup $2-15K + rev-share                  |
| **Agregadores de juegos**                  | Catálogo vía API, manifests exportables, multi-tenant                           | Rev-share 15-30% GGR o fee/juego/mes      |
| **Operadores licenciados (gray→regulado)** | Motor ya probado, ellos ponen licencia+PSP                                      | License fee + GGR share (mercado: 10-25%) |
| **Social/casino apps**                     | Play-money puro, sin compliance de gambling                                     | SaaS mensual por volumen                  |
| **Casinos fiat pequeños**                  | White-label con marca propia                                                    | Setup + mensual + rev-share               |

NO vamos directo a operadores tier-1 (Evolution/Hacksaw ya están ahí con
estudios de TV). Vamos por la cola larga que ellos ignoran.

## 3. Competidores y cómo lo hacen

| Player                       | Modelo                                           | Fortaleza                         | Debilidad vs nosotros                                       |
| ---------------------------- | ------------------------------------------------ | --------------------------------- | ----------------------------------------------------------- |
| **Evolution**                | Studio live-dealer + agregación; rev-share ~GGR  | Marca, regulación, studios reales | Juegos live = caro; no venden fairness exportable ni engine |
| **Pragmatic Play / PG Soft** | Content aggregator; revenue share con operadores | Portafolio enorme, distribución   | Juega en SU plataforma; no venden el engine ni skins custom |
| **Hacksaw / Nolimit / Push** | Studios de slots premium; licencian por título   | Game feel top                     | Catálogo cerrado, sin cascada/provably-fair exportable      |
| **Spribe / Aviator clones**  | Crash games; SSP                                 | Viralidad del crash               | Un solo juego, sin fairness público, sin B2B real           |
| **Indie HTML5**              | Sell scripts en CodeCanyon/GitHub                | Barato                            | RNG opaco, cero fairness, soporte nulo                      |

**Nuestro hueco**: "provably-fair + skins + export B2B" no existe como
paquete. Los grandes venden contenido; nosotros vendemos la fábrica.

## 4. Cuánto se cobra (pricing real del mercado)

- **Revenue share estándar iGaming**: 10-25% del GGR para contenido;
  agregadores 15-30%.
- **Setup/licencia white-label**: $5K-50K según tier.
- **SaaS play-money**: $99-999/mes por app social.
- **Nuestro play-money actual**: regalado/demo → el primer ingreso real
  es B2B setup fee o rev-share con un operador chico/streamer.

## 5. Plan de juego (evolución)

### Fase 1 — Producto vendible (ahora)

- [x] 9 juegos, 5 skins, host IA, 3D, pozos en vivo, Kinship
- [ ] Export package con marca embebida (BrandMark + theme + INTEGRATION.md)
- [ ] Landing `/games` pública = vitrina de venta
- [ ] Analytics por juego (quién juega qué, retención) → datos para pitch

### Fase 2 — Más juegos, cada vez mejores

- Nuevos engines como `game_type` nuevo: **megaways real** (ya hay lite),
  **hold&win**, **cascada en ruleta** (n/a), **torneos/leaderboards**
- Skills nuevos: cartas (blackjack/poker provably-fair — engine de
  baraja determinista), **baccarat**, **dice** (el más simple de todos)
- Cada nuevo juego = manifest + tests; la fábrica escala sola

### Fase 3 — Oráculo propio

- Learnings casino → canonical dataset → predicciones de retención/RTP
  por juego → "qué juego lanzar después" con datos, no intuición

### Fase 4 — Monetización real (cuando corresponda)

- Play-money → demo comercial → B2B licencias → (solo con operador
  licenciatario) real-money. La arquitectura ya separa wallet/engine:
  el PSP lo pone el cliente.

## 6. Métrica de victoria

> "Un operador/streamer paga por usar NUESTRO motor con SU marca."

Todo lo demás (nuevos juegos, skins, oráculo, Kinship) existe para que
ese primer contrato sea fácil de firmar y difícil de irse.

---

_Play-money/B2B. No operamos casino real ni apostamos dinero real._
_Para real-money se requiere operador licenciatario + PSP del cliente._

## Addendum — CasinoHost3D (2026-11-23)

El host del casino ahora tiene cuerpo 3D: `CasinoHost3D.tsx` monta el
mismo rig procedural de Avatar3D con `CASINO_HOST_SPEC` (paleta
vino/dorado/rojo de `avatarForge.ts`) y voz `bye-energia` (voice pack).
Cada `CasinoHostEvent` mapea a un emote (win→happy, bigwin→excited,
jackpot→surprised, bust→sad, spin→thinking, bonus/cashout→wave/happy)
y habla la frase con TTS real + jaw sync por duración de audio.
Montado en `CasinoPanel` junto al CasinoHost SVG (que se conserva).
`CasinoHost.LLM_MODEL` migrado a tier FAST `qwen2.5:1.5b-instruct`
(fórmulas de una línea — regla llm-routing).
