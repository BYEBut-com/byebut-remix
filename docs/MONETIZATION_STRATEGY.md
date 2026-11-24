# Estrategia de Monetización Unificada — ByeBut/BEDS

> Fecha: 2026-11-24. Estado: análisis con números REALES del código.
> Fuentes auditadas: `server/config/pricingMultiModel.ts`,
> `packages/pricing/src/constants.ts`, `docs/ESTRATEGIA_PRICING.md`,
> `docs/TV_ENGINE_STRATEGY.md`, `docs/BEDS_MARKET_MODEL.md`,
> `docs/AD_NETWORK_STRATEGY.md`, `docs/PORTFOLIO_METRICS.md`.

## 0. Hallazgo crítico: hoy hay DOS verdades de precio

El repo tiene pricing duplicado y divergente — esto hay que resolverlo
antes de vender nada:

| Concepto           | `pricingMultiModel.ts` (código real) | `packages/pricing` + `ESTRATEGIA_PRICING.md` (docs marketing) |
| ------------------ | ------------------------------------ | ------------------------------------------------------------- |
| Familia entry      | Starter $19/mes (3 devices)          | "Premium $4.99/mes" en el doc viejo                           |
| Familia top        | Enterprise Family $75/mes            | No existe en el doc viejo                                     |
| Corporate          | $10→$6/seat según volumen (10-1000+) | "$12/empleado" flat en el doc viejo                           |
| Schools            | $25-35/alumno/año + pilot $1,000     | "$2/alumno/año" en el doc viejo                               |
| Performance casino | $5,000 setup + $300/mes + $0.03/kWh  | No cubierto                                                   |
| TV screens         | $1.5-12.5/pantalla/mes por industria | No existía hasta BEDS                                         |

**Regla de coherencia #1**: `packages/pricing` es el SSOT declarado
(el comentario en `server/config/pricing.ts` dice que TODO debería
importar de ahí), pero `pricingMultiModel.ts` tiene valores propios que
NO pasan por el paquete. Hay que unificar: una sola fuente, una sola
tabla de precios pública. Vender con dos listas de precios es cómo se
pierden clientes en la primera llamada.

## 1. La filosofía: "premium verificado, nunca barato, siempre más completo"

El usuario definió la regla correcta y es la que usan los que ganan:

> **No nos vendemos barato. Cobrá por lo que somos. Pero el paquete
> completo cuesta marginalmente menos que lo que el cliente pagaría
> sumando competidores — y entrega más.**

Traducción concreta: nadie compra "un monitor de energía". Compran un
problema resuelto. El competidor real del casino no es "otro medidor de
energía" — es la suma de: medidor + consultor ESG + plataforma de
reportes CSRD + agencia de contenido + ad server. Nosotros entregamos
las cinco capas en un solo contrato.

### La tabla de anclaje (cómo se justifica el precio)

| Lo que el cliente paga HOY por separado      | Costo de mercado   | Lo que ByeBut incluye                |
| -------------------------------------------- | ------------------ | ------------------------------------ |
| Auditoría/consultoría ESG                    | $10k-50k/año       | ✅ ESG_PRICING incluido o $500-5,000 |
| Plataforma de reportes CSRD                  | $5k-30k/año        | ✅ ESRS export nativo                |
| Medición publicitaria (Nielsen/DoubleVerify) | % del spend ad     | ✅ proof-of-play incluido            |
| CMS/signage management                       | $2-10/pantalla/mes | ✅ integrado vía smart_tv_commands   |
| Certificados de carbono                      | $X/ton en brokers  | ✅ mint propio en L1                 |

**El precio se ancla contra la SUMA de reemplazos, no contra un competidor
único.** Eso es lo que permite "ser más caro y que igual convenga".

## 2. Arquitectura de monetización por capas (el stack completo)

El error sería vender cada cosa por separado. La lógica de coherencia:

