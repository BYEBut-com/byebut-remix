# PORTFOLIO_METRICS — Números exhaustivos del portfolio de IP

> Fecha: 2026-11-24. Estado: modelo de análisis con supuestos explícitos.
> Regla: cada cálculo muestra la fórmula para que cualquiera pueda rehacerlo
> y discutir el supuesto. Nada de "millones" sin unidad y sin denominador.
> Complementa: `docs/BEDS_MARKET_MODEL.md` (energía), `docs/BEDS_GTM_CASINO.md`
> (vertical 1), `docs/IP_REGISTRY_V4.md` (qué se patenta y qué no).

## 1. Cómo leer este documento

- **kWh** = kilowatt-hora (unidad de energía). 1 kWh ≈ la energía de una
  lamparita de 100W prendida 10 horas.
- **CO₂e** = CO₂ equivalente (gramos o toneladas de carbono emitido).
- **ARR** = Annual Recurring Revenue — ingreso anual recurrente en USD.
- **SAM** = Serviceable Addressable Market — los dispositivos que podríamos
  alcanzar en ~5 años con el modelo actual.
- **Factor de emisión** = kg CO₂ por kWh del grid. Usamos 0.470 kg/kWh
  (global, Ember 2025) para los cálculos base; LatAm es 0.248 y Europa
  0.284 — el mismo ahorro vale distinto según región (tabla §4).

---

## 2. TABLA MAESTRA — ahorro de energía por producto/mercado

Para cada tipo de dispositivo: consumo típico, ahorro %, kWh/año ahorrados
**por unidad**, y el mismo número **escalado**. La fórmula siempre es:

```text
kWh/año = watts_a_economizar ÷ 1000 × horas_día × 365
CO₂e/año = kWh/año × factor_emisión (0.470 global)
```

| #   | Dispositivo / mercado                          | Consumo típico         | Ahorro BEDS                   | kWh/año por unidad | CO₂e/año por unidad | USD/año energía (tarifa $0.15/kWh) |
| --- | ---------------------------------------------- | ---------------------- | ----------------------------- | ------------------ | ------------------- | ---------------------------------- |
| 1   | **Pantalla comercial** (casino, DOOH, signage) | ~160W activo → 55W eco | 105W × 8h idle/día            | **306 kWh**        | **144 kg**          | $46                                |
| 2   | **TV hogar** (residencial)                     | ~120W, 4h idle/día     | 40W × 4h                      | **58 kWh**         | **27 kg**           | $9                                 |
| 3   | **Heladera** (refrigerador)                    | ~400 kWh/año total     | 10% duty-cycle                | **40 kWh**         | **19 kg**           | $6                                 |
| 4   | **Aire acondicionado** (clima cálido)          | ~800 kWh/año           | 15% setpoint/duty             | **120 kWh**        | **56 kg**           | $18                                |
| 5   | **Calefón / termotanque** (resistivo)          | ~2,500 kWh/año         | 15% precalentado tarifa valle | **375 kWh**        | **176 kg**          | $56                                |
| 6   | **Calefacción / caldera eléctrica**            | ~1,500 kWh/año         | 15%                           | **225 kWh**        | **106 kg**          | $34                                |
| 7   | **Motor industrial mediano** (0.75–375kW)      | ~20,000 kWh/año        | 10% VFD+scheduling            | **2,000 kWh**      | **940 kg**          | $300                               |
| 8   | **Motor industrial grande** (>375kW)           | ~200,000 kWh/año       | 8%                            | **16,000 kWh**     | **7.5 t**           | $2,400                             |
| 9   | **PC gaming / workstation**                    | ~1,500 kWh/año         | 15% GPU/CPU scheduling        | **225 kWh**        | **106 kg**          | $34                                |
| 10  | **GPU datacenter** (accelerator)               | ~10,000 kWh/año/GPU    | 10% workload shaping          | **1,000 kWh**      | **470 kg**          | $150                               |
| 11  | **Luminaria pública LED+smart**                | ~100 kWh/año           | 50% dimming por horario       | **50 kWh**         | **23 kg**           | $7.5                               |
| 12  | **EV — eficiencia de conducción/carga**        | ~2,000 kWh/año         | 5% eco-routing+charge         | **100 kWh**        | **47 kg**           | $15                                |
| 13  | **Pack batería litio (health)**                | vida útil +20%         | ≈100 kg CO₂e/año equivalente* | —                  | **~100 kg**         | —                                  |
| 14  | **Smartphone**                                 | ~10 kWh/año carga      | 5% + battery health           | **0.5 kWh**        | **0.2 kg**          | $0.08                              |

