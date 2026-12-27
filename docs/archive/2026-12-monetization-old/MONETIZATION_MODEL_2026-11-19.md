# Modelo de Monetización — ByeBut Remix (2026-11-19)

> Análisis de "máxima ganancia en mínimo tiempo" sobre el estado REAL del repo.
> Fuentes: `packages/pricing/src/constants.ts` (SSOT de precios), `server/routes/payments.ts`
> (billing cableado), `server/routes/studio.ts` (quota por plan), auditorías de capacidad
> (`docs/CAPABILITY_VALUATION_2026-11-19.md`), benchmarks de mercado.
> Regla: nada de potencial especulativo presented como ingreso. ARR medido hoy: **$0**.

---

## 1. Inventario de precios YA definidos (SSOT `packages/pricing`)

| Línea                             | Productos                                      | Precio                                                                        |
| --------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------- |
| **B2C Familia**                   | free / starter / premium / enterprise-family   | $0 / $19 / $35 / $75 mes ($190–750/año)                                       |
| **B2C legacy**                    | family-basic / family-premium (UYU)            | $6.99 / $9.99 mes (UYU 290/390)                                               |
| **B2B Corporativo**               | seats 10–50 / 51–250 / 251–1000 / custom       | $10 / $8 / $6 por seat/mes                                                    |
| **B2B Escuelas**                  | pilot 60 días / basic / institutional          | $1.000 pilot / $25–35 por alumno/año (min $1.250/año)                         |
| **Performance (pay-per-savings)** | casino / government / retail                   | setup $5K/$5K/$2K + base $300/$500/$100 mes + $0.03/kWh, $50/tCO2, $0.015/kWh |
| **Hybrid**                        | enterprise / schools / healthcare              | base $300/$200/$400 + $8/seat, $3/student, $15/bed + share de ahorro          |
| **ESG**                           | basic / premium / enterprise                   | cert $500/$1K/$5K + 20–30% revenue share + renovación $200–2K/año             |
| **Data/API (DaaS)**               | dashboard / benchmarking / insights / API      | $50 / $200 / $500 / $200+10K calls ($0.01 c/u)                                |
| **Consultoría**                   | implementation / optimization / ESG / training | $5K / $3K / $10K / $2K día + hourly $125–250                                  |
| **FactCheck API**                 | pro / business (vía MercadoPago)               | $49 / $299 mes                                                                |
| **Code Clone Army**               | licencia                                       | $49 checkout real                                                             |
| **Smart TV / DOOH**               | por pantalla                                   | ~$12.50/pantalla/mes                                                          |

## 2. Estado de cobro real (qué puede facturar HOY)

| Canal                                                      | Estado                                            |
| ---------------------------------------------------------- | ------------------------------------------------- |
| MercadoPago suscripciones + family-subscription + checkout | ✅ cableado (`payments.ts`)                       |
| FactCheck API keys + planes + usage + webhooks             | ✅ launch-ready (`:8087`)                         |
| Code Clone Army checkout $49                               | ✅ live                                           |
| Studio quota por plan                                      | ✅ hoy (planCatalog) — falta plan→JWT sync        |
| Prediction-saas metering por tenant                        | ✅ in-memory                                      |
| KYC                                                        | ❌ mock auto-aprueba — bloquea enterprise/fintech |
| Stripe                                                     | ❌ solo env vars, no implementado                 |
| Pix/Solana Pay                                             | ⚠️ string estático / 503 honesto                  |

## 3. Ranking: camino más rápido al primer dólar

Criterio: (precio × probabilidad de cierre) ÷ (trabajo faltante + ciclo de venta).

| #   | Wedge                                          | Primer cheque posible                      | Trabajo faltante                          | Veredicto                       |
| --- | ---------------------------------------------- | ------------------------------------------ | ----------------------------------------- | ------------------------------- |
| 1   | **FactCheck API** ($49–299/mes)                | Días — API keys, billing y docs ya existen | Landing pública + SDK + 3 clientes piloto | **Lanzar ya**                   |
| 2   | **Code Clone Army** ($49)                      | Ya live                                    | Solo tráfico                              | Vender ya, volumen bajo         |
| 3   | **Consultoría/implementación** ($3–10K)        | Semanas — es servicio, no producto         | Pack comercial + 2 casos                  | **Más rápido en monto**         |
| 4   | **School pilot** ($1.000/60 días)              | 2–4 semanas — precio ya definido           | Propuesta + piloto en 1 escuela           | Alto ticket, ciclo medio        |
| 5   | **Corporate seats** ($6–10/seat)               | 1–3 meses — ciclo enterprise               | KYC real + contratos + SOC2-ish docs      | Escalable, lento                |
| 6   | **ESG/casino performance** ($5K setup + share) | 2–6 meses — un solo deal paga el año       | Credibilidad + un piloto                  | Ticket más alto del repo        |
| 7   | **Familias B2C** ($19–35/mes)                  | Meses — necesita volumen                   | App store, ads, churn                     | Unit economics flojas al inicio |
| 8   | **Studio gallery/marketplace**                 | Meses — recién construido                  | Persistencia + pagos por template         | Opción futura                   |
| 9   | **Token $BYE**                                 | Bloqueado                                  | 4 blockers legales                        | $0 hasta destrabar              |