```
CAPA 1 — UTILIDAD (la razón de existir)
  BEDS device layer: energía + comandos + MRV por dispositivo
  → se cobra como SaaS por dispositivo/pantalla ($1.5-12.5/mes)

CAPA 2 — INTELIGENCIA (lo que el dato habilita)
  Predictor + optimización + reportes + alertas
  → se cobra como suscripción de plataforma (seat/student/bed)

CAPA 3 — MERCADO (el network effect)
  Ad network con proof-of-play + carbon marketplace + data products
  → revenue share / CPM / licencias de datos

CAPA 4 — CAPITAL (lo que la L1 habilita)
  Carbon credits, NFT, marketplace, wallet
  → fees de transacción + spread + staking futuro
```

**Regla de bundling**: el cliente que entra por CAPA 1 (barato,
performance-based) ve CAPA 2-4 como upgrades naturales. El que entra por
CAPA 3 (anunciante) descubre que necesita CAPA 1 (sus pantallas deben
reportar). Cada capa alimenta a las demás — eso es el "ecosistema" que
justifica el premium.

## 3. Pricing real por vertical (con números del código)

### B2C — Familias (freemium → $75/mes)

| Plan              | Precio             | Devices | Valor diferencial                |
| ----------------- | ------------------ | ------- | -------------------------------- |
| Free              | $0                 | 1       | Analytics básico, history 7 días |
| Starter           | $19/mes ($190/año) | 3       | ESG tracking                     |
| Premium           | $35/mes ($350/año) | 10      | ESG cert + salud mental          |
| Enterprise Family | $75/mes ($750/año) | ∞       | Prioridad + consultoría          |

**Análisis**: los precios están bien anclados ($19-75 vs competidores
de parental control $5-15/mes — somos 2-5x más caros pero entregamos
energía+ESG+bienestar, no solo screen time). **Gap**: falta el plan
intermedio o el anual con descuento agresivo para conversión. El doc
viejo decía $4.99 — eso fue un error de posicionamiento (demasiado
barato para el valor). Mantener $19+.

### B2B Performance — Casino/Gov/Retail (pay-per-savings)

| Vertical   | Setup  | Base/mes | Por unidad  | Garantía      |
| ---------- | ------ | -------- | ----------- | ------------- |
| Casino     | $5,000 | $300     | $0.03/kWh   | 30% ahorro    |
| Government | $5,000 | $500     | $50/ton CO₂ | 25% reducción |
| Retail     | $2,000 | $100     | $0.015/kWh  | 20% ahorro    |

**Análisis**: este es el modelo más inteligente — el cliente solo paga
cuando ahorra. **Pero hay un problema de unidad**: `$0.03/kWh` es
ridículamente bajo. Si un casino ahorra 460 MWh/año (número real del
simulador), eso es solo **$13,800/año** de performance fee — el setup de
$5k + base $300/mes ($3.6k/año) es el grueso. El performance pricing
actual sub-cobra el valor. **Recomendación**: subir perUnit a ~$0.08-0.12
/kWh o cambiar a % del ahorro (como TV_SCREEN ya hace con gain_share).

### B2B Hybrid — Enterprise/Schools/Healthcare

| Vertical   | Base/mes | Por unidad | Performance        |
| ---------- | -------- | ---------- | ------------------ |
| Enterprise | $300     | $8/seat    | $0.01/kWh          |
| Schools    | $200     | $3/student | 10% ahorro energía |
| Healthcare | $400     | $15/bed    | 10% ahorro energía |

**Análisis**: coherente con seat-based del mercado ($8-15/seat está en
rango SaaS B2B). Schools a $3/student/año es muy barato — las escuelas
no tienen presupuesto pero el piloto gratis ($1,000/60 días) ya existe.
Subir a $5-8/student para institucional con >500 alumnos.

### Smart TV / DOOH — el wedge BEDS (NUEVO, ya en código)