\* El pack de batería no ahorra kWh directamente: **extiende la vida útil
~20%**, lo que evita la fabricación de un pack de reemplazo (~500 kg CO₂e
embebido por pack EV típico) — prorrateado son ~100 kg/año de CO₂ evitado.
Es un asset class nuevo: nadie más vende esto.

### Escala — qué significan esos números en volumen

| Dispositivo                                                  | Unidades SAM (5 años) | kWh/año TOTAL ahorrado | CO₂e TOTAL  | USD energía TOTAL |
| ------------------------------------------------------------ | --------------------- | ---------------------- | ----------- | ----------------- |
| Pantallas comerciales                                        | 3,000,000             | **918 GWh**            | **431 kt**  | $13.8M            |
| TVs hogar                                                    | 100,000,000           | **5.8 TWh**            | **2.7 Mt**  | $870M             |
| Electrodomésticos térmicos (heladera+AC+calefón+calefacción) | 500,000,000           | **~380 TWh**           | **~178 Mt** | $57B              |
| Motores industriales medianos+grandes                        | 50,000,000            | **~110 TWh**           | **~52 Mt**  | $16.5B            |
| PCs + GPUs datacenter                                        | 100,000,000           | **~22 TWh**            | **~10 Mt**  | $3.3B             |
| Alumbrado público                                            | 100,000,000           | **5 TWh**              | **2.4 Mt**  | $750M             |
| EVs + micromovilidad                                         | 50,000,000            | **5 TWh**              | **2.4 Mt**  | $750M             |

**Nota de escala honesta**: las filas de "unidades SAM" son techos
theóricos a 5 años — nadie captura 100M TVs ni 500M electrodomésticos en
ese plazo. Los números que mandan son los **totales del portfolio** (~250–300
TWh/año, §2 nota final), que ya descuenta solapes y usa penetraciones
realistas del modelo de escenarios (§6).

**Total coherente del portfolio BEDS** (suma de SAM realista sin
solapes): **~250–300 TWh/año evitados = ~120–140 Mt CO₂e/año** — coincide
con `docs/BEDS_MARKET_MODEL.md` §5. Los números se validan entre sí.

---

## 3. Ejemplos calculados paso a paso (para verificar a mano)

### Ejemplo 1 — Casino de 1,000 pantallas

```text
Pantallas:                    1,000
Ahorro por pantalla:          105W × 8h/día × 365 = 306 kWh/año
Total ahorrado:               306 × 1,000 = 306,000 kWh = 306 MWh/año
Costo energía ahorrado ($0.15): 306,000 × 0.15 = $45,900/año
CO₂ evitado:                  306,000 × 0.470 = 143,820 kg = 143.8 t/año
Precio BEDS:                  1,000 × $12.5/mes = $12,500/mes = $150,000/año
Payback para el casino:       $150,000 ÷ $45,900 = 3.3 años (solo luz)
                              + ahorro por vida útil del panel (~30% más vida)
                              → payback real < 2 años
```

### Ejemplo 2 — Heladera residencial

```text
Consumo heladera:             ~400 kWh/año (compresor cíclico)
Ahorro por duty-cycle opt:    400 × 10% = 40 kWh/año
CO₂ evitado:                  40 × 0.470 = 18.8 kg/año
A 10 años de vida útil:       188 kg CO₂e — equivalente a ~940 km en auto
Valor para el usuario:        ~$6/año de luz — el pitch NO es la plata,
                              es el reporte ESG familiar + gamificación
```

### Ejemplo 3 — Motor industrial mediano

```text
Consumo motor:                ~20,000 kWh/año (uso industrial típico)
Ahorro 10% (VFD + scheduling): 2,000 kWh/año
CO₂ evitado:                  2,000 × 0.470 = 940 kg = 0.94 t/año
Ahorro económico:             2,000 × $0.15 = $300/año (industria paga
                              tarifas mayores, ~$0.20-0.30 → $400-600)
Escala: 1,000 motores iguales = 940 t CO₂e/año = ~2,000 autos menos
```

### Ejemplo 4 — GPU de datacenter

```text
Consumo GPU AI:               ~10,000 kWh/año (aprox 1.1 kW promedio × 8760h)
Ahorro 10% workload shaping:  1,000 kWh/año
Datacenter de 10,000 GPUs:    10 GWh/año ahorrados = $1.5M USD/año
                              4,700 t CO₂e/año
Contexto: IEA proyecta datacenters en ~945 TWh para 2030 — si BEDS captura
          10% de eficiencia ahí = 94.5 TWh = el doble de toda la
          electricidad de Argentina
```

