# BEDS-2026 — Vertical 1: Casinos y flotas de pantallas comerciales

> Primer vertical concreto del modelo `docs/BEDS_MARKET_MODEL.md`.
> Estado: producto backend + PWA existen (IP-V4-226/231); falta billing +
> fleet dashboard + pilotos. Todos los números de pipeline son modelo con
> supuestos explícitos — discutir antes de comprometer.

## 1. Por qué casinos primero

- **Densidad de pantallas extrema**: un resort casino grande (MGM, Wynn,
  Marina Bay Sands) opera **1,000–3,000+ displays** contando slots, sports
  book, signage, hotel, restaurantes. Es el ARPU por cuenta más alto de
  cualquier vertical.
- **Mercado concentrado**: Statista/IBISWorld estiman ~5,745–8,108
  propiedades de juego globales (2024–2026), y el 95% de los 98 casinos
  más grandes pertenece a grupos — pocas cuentas, muchos dispositivos.
- **Dolor de costo visible**: un casino de 2,000 pantallas × ~150W ×
  16h/día ≈ **175 MWh/año solo en pantallas**. A $0.15/kWh ≈ $26k/año de
  luz — el ahorro BEDS (~30-40%) paga la plataforma varias veces.
- **ESG/CSRD**: los operadores listados (MGM, Las Vegas Sands, Galaxy)
  reportan Scope 2 — BEDS les da el dato por dispositivo que los BEMS no
  les dan.
- **El producto ya existe**: pairing, sesiones con CO₂, comandos
  eco_dim/lock, fleet endpoint, ROI calculator — es el vertical con más
  código ya escrito.

## 2. Universo de cuentas (TAM de cuentas)

| Tier                                 | Quién                                                                                                  | Cuentas est. | Pantallas/cuenta | Supuesto                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------ | ------------ | ---------------- | ------------------------------------------- |
| T1 — Resort casinos globales         | MGM, LVS, Wynn, Galaxy, Marina Bay Sands, SJM, Melco, Crown, Caesars, Boyd…                            | ~50          | 1,000–3,000      | Listados + grandes grupos asiáticos         |
| T2 — Casinos comerciales medianos    | ~492 US commercial + 537 tribal + regionales globales                                                  | ~800         | 100–500          | Media de Statista/IBISWorld                 |
| T3 — Cadenas hoteleras con pantallas | Marriott (~9,000 props), Hilton (~7,800), IHG (~6,300), Wyndham, Accor                                 | ~15,000      | 50–200           | Cross-sell natural del mismo agente         |
| T4 — Operadores DOOH                 | JCDecaux (1.1M panels, DOOH 41.7% revenue), Clear Channel, Lamar (~5,900 digital US), OUTFRONT, Ströer | ~20          | 10k–500k         | El más grande en pantallas, venta más lenta |

**Nota honesta**: JCDecaux tiene ~1.1M paneles publicitarios totales pero
solo una fracción es digital direccionable (~35k+ screens digital
estimados); el número de "pantallas gestionables" real es menor — verificar
por operador antes de modelar revenue.

## 3. Pipeline numérico — escenarios de captura

Precio ancla: **$12.5/pantalla/mes** (tier casino, ya modelado en
`calculateCommercialROI`).

### Escenario A — Piloto (año 1): aterrizar 3 cuentas

| Métrica                                    | Valor                                            |
| ------------------------------------------ | ------------------------------------------------ |
| Cuentas T1 contactadas                     | 50                                               |
| Reuniones calificadas (tasa 20%)           | 10                                               |
| Pilotos cerrados (tasa 30% de meetings)    | 3                                                |
| Pantallas piloto promedio                  | 500 (empezar por un piso/zona, no resort entero) |
| Revenue piloto                             | 3 × 500 × $12.5/mo = **$22.5k MRR = $270k ARR**  |
| Expansión piloto→flota completa (mes 6-12) | 3 × 2,000 pantallas adicionales → **+$750k ARR** |
| **Total año 1 realista**                   | **$300k–$1M ARR**                                |

### Escenario B — Tracción (años 2–3): 15 cuentas medianas

| Métrica                   | Valor                                                |
| ------------------------- | ---------------------------------------------------- |
| Cuentas activas           | 15 (5 T1 + 10 T2/T3)                                 |
| Pantallas promedio/cuenta | 400                                                  |
| Pantallas totales         | 6,000                                                |
| ARPU                      | $10/mo blended (tier medio baja algo por volumen)    |
| **ARR año 3**             | **$720k** — conservador; con T4 parcial sube a $2–4M |