## 4. Escenarios de ingreso (hipótesis explícitas, NO promesas)

**DISCLAIMER**: Las proyecciones siguientes son modelado teórico basado en pricing definido en código + supuestos de conversión estándar de industria. **No hay ventas reales que las validen**. Estos números son para priorización interna y planificación de trabajo — NO usar en material de venta externo sin agregar disclaimer de que son proyecciones sin historial.

Supuestos: churn B2C 5%/mes, cierre B2B 10–20% de propuestas calificadas, sin inversión en ads.

**Escenario A — "servicio + API" (mes 1–3, realista)**

- 2 consultorías implementadas: $10K
- 5 clientes FactCheck pro: 5 × $49 = $245/mes → ~$735 en el trimestre
- 3 licencias CCA: $147 único
- **Trimestre: ~$11K. Run-rate salida: ~$400/mes.**

**Escenario B — "B2B ancla" (mes 3–9)**

- 1 school basic (200 alumnos × $25): $5.000/año
- 1 corporate growth (100 seats × $8): $800/mes = $9.600/año
- 10 FactCheck business ($299): $2.990/mes
- 1 ESG premium (cert + share): ~$3K setup + share
- **ARR al mes 9: ~$65–75K/año.**

**Escenario C — "performance deal" (mes 6–12, uno solo)**

- 1 casino/retail con performance pricing: $2–5K setup + $100–300/mes + share de ahorro
- Ahorro típico retail mediano: $5–20K/mes → share 20–30% = **$1–6K/mes recurrente por UN cliente**
- **Un solo contrato ESG equivale a 50–100 familias premium.**

## 5. Unit economics por wedge (los números que importan)

| Wedge           | Ingreso/cliente        | Costo de servir           | Margen  | Velocidad de caja |
| --------------- | ---------------------- | ------------------------- | ------- | ----------------- |
| FactCheck API   | $49–299/mes            | ~$0 (CPU local, sin GPUs) | ~95%+   | Inmediata         |
| CCA license     | $49 único              | ~$0                       | ~95%    | Inmediata         |
| Consultoría     | $3–10K proyecto        | tiempo founder            | ~70%    | Semanas           |
| School          | $1.250–8.750/año       | bajo                      | ~80%    | Trimestre         |
| Corporate       | $60–600/mes            | bajo                      | ~85%    | Trimestre         |
| ESG performance | $2–5K + 20–30% savings | medio (sensores)          | ~60–70% | Semestre          |
| Familia B2C     | $19–35/mes             | soporte/churn             | ~60%    | Año               |
| Studio          | quota→upsell           | CPU local alto (Ollama)   | ~50–70% | Meses             |

**La conclusión matemática**: con costos de infraestructura ~$0 (todo local), cada dólar de FactCheck/API/consultoría es casi margen puro. El cuello de botella NO es tecnología ni costo — es **distribución y cierre**.

## 6. Brechas para cobrar (orden de ejecución)

1. **FactCheck público**: landing `byebut.com/factcheck` ya existe → agregar CTA de API keys self-serve (el admin endpoint existe; falta flujo signup→key).
2. **Plan en JWT**: sincronizar `plan` en `app_metadata` de Supabase para que quotas/billing sean exactos (hoy cae a `free`).
3. **KYC real** o al menos documento+país para tiers pagos (hoy mock).
4. **Un solo wedge piloto**: recomiendo **FactCheck API + consultoría de implementación** como oferta empaquetada "verificación factual para medios/empresas" — producto + servicio, ticket $500–5K, cierra en semanas.
5. **Metricas**: crear tabla `revenue_events` (ya existe en revenueService) + dashboard mínimo — hoy no hay forma de ver MRR real.

## 7. Lo que NO hacer (anti-patrones detectados)

- No lanzar el token: 4 blockers legales, $0 valor actual.
- No abrir prediction-market bets: regulación gambling/event-contracts, KYC mock.
- No perseguir 45 superficies a la vez: 2 wedges (FactCheck + consultoría) pagan el runway.
- No bajar precios para competir: el diferenciador es soberanía/local-first + ESG bundle, no precio.

---

_Generado 2026-11-19. Próxima revisión cuando haya primer revenue_event real._