| Industria | $/pantalla/mes | Idle hrs/día | Lógica                       |
| --------- | -------------- | ------------ | ---------------------------- |
| Casino    | $12.50         | 6            | Ticket premium, flota grande |
| DOOH      | $8.00          | 8            | Pantallas siempre encendidas |
| Corporate | $4.00          | 3            | Oficinas, horario laboral    |
| Hotel     | $3.50          | 4            | Habitaciones + lobby         |
| School    | $1.50          | 2            | Presupuesto ajustado         |

**Análisis**: estos precios son los más estratégicos del stack porque

1. son por pantalla (unidad que el cliente entiende), 2) varían por
   industria (value-based: casino paga más porque ahorra más), 3) el
   billing model alternativo `gain_share_30/50_percent` existe pero no se
   usa — **hay que ofrecerlo**: "pagá solo el 30-50% de lo que ahorrás"
   es el argumento de venta más fuerte posible.

### ESG — Revenue Share

| Tier       | Fee cert | % del ahorro | Min ahorro |
| ---------- | -------- | ------------ | ---------- |
| Basic      | $500     | 20%          | $10k/año   |
| Premium    | $1,000   | 25%          | $50k/año   |
| Enterprise | $5,000   | 30%          | $250k/año  |

**Análisis**: revenue share puro es arriesgado (depende de medir bien
el ahorro). Mejor como **add-on** del SaaS, no como producto standalone.
El certificado ESG debería incluirse en el plan B2B premium y cobrarse
extra solo para enterprise.

### Data & Analytics — DaaS

| Servicio            | $/mes                      |
| ------------------- | -------------------------- |
| Dashboard analytics | $50                        |
| Benchmarking report | $200                       |
| Custom insights     | $500                       |
| API access          | $200 + $0.01/call over 10k |

**Análisis**: bien para cross-sell. El `apiAccess` a $200/mes es barato
para el valor (datos de eficiencia de dispositivos es un dataset único).
Subir a $500-1,000/mes cuando el dataset madure — hoy es early.

### Consulting — Professional Services

| Proyecto       | Fee        | Horas | $/hora |
| -------------- | ---------- | ----- | ------ |
| Implementation | $5,000     | 40    | $125   |
| Optimization   | $3,000     | 20    | $150   |
| ESG consulting | $10,000    | 50    | $200   |
| Training/day   | $2,000     | 8     | $250   |
| Retainer       | $4,000/mes | 20    | $200   |

**Análisis**: tarifas correctas para LatAm/EU mid-market. **No subir
más** — el consulting es el canal de entrada, no el negocio. Su función
es cerrar el SaaS.

## 4. La capa que falta: Ad Network (pricing propuesto)

El `AD_NETWORK_STRATEGY.md` definió el modelo pero no los números. Con
los datos de mercado DOOH:

| Producto                   | Precio propuesto          | Justificación                         |
| -------------------------- | ------------------------- | ------------------------------------- |
| CPM verificado             | $15-40                    | DOOH normal $5-15; verificado premium |
| Flat pantalla-hora premium | $2-8/h                    | Pantallas en casino/hotel 4-star+     |
| SaaS advertiser dashboard  | $99-499/mes               | Self-serve para pymes                 |
| Campaign minimum           | $500-1,000                | Filtra ruido, cierra rápido           |
| Revenue share publisher    | 60/40 (nosotros/pantalla) | Incentiva supply                      |
| Verification report        | $0.50-2/CPM extra         | "Auditoría" del anuncio               |

**Regla**: el anuncio incluye automáticamente el reporte de energía
(BEDS) — eso es lo que ningún competidor puede igualar y justifica el
premium sobre VIOOH/Hivestack.

## 5. La lógica de "más barato que la suma, más caro que el commodity"

El framework correcto para cada pitch:

```
PRECIO_BENBUT = (Suma de lo que el cliente paga hoy en partes separadas)
                × 0.7 a 0.8   ← "20-30% menos que armarlo vos"

PERO SIEMPRE ≥ (Precio del competidor más barato que hace UNA cosa)
              × 1.5 a 2.0   ← "50-100% más caro que el medidor solo"
```