---

## 4. El factor de emisión cambia el valor del mismo kWh

| Región          | gCO₂/kWh | CO₂ de 306 kWh (1 pantalla casino) | Lectura                                                     |
| --------------- | -------- | ---------------------------------- | ----------------------------------------------------------- |
| Global promedio | 470      | 144 kg                             | Base de cálculo                                             |
| Asia            | 547      | 167 kg                             | El ahorro vale ~16% más en carbono                          |
| Medio Oriente   | 626      | 192 kg                             | ~33% más — pricing premium justificado                      |
| Norteamérica    | 360      | 110 kg                             | ~24% menos                                                  |
| Europa          | 284      | 87 kg                              | ~40% menos — pero energía más cara, el $ rinde más          |
| **LatAm**       | **248**  | **76 kg**                          | Menos carbono, MÁS ahorro $ si tarifa alta → pitch de costo |

**Implicación de pricing**: cobrar por dispositivo no por kWh — el cliente
paga por la _plataforma de evidencia_, no por la unidad de carbono. El
factor regional solo cambia el número que mostramos en el reporte ESG.

---

## 5. Revenue por vertical — escenarios completos

| Vertical                            | ARPU/dispositivo/mes   | Payback cliente típico | Mercado SAM unidades | ARR si 1% penetración | ARR si 5% penetración |
| ----------------------------------- | ---------------------- | ---------------------- | -------------------- | --------------------- | --------------------- |
| Pantallas comerciales (casino/DOOH) | $8–12.5                | <6 meses               | 3M                   | $288k                 | $1.44M                |
| Hotel/hospitalidad                  | $5–8                   | <8 meses               | 15M props            | $450k                 | $2.25M                |
| Electrodomésticos (smart plug)      | $2–4                   | 12–24 meses            | 500M                 | $120M                 | $600M                 |
| Motores industriales                | $5–15/activo           | 6–12 meses             | 50M                  | $30M                  | $150M                 |
| PCs/GPUs (prosumer+datacenter)      | $3–10                  | variable               | 100M                 | $36M                  | $180M                 |
| EVs/flotas                          | $5–15/vehículo         | 6–18 meses             | 50M                  | $30M                  | $150M                 |
| Alumbrado municipal                 | $1–3/punto o concesión | licitación             | 100M                 | $12M                  | $60M                  |
| Carbon API B2B (orgs)               | $200/org               | inmediato              | ~10k orgs            | $2.4M                 | $12M                  |

**Nota honesta sobre el 5%**: la columna "5% penetración" es el techo
teórico si BEDS se vuelve estándar — NO es el plan. El plan realista es
la columna intermedia del modelo de escenarios (§6).

---

## 6. Escenarios de portfolio completos (ARR)

| Escenario                         | Qué captura                                           | Dispositivos | ARR            | Confianza                          |
| --------------------------------- | ----------------------------------------------------- | ------------ | -------------- | ---------------------------------- |
| **A — Piloto** (año 1)            | 2–5 casinos/hoteles + early adopters                  | ~5,000       | **$300k–$1M**  | Alta (producto existe)             |
| **B — Verticales** (años 2–3)     | Casinos + hoteleras + primeros OEM electrodomésticos  | ~100,000     | **$3M–$8M**    | Media-alta                         |
| **C — Multi-vertical** (años 3–5) | + industrial edge + PCs + primeras flotas EV          | ~1M          | **$30M–$60M**  | Media                              |
| **D — Estándar** (años 5+)        | BEDS adoptado por manufacturers/CMS                   | 10M+         | **$300M–$1B+** | Baja-media (depende de ecosistema) |
| **E — Plataforma** (outlier)      | BEDS = capa de energía default + V2G + carbon trading | 50M+         | **$1B–$3B+**   | Especulativo                       |

---

## 7. Timeline de implementación (qué tiene que existir para cada número)