### Escenario C — Vertical maduro (años 4–5)

| Métrica                       | Valor                                       |
| ----------------------------- | ------------------------------------------- |
| Cuentas                       | 50 (10 T1 + 30 T2 + 10 T3 hoteleras)        |
| Pantallas                     | 50,000                                      |
| ARPU blended                  | $9/mo                                       |
| **ARR**                       | **$5.4M** del vertical casinos/hospitalidad |
| + DOOH operator (1 cuenta T4) | +$1–3M ARR si cierra                        |

## 4. Unit economics por cuenta (casino de 1,000 pantallas)

| Concepto                                         | Valor                                     |
| ------------------------------------------------ | ----------------------------------------- |
| Pantallas                                        | 1,000                                     |
| Precio                                           | $12.5/pantalla/mes                        |
| MRR                                              | $12,500                                   |
| ARR                                              | $150,000                                  |
| Ahorro cliente estimado (30% de 175 MWh × $0.15) | ~$7,900/año directo + vida útil panel     |
| Payback cliente                                  | < 6 meses → pitch fácil                   |
| CO₂ reportado al cliente                         | ~80 t/año (factor grid del resort)        |
| Margen bruto SaaS                                | ~85% (infra marginal ~$0.10/pantalla/mes) |

## 5. Funnel de ventas — ciclo realista

```text
Prospección LinkedIn/APex → decisión en 1 call (ROI calculator ya existe)
→ Piloto acotado (1 piso, 30 días, gratis o $1/pantalla)
→ Medición real (kWh reportado por agente = el diferenciador)
→ Contrato anual con expansion clause
```

- **Sales cycle estimado**: 3–9 meses por cuenta T1/T2 (comités de
  operaciones + finanzas). T4 (DOOH) es 12–18 meses.
- **Killer feature para el pitch**: "no vendemos dimming, vendemos el
  único reporte verificado de energía evitada por pantalla — sus auditores
  ESG lo aceptan". Los competidores de CMS (Yodeck $8, ScreenCloud $20)
  venden contenido; nosotros vendemos evidencia + ahorro.
- **Objección previsible**: "Samsung AI Energy Mode es gratis" →
  respuesta: es vendor-lock, sin reporte exportable, sin multi-vendor,
  sin créditos. Nosotros no competimos en el dimming — competimos en la
  evidencia.

## 6. Qué falta para ejecutar (checklist técnico)

1. **Billing**: SKU `tvScreenSaaS` + medidor de pantallas por org
   (hoy no hay cobro real).
2. **Fleet dashboard** `/dashboard/tv-fleet`: pantallas por org, kWh
   evitados agregados, alertas, export ESRS — el endpoint
   `/org/:orgId/fleet` ya existe.
3. **Agente por TV física**: el PWA corre en browser del signage player;
   para control de brillo real hace falta app Tizen/webOS o el
   device-agent en el player Android — Fase D.
4. **Medición real**: smart plugs en circuito de pantallas del piloto →
   watts medidos (tier `measured`) en vez de estimado.
5. **1 caso de éxito publicado**: casino piloto con kWh reales — es el
   activo de venta más importante del vertical.

## 7. Riesgos del vertical

- **Concentración**: 50 cuentas T1 = si 3 compran, es el 80% del ARR del
  vertical. Mitigar con T3 hoteleras (más cuentas, ticket menor).
- **Margen casino**: industria cíclica; en recesión el primer gasto que se
  corta es software. El pitch de "paga por ahorro" mitiga.
- **Requisito de uptime**: un casino no acepta que su CMS de cartelería
  se caiga — nuestro agente debe ser pasivo/fail-safe (si ByeBut cae, la
  pantalla sigue con su contenido; BEDS solo observa y atenúa).
- **Regulación**: gaming es regulado por jurisdicción; el reporte de
  energía no toca juego, pero el contrato debe excluirse de licencias de
  gaming (somos utility layer, no operador).

## 8. Métricas de éxito del piloto (30-90 días)

| Métrica                           | Target                        |
| --------------------------------- | ----------------------------- |
| Pantallas reportando sesiones     | >80% del parque piloto        |
| kWh evitados medidos vs estimados | Preferir medido (smart plugs) |
| Uptime del agente                 | >99% (fail-safe)              |
| Reporte ESG exportable generado   | 1 PDF/org                     |
| Conversión piloto→contrato        | >50%                          |
| Tiempo a primer reporte de ahorro | <14 días                      |