Ejemplo casino real:

- Hoy paga: medidor energy $2k + consultor ESG $15k + reporte CSRD
  $10k + agencia de contenido $20k = **$47k/año**
- ByeBut BEDS + ads + reporting: **$150/pantalla/mes × 1,000 = $180k/año**
  — parece más caro, PERO incluye la red de ads que le genera ingreso
  nuevo (sus pantallas venden publicidad = revenue, no solo ahorro).
- El pitch: "No solo ahorrás $270k en energía — tus pantallas ahora
  GANAN $50-100k/año en ads verificados. El neto es positivo."

**Esa es la jugada**: no vender ahorro, vender que el mismo hardware
que ya tienen se convierte en **asset generador de revenue**.

## 6. Coherencia: las reglas que unifican todo

1. **Un solo SSOT de precios** (`packages/pricing`) — eliminar la
   duplicación con `pricingMultiModel.ts` o hacerlo el SSOT real y
   que el package re-exporte.
2. **Value-based por unidad que el cliente entiende**: pantalla, seat,
   student, bed, kWh — nunca "credits" opacos.
3. **Performance option siempre disponible** en B2B — elimina el riesgo
   percibido, acelera el cierre.
4. **Free/pilot siempre existe** — el costo de adquisición es el piloto,
   no el marketing.
5. **El bundle es el producto**: nadie compra "energía" sola. Se vende
   "eficiencia + evidencia + monetización" — BEDS es la capa, no el SKU.
6. **Precios en la página pública siempre** — transparencia total es
   el diferenciador vs competidores enterprise que esconden pricing.
7. **Anual con ~17% descuento** en todos lados (ya implementado en
   family/corporate — extender a TV screens y ads).

## 7. Revenue scenarios actualizados (con pricing real)

| Escenario                       | Dispositivos/pantallas             | ARR estimado | Base              |
| ------------------------------- | ---------------------------------- | ------------ | ----------------- |
| Piloto BEDS (año 1)             | 5,000 screens @ $8 avg             | $480k        | TV_SCREEN_PRICING |
| Vertical casino (año 3)         | 50 cuentas × 1,000 screens @ $12.5 | $7.5M        | GTM doc           |
| + Ad network (mismo inventario) | CPM $25 × 10M impresiones/mes      | +$3M/año     | AD_NETWORK        |
| Multi-vertical (año 5)          | 1M devices mixtos                  | $48M+        | MARKET_MODEL      |
| Estándar (año 7+)               | 10M+ devices                       | $360M-1B+    | MARKET_MODEL      |

**El número que más importa**: con 50,000 pantallas a $12.5/mes =
**$7.5M ARR** — y esas mismas pantallas vendiendo ads a CPM $25 con
10M impresiones/mes agregan **$3M/año adicional** sin costo marginal.
La red de ads es el multiplicador del SaaS, no un producto separado.

## 8. Decisiones pendientes (para el usuario)

1. **Unificar pricing**: ¿`pricingMultiModel.ts` pasa a ser el SSOT y
   `packages/pricing` lo re-exporta, o al revés? (Recomendado: package
   como SSOT, multiModel lo importa).
2. **Subir performance pricing**: ¿$0.03/kWh → $0.08/kWh o migrar todo
   a gain-share? (Recomendado: gain-share como default, performance
   como option).
3. **Ad network pricing**: ¿CPM $15-40 o flat rate primero? (Recomendado:
   flat para pilotos, CPM cuando haya volumen).
4. **School pricing**: ¿mantener $3/student o subir a $5-8? (Depende
   del mercado — LatAm vs US/EU).
5. **Family plan**: ¿eliminar el doc viejo de $4.99 o crear tier
   "Lite" a $9 para no perder el segmento precio-sensible?