| Fase                              | Contenido                                                                             | Esfuerzo estimado               | Desbloquea                                         |
| --------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------- |
| **0 — Hecho** (2026-11-24)        | Backend pairing/sessions/commands/dedup/emission_factors + PWA `/tv` + fleet endpoint | —                               | Piloto casino posible YA                           |
| **1 — Billing + dashboard**       | SKU `tvScreenSaaS`, `/dashboard/tv-fleet`, facturación                                | ~2–4 semanas dev                | Primer revenue real                                |
| **2 — Agente nativo TV**          | App Tizen/webOS empaquetando la PWA (path más barato)                                 | ~4–8 semanas                    | Brillo real en flotas → ahorro medido, no estimado |
| **3 — Smart plugs**               | Integración Kasa/Tuya/SmartThings para watts medidos                                  | ~2–3 semanas                    | Electrodomésticos vertical + tier `measured`       |
| **4 — Energy endpoint genérico**  | `POST /api/v1/energy/session` + `energy_devices` table                                | ~1–2 semanas                    | Todo dispositivo no-TV usa el mismo contrato       |
| **5 — Gateway industrial**        | Bridge Modbus/BACnet/OPC-UA → endpoint                                                | ~4–8 semanas + hardware partner | Vertical motores                                   |
| **6 — Battery/BMS**               | Perfiles BMS + battery-health credit                                                  | ~8+ semanas + partner BMS       | Nuevo asset class                                  |
| **7 — Agentes nativos completos** | Android TV, tvOS, Roku + PC agent screen-time                                         | ~8–12 semanas                   | Cobertura total pantallas                          |
| **8 — V2G/demand response**       | Agregación chargers + EVs                                                             | ~trimestre+                     | Premio gordo ($17.9B mercado 2030)                 |

**Regla de oro del timeline**: cada fase desbloquea revenue del vertical
correspondiente — no construir Fase 8 antes de tener Fase 1–3 facturando.

---

## 8. Economía del filing (cuánto cuesta proteger esto)

| Acción                         | Costo estimado                          | Qué protege                                             |
| ------------------------------ | --------------------------------------- | ------------------------------------------------------- |
| Provisional US (BEDS-2026)     | ~$1,500–3,000 (attorney) o ~$75–300 DIY | Fecha de prioridad 12 meses para todo el protocolo      |
| Defensive publication (IP.com) | ~$0–500                                 | Fija fecha sin examen — para los 13 DEFENSIVE de C.3    |
| Continuación/non-provisional   | ~$10k–20k+                              | Si el provisional se valida comercialmente              |
| Trade secrets (T1–T10)         | $0                                      | Dataset, pesos, pricing, thresholds — nunca se publican |

**Recomendación de orden** (actualizada con C.3):

1. **BEDS-2026 provisional** — es el activo comercial más avanzado Y el de
   mayor mercado. Filing antes de cualquier anuncio público del estándar.
2. UDLP provisional (draft ya existe, deadline 2026-12-01).
3. BICC + Patent Forge + FactCheck (ya en E).
4. Defensive publications baratas para los 13 DEFENSIVE — una sola sesión
   de attorney ~$2–5k cubre varias.

---

## 9. Predicción honesta (escenarios, no promesas)

- **Lo que el predictor diría si lo entrenáramos con esto**: la variable
  con más impacto no es técnica — es **velocidad de pilotos cerrados**.
  Un casino que firma en Q1 2027 cambia el ARR del año 2 en ~$1M.
- **Mayor riesgo**: Samsung/LG copian el reporte ESG (ya tienen los
  datos). Nuestro foso es el protocolo abierto + MRV + multi-vendor —
  si nos demoran 18 meses en publicar el estándar, ellos lo absorben.
- **Mayor oportunidad**: electrodomésticos vía smart plugs es el único
  vertical con self-serve real (el usuario compra el plug, escanea QR,
  listo) — crece sin equipo de ventas enterprise.
- **El número que lo cambia todo**: si UN fabricante de electrodomésticos
  (Midea, Carrier, Haier) licencia la librería BEDS para firmware, el
  escenario D pasa de especulativo a plan — por eso el agente nativo
  (Fase D original) vale la pena acelerarlo.

---

## 10. Resumen ejecutivo — los 10 números

1. **~30,000 TWh** — electricidad global anual (IEA 2025)
2. **53%** — de esa energía pasa por sistemas motorizados (IEA EMSA9)
3. **~21,000M** — dispositivos IoT conectados hoy
4. **~250–300 TWh/año** — ahorro plausible BEDS a escala SAM
5. **~120–140 Mt CO₂e/año** — carbono evitado equivalente
6. **$300k–$1M ARR** — escenario piloto año 1 (realista, producto existe)
7. **$30M–$60M ARR** — escenario multi-vertical años 3–5
8. **$1B+ ARR** — solo si BEDS se vuelve estándar de facto
9. **~$1,500–3,000** — costo del provisional US que protege todo
10. **12 meses** — ventana antes de que el filing pierda prioridad si se
    publica el estándar antes
