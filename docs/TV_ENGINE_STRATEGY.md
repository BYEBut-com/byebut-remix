# BEDS-2026 — ByeBut Energy Efficiency Device Standard: estrategia de dominio

> Última revisión: 2026-11-24. Estado: programa activo.
> Este doc es la referencia estratégica del dominio "eficiencia energética de
> dispositivos". La verdad operativa de cada pieza vive en `docs/STATE.md` y en
> el código; este doc define el mercado, la competencia, la norma que queremos
> instalar y el orden de ejecución.

## 1. La tesis

ByeBut no compite en "apagar pantallas". Compite en ser **la capa de
inteligencia energética verificable para cualquier dispositivo con pantalla o
sin ella**: TVs, cartelería digital, kioscos, computadoras, electrodomésticos,
flotas de buildings, servidores, mineros, cargadores. La unidad de valor no es
el dimming — es el **registro verificable de energía evitada** que hoy nadie
produce a escala de dispositivo final.

Tres activos ya construidos que ningún competidor del espacio tiene juntos:

1. **Device fabric**: `devices_unified` + `deviceEnrollment` + device JWT +
   `deviceAgent` — registro, autenticación y heartbeat de dispositivos reales.
2. **Carbon MRV**: `emission_factors` con fuente/vigencia, `carbon_logs` con
   `dedup_key`, atestación SHA-256 + anclaje L1, ESRS E1, API B2B con metering
   (`docs/CARBON_DOMAIN.md`).
3. **Power doctrine interna**: `docs/POWER.md` — el Power Governor que duerme
   y despierta sidecars por demanda. La misma lógica, exportada al cliente.

El hueco de mercado: los fabricantes regalan eco-modes sin telemetría útil;
los EMS de buildings son caros y ciegos al dispositivo final; los vendedores
de carbono no miden nada. **Nadie convierte "actividad real del dispositivo"
en "crédito verificable" de punta a punta.**

## 2. Qué es BEDS-2026 (la norma que proponemos)

BEDS = **ByeBut Energy Device Standard**. Un protocolo abierto y mínimo que
cualquier dispositivo puede implementar para reportar telemetría energética y
recibir comandos de eficiencia:

- **Identidad**: pairing code `TV-XXXX` / QR → `POST /api/v1/smart-tv/init`,
  luego `POST /pair` con cuenta del usuario/org. Device queda en
  `devices_unified` (o tabla espejo) con `device_type`, `os_type`,
  `commercial_config`.
- **Telemetría**: `POST /api/v1/smart-tv/session` (hoy) → generalizar a
  `POST /api/v1/energy/session` con `{device_id, activity, duration_seconds,
watts_baseline?, watts_actual?, dedup_key, mode}`. Modos:
  `active | eco_dimmed | ambient | locked | sleep | off`.
- **Comandos**: `POST /:id/command` → cola en `smart_tv_commands` (luego
  `device_commands` genérica) + `GET /:id/poll-commands` para clientes sin
  WebSocket.
- **MRV**: cada sesión reporta `emission_factor{value, region, source,
methodology, scope}` (patrón ya implementado en `/api/co2/*`). Nada de
  factores hardcodeados.
- **Atribución**: todo evento lleva `dedup_key` idempotente; todo agregado es
  exportable a ESRS E1 y verificable por atestación L1.

La página `/tv` es hoy el **primer nodo BEDS** (PWA). El estándar se vuelve
norma cuando el mismo contrato corre en Android TV, Tizen, webOS, computadoras
con el device-agent, y appliances vía hubs.

### 2.1 BEDS no es un estándar de pantallas — es un protocolo de energía por dispositivo

El contrato BEDS (identidad + telemetría + comandos + MRV) es
**agnóstico al hardware**: el mismo `POST /energy/session` recibe un JSON
idéntico venga de una PWA, una app Tizen, un BMS de batería o una ECU de
auto. Lo que cambia por capa es el **perfil de transporte** y quién produce
la telemetría:

| Capa           | Agente                                             | Perfil de transporte  | Tier de evidencia                               |
| -------------- | -------------------------------------------------- | --------------------- | ----------------------------------------------- |
| App/OS         | PWA `/tv`, app Tizen/webOS, device-agent Windows   | HTTPS                 | `estimated_spec` → `measured_agent_reported`    |
| API de tercero | Polling a Kasa/Tuya/SmartThings                    | HTTPS (pull)          | `measured` (watts reales del plug/API)          |
| Firmware OEM   | Librería BEDS compilada en firmware del fabricante | HTTPS/MQTT            | `measured_agent_reported` nativo                |
| Gateway edge   | Bridge Modbus/BACnet/OPC-UA → endpoint             | MQTT/HTTPS            | `measured` por activo                           |
| Vehicular      | Bridge OBD-II/UDS/CAN → endpoint                   | MQTT/HTTPS            | `measured` (no tocar funciones safety-critical) |
| IoT urbano     | Sensores LoRaWAN/NB-IoT (dormancia años)           | LoRaWAN→gateway→HTTPS | `measured` sparse                               |

### 2.2 Verticales de hardware fuera de pantallas (expansión de dominio)

- **Baterías de litio / BMS**: la eficiencia no es solo kWh — es **vida útil**
  (SoH, ciclos, DoD, térmica). BEDS reporta telemetría del BMS y recibe
  comandos de eficiencia (limitar corriente de carga, evitar ciclos
  profundos, pre-acondicionado térmico). Monetización nueva que nadie ofrece:
  **kWh ahorrados + años de vida extendidos + carbono evitado de fabricación
  (Scope 3 embebido)** — "crédito por batería que dura más".
- **Automotriz**: telemetría de flotas (eficiencia de conducción, carga,
  regen), salud de flota para seguros/factoring, y a futuro **V2G**
  (vehicle-to-grid: el auto como batería que responde a la red — el premio
  gordo de demand response). Límite duro: nunca funciones safety-critical
  (frenos, dirección) — ISO 26262 nos relega a capa de telemetría/eficiencia
  no crítica. Competidores (Samsara, Geotab) venden tracking, no MRV.
- **Industrial**: motores eléctricos ≈ 40% de la electricidad industrial
  (IEA). Los BEMS miden por edificio, ciegos por equipo. Gateways edge
  (Modbus/BACnet/OPC-UA) → cada motor/bomba/compresor reporta su propia
  sesión. El ahorro se atribuye por activo, no por factura.
- **Ciudad / IoT masivo**: luminarias viales (mayor consumo municipal),
  cargadores EV, sensores de tránsito, smart poles — dispositivos que
  despiertan, reportan por LoRaWAN/NB-IoT y duermen. Es el mismo modelo del
  Power Governor interno (`docs/POWER.md`) exportado a escala urbana.
- **Cómputo por componente (GPU/CPU/ATX)**: el device-agent de Windows ya
  existe — se extiende a atribución por componente: `nvidia-smi`/NVML para
  GPU, RAPL/Intel powercap para CPU, smart plug por fuente ATX para el
  resto. GPUs de IA son el nuevo motor de consumo eléctrico (los datacenters
  de training ya superan a muchos países en kWh) — nadie certifica eficiencia
  por GPU. Competidores de monitoreo (HWiNFO, NZXT CAM) son read-only y sin
  MRV.
- **Electrodomésticos térmicos**: calefones, termotanques, heladeras
  (compresor por duty-cycle), aires acondicionados, calefactores — en LatAm
  los resistivos son la carga térmica dominante del hogar. Dos vías: smart
  plug → watts **medidos** reales; o API del fabricante (Midea, Carrier,
  thermostat ecosystems). La eficiencia acá es de **setpoint y duty cycle**,
  no de brillo: precalentar con tarifa valle, límite de setpoint, defrost
  inteligente. Domótica unificada (SmartThings/Home Assistant como canal de
  comandos) en vez de app por marca.
- **Generación (renovables y lo que venga)**: el estándar NO se llama
  "renovable" — se llama **eficiencia**. Un panel solar, un generador o la
  red eléctrica reportan igual: lo que cambia es el signo del balance y el
  `emission_factor` (grid vs solar vs generador). La misma sesión sirve
  para consumo, generación y storage (BESS) — el libro mayor cierra el
  balance energético completo del sitio, no solo el consumo.

**Naming**: BEDS = _efficiency_, no _renewable_. La capa mide kWh evitados
fuente-agnósticamente; la descarbonización emerge del `emission_factor`
regional ya implementado (`emission_factors`: EMBER/IEA por región).

**Regla de honestidad para hardware**: en automotriz e industrial nunca
intervenir sistemas safety-critical ni instrumented; BEDS es capa de
telemetría y eficiencia no crítica. En baterías, los comandos de carga van
acotados por los límites que el propio BMS declara.

## 3. Mapa competitivo (investigado 2026-11-24)

### Arena A — Eco-modes del fabricante (gratis, sin telemetría)

| Player                                     | Qué hace                                        | Precio            | Debilidad                                                                         |
| ------------------------------------------ | ----------------------------------------------- | ----------------- | --------------------------------------------------------------------------------- |
| Samsung AI Energy Mode                     | −12% consumo, sensores, reportes en SmartThings | Gratis (built-in) | Solo Samsung, sin créditos, sin API abierta de eficiencia, datos quedan en su app |
| LG Energy Saving Step / OLED care          | Brightness caps, auto power save                | Gratis            | Igual: vendor-locked, sin MRV                                                     |
| Sony Eco Dashboard                         | Power monitoring + auto brightness              | Gratis            | Solo Bravia                                                                       |
| Google Digital Wellbeing / Android battery | Screen time, adaptive brightness                | Gratis            | Sin dimensión energética/carbono                                                  |
| Apple Screen Time / Low Power Mode         | Límites + ahorro                                | Gratis            | Cerrado, sin telemetría exportable                                                |

**Conclusión**: el dimming ya es commodity y gratis. Nadie de esta arena
produce evidencia verificable ni monetiza el ahorro.

### Arena B — Building Energy Management Systems (BEMS)

| Player                                                                | Precio              | Fortalezas                           | Debilidad vs ByeBut                                             |
| --------------------------------------------------------------------- | ------------------- | ------------------------------------ | --------------------------------------------------------------- |
| Johnson Controls OpenBlue                                             | ~$0.06–0.12/ft²/año | Portafolios grandes, fault detection | Caro, enterprise-sales, ciego al dispositivo final              |
| Siemens Building X / EcoStruxure                                      | ~$0.04/ft²/mes      | Analytics cloud, escala              | Idem; foco HVAC, no pantallas/endpoints                         |
| Honeywell Forge                                                       | ~$0.05/ft²/año      | Portfolio + automatización           | Idem                                                            |
| Schneider Electric                                                    | Quote               | Hardware+software+controles          | Vendor lock-in físico                                           |
| Cloud challengers: BrainBox AI, Verdigris, Facilio, BuildingIQ, Lucid | Quote / por punto   | Se instalan sobre equipos existentes | No miden dispositivos finales; no carbon credits; pricing opaco |

**Tamaño de mercado BEMS**: USD 16.2B (2025) → 32.8B (2035), CAGR 7%.
Top-5 concentran 40% — mercado disputable por un entrante con modelo
diferente (por dispositivo, no por ft²).

### Arena C — Grid-interactive / demand response

| Player                                   | Qué hace                                                             | Debilidad                                                        |
| ---------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Enel X, Virtual Peaker, Leap, OhmConnect | Agregan carga de buildings para responder a la red, pagan al cliente | Solo buildings grandes, APIs de utility, sin capa de dispositivo |
| Mercado grid-interactive software        | USD 2.06B (2025) → 3.6B (2031), CAGR 9.7%                            | La IEA proyecta buildings = 46% del peak DR a 2035               |

### Arena D — Carbono / ESG / MRV

| Player                              | Qué hace                                | Debilidad                                                                      |
| ----------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------ |
| Sweep, Persefoni, Watershed, Plan A | Inventarios corporativos, reportes CSRD | Todo Scope 1/2/3 estimado por spend/factores — **ninguno mide el dispositivo** |
| Verra VCS / Gold Standard           | Estándares de créditos                  | No son software de medición                                                    |
| ClimateTrade, Puro.earth            | Marketplaces de créditos                | Intermediarios, no MRV                                                         |

**Conclusión**: el MRV de ByeBut (`emission_factors` + dedup + atestación L1 +
ESRS E1 + API con metering) ya es más profundo que el de los players de
carbono en la dimensión "device-level" — ellos no tienen device fabric.

### Arena E — Digital Signage CMS (donde vive la flota comercial)

| Player                               | USD/pantalla/mes             | Nota                                                                  |
| ------------------------------------ | ---------------------------- | --------------------------------------------------------------------- |
| DigitalSignage.com                   | $3                           | Más barato, features de casino (dayparting, jackpot feeds, audit log) |
| Xibo                                 | $0 self-hosted / $4.90 cloud | Open source                                                           |
| Yodeck                               | $8                           |                                                                       |
| OptiSigns                            | $10                          |                                                                       |
| NoviSign                             | $14                          |                                                                       |
| ScreenCloud                          | $20+                         | Enterprise                                                            |
| Samsung MagicINFO / LG webOS Signage | Bundled                      | Vendor lock                                                           |

**Conclusión**: el signage CMS es commodity por pantalla. ByeBut no debe
pelear por "mejor CMS" — debe ser **la capa de eficiencia + evidencia que se
monta encima de cualquier CMS** (o reemplaza la necesidad de medir energía).

### Síntesis competitiva

Nadie ocupa la intersección: **device-level telemetry + verificación
criptográfica + créditos/reportes ESG + precio por dispositivo + abierto
multi-vendor**. Los 4 gigantes de BEMS no bajan al dispositivo; los eco-modes
de fábrica no verifican ni monetizan; los players de carbono no miden.
Esa intersección es BEDS-2026.

### Arena F — Bienestar digital / salud visual (la capa que faltaba)

El usuario definió el segundo pilar: **bienestar ocular y digital**, no solo
energía. Acá el competidor real es otro:

| Player                                 | Qué hace                                 | Precio             | Debilidad vs ByeBut                                     |
| -------------------------------------- | ---------------------------------------- | ------------------ | ------------------------------------------------------- |
| Qustodio, Bark, Net Nanny              | Screen time, filtrado, reportes a padres | ~$5–15/familia/mes | Solo Hogar, sin energía/carbono, sin flotas comerciales |
| Apple Screen Time / Google Family Link | Límites nativos                          | Gratis             | Cerrados, un solo ecosistema                            |
| f.lux / Iris / apps de luz azul        | Filtro warm light por horario            | Gratis–barato      | Solo pantalla local, sin reglas familiares ni evidencia |
| Ergonomía/apps 20-20-20                | Recordatorios de descanso visual         | Gratis             | Sin telemetría ni integración familiar                  |

**La jugada BEDS**: el mismo device fabric + rules engine (`curfew.ts`,
`deviceRules.ts`) + commands que gobierna energía también gobierna
bienestar: presupuestos de screen-time por hijo, pausas 20-20-20, atenuación
warm después de X horas, lockdown por horario — todo reportado con la misma
trazabilidad. **Qustodio te dice cuánto tiempo usó el chico; BEDS te dice
cuánto CO₂ evitó, cuántos minutos de descanso visual cumplió y te lo
certifica.** Nadie en el mercado une ambas dimensiones.

## 4. Diferenciadores que hay que construir (lo que los demás tienen y nosotros no)

1. **Control real de brillo/standby** — hoy el "eco-dimming" del `/tv` es CSS.
   Hace falta el agente por plataforma (Fase TV-OS abajo) y, para
   electrodomésticos, hubs IR/RF o APIs de fabricante (TP-Link Kasa, Tuya,
   SmartThings).
2. **Detección de presencia real** — los TVs Samsung usan sensor de movimiento;
   nuestro PWA puede usar camera/motion API del browser solo con permiso —
   documentar límites honestos.
3. **Schedules/rules engine** — curfew y reglas por dispositivo ya existen
   parcialmente (`curfew.ts`, `deviceRules.ts`); unificar bajo BEDS.
4. **Ahorro medido, no estimado** — la vara de los BEMS es "10–20% reportado".
   Nosotros podemos mostrar kWh **medidos por dispositivo** cuando el agente
   reporta watts reales (smart plugs, APIs) y estimado con provenance cuando
   no — siempre etiquetado.
5. **Gamificación/eco-points** — ya existe; extender rachas por dispositivo.

## 5. Monetización (todas las vías, ordenadas por cercanía)

| #   | Modelo                                                         | Precio ancla                                                                   | Estado                                                         |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| 1   | SaaS por pantalla/dispositivo (casinos, hoteles, DOOH, retail) | $3–12.5/pantalla/mes según industria (ya modelado en `calculateCommercialROI`) | Backend listo, falta billing + dashboard fleet                 |
| 2   | Gain-share sobre ahorro de energía                             | 30–50% del ahorro del cliente                                                  | Modelo calculado; requiere medidores reales para ser honesto   |
| 3   | Add-on Carbon API a orgs                                       | USD 200/mes + overage (SKU `apiAccess` ya existe)                              | **Ya vendible** — extender endpoints a energía de dispositivos |
| 4   | Eco-points → offsets → marketplace                             | Comisión por retiro                                                            | Pipeline existe, falta volumen                                 |
| 5   | OEM/license por dispositivo (gaming boards, signage hardware)  | ~$35/licencia                                                                  | Modelo existe en ROI service                                   |
| 6   | Demand-response aggregation futura                             | $/kW curtado                                                                   | Fase tardía; requiere sensores de grid                         |
| 7   | White-label BEDS para manufacturers                            | Licencia anual                                                                 | Post-producto                                                  |

## 6. Roadmap por fases

**Fase A — Fundación (esta iteración)**:

- Fix `smart_tv_commands` schema (command/payload faltantes — endpoint roto).
- `/tv` agente PWA: polling de comandos, curfew real, beacon, QR, pairing UX.
- `recordTvSession` con `emission_factors` + `dedup_key` + provenance.
- Endpoint fleet por org + stats por TV.
- `docs/TV_ENGINE_STRATEGY.md` → este doc.

**Fase B — BEDS genérico**:

- Generalizar `smart_tv_*` a `energy_devices`/`device_commands` (o vistas
  compatibles) para que TODO dispositivo use el mismo contrato (§2.1).
- `POST /api/v1/energy/session` canónico con watts opcionales.
- Device-agent (ya existe para Windows) reportando `screen_off`/`low_brightness`
  vía `carbon-log` → mismo ledger que TVs.
- Perfiles de transporte: MQTT para IoT, gateway edge Modbus/BACnet/OPC-UA
  para industrial, bridge OBD-II/CAN para automotriz (§2.2).

**Fase C — Verticales**:

- Hogar: pairing + curfew + screen-time + carbon credits familiar.
- Flotas comerciales: dashboard `/dashboard/tv-fleet`, billing SKU
  `tvScreenSaaS`, gain-share honesto con medidores.
- Carbono B2B: org reporting incluye dispositivos; API pública energy.

**Fase D — Agentes nativos** (decisión de packaging pendiente):

- Tizen web app (path más barato: empaquetar la PWA), webOS, Android TV,
  tvOS/Roku. APIs de brillo real por plataforma.
- Hubs IR/RF para electrodomésticos (fase posterior a TV).

**Fase E — Grid/Demand response**: solo cuando haya densidad de dispositivos
medidos; es el premio gordo (USD 3.6B para 2031) pero requiere utility
partnerships.

## 7. Reglas de honestidad (heredadas de CARBON_DOMAIN.md)

1. Estimado vs medido siempre etiquetado: `methodology: 'estimated'` vs
   `'measured'`; watts reportados por hardware = medido.
2. Nada de "certificado ISO" — atestaciones propias van con
   `accredited:false` hasta verificador externo.
3. El ahorro de pantalla del demo (`160W→55W`) es **spec del protocolo**, no
   medición — la UI ya lo dice; mantenerlo.
4. Créditos siempre `pending` hasta atestación; `dedup_key` obligatorio en
   telemetría nueva.
5. No prometer dimming físico sin agente: el CSS brightness del PWA es
   demostración de UX, no control del panel.

## 8. Cómo se gana

1. **Ser la norma**: publicar el contrato BEDS (este doc + OpenAPI) antes que
   el producto — los device-makers y CMS integran contra el estándar.
2. **Empezar por el nicho con más liquidity**: casinos/hoteles/DOOH pagan
   $8–12.5/pantalla/mes por ahorro medido + evidencia ESG (CSRD les exige
   Scope 2 reportado — nosotros lo generamos por dispositivo).
3. **El flywheel**: cada dispositivo reporta → más datos → mejores factores →
   créditos más creíbles → más orgs → más dispositivos.
4. **Decir la verdad incómoda**: competimos contra features gratis de
   Samsung/LG — ganamos en evidencia, multi-vendor y monetización del ahorro,
   no en el dimming.

## 9. Anexo numérico — modelo de ingresos y CO₂ (estimaciones, no promesas)

> Todos los números de abajo son un **modelo con supuestos explícitos** —
> TAM/SAM/SOM de análisis, NO proyecciones garantizadas. La honestidad es la
> marca: cada supuesto está declarado para poder discutirlo.

### 9.1 Economía por dispositivo

| Vertical                    | ARPU/mes | ARPU/año | Supuesto                                                                  |
| --------------------------- | -------- | -------- | ------------------------------------------------------------------------- |
| Casino/comercial premium    | $12.5    | $150     | Precio ya modelado en `calculateCommercialROI`, tier casino               |
| DOOH / signage estándar     | $8       | $96      | Competitivo vs Yodeck $8 / por debajo de ScreenCloud $20                  |
| Hotel / retail              | $3.5–8   | $42–96   | Volumen, ticket menor                                                     |
| Familia (bienestar+energía) | $0–3     | $0–36    | Freemium→paid; el valor principal es retención/ecosystem, no ARPU directo |
| Org Carbon API add-on       | $200/org | $2,400   | SKU `apiAccess` ya existente                                              |

### 9.2 Energía y CO₂ por dispositivo (física, no marketing)

- Pantalla 55–65" 4K: ~150W activo, ~55W eco-dimmed → **delta 95–105W**.
- Casino: 8h idle/día → 0.105kW × 8h × 365 = **306 kWh/año/pantalla** →
  ×0.42 kg CO₂e/kWh ≈ **128 kg CO₂e/año/pantalla** (~0.13 t).
- Residencial: 4h idle/día → ~64 kg CO₂e/año/TV.
- **1M pantallas comerciales ≈ 128 kt CO₂e/año — la cifra de "kilotones" es
  real a escala de flota industrial, no de garage.**
- Ahorro económico del cliente (casino, tarifa $0.18/kWh): ~$55/año luz +
  ~$125/año capex por vida útil extendida ≈ **$180/año/pantalla de beneficio
  directo**, contra $150/año de cuota ByeBut → ROI positivo para el cliente
  incluso antes de contar evidencia ESG.

### 9.3 TAM / SAM / SOM (escenarios, no forecasts)

| Capa                                         | Tamaño                                                      | Supuesto                                            |
| -------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------- |
| **TAM** pantallas comerciales direccionables | ~40–50M displays (DOOH + signage + casino + hotel + retail) | Estimaciones industria CMS/DOOH                     |
| **TAM** hogares con TV smart                 | ~300–400M hogares                                           | Installed base global smart TV                      |
| **SAM** alcanzable self-serve/PWA 5 años     | 5–10M pantallas comerciales + nicho familiar                | Conversión agresiva pero posible con agente PWA     |
| **SOM realista 3–5 años**                    | 50k–250k pantallas pagas                                    | Ventas enterprise consultivas, no self-serve masivo |

### 9.4 ARR por escenario (comercial solamente, sin hogar ni API)

| Escenario                         | Pantallas | Precio medio | ARR              |
| --------------------------------- | --------- | ------------ | ---------------- |
| Piloto (año 1)                    | 500–2,000 | $8–12.5      | **$48k–$300k**   |
| Tracción (años 2–3)               | 10k–50k   | $8           | **$0.96M–$4.8M** |
| Escala (años 4–5)                 | 100k–250k | $8           | **$9.6M–$24M**   |
| Éxito de estándar (BEDS adoptado) | 1M+       | $8           | **$96M+**        |

### 9.5 La respuesta honesta a "cuánto podemos sacar"

- **Corto plazo (12 meses)**: $50k–$500k ARR — depende de cerrar 2–5 casinos/
  cadenas hoteleras piloto. El producto ya existe; falta billing + fleet
  dashboard + caso de éxito medido.
- **Mediano plazo (3 años)**: $1M–$10M ARR es alcanzable si el vertical
  comercial aterriza; es el rango donde el negocio es real pero no
  "ultra millonario" todavía.
- **"Ultra mega millonario" ($100M+ ARR)**: solo si BEDS-2026 se convierte en
  norma adoptada por manufacturers/CMS (Fase E: white-label + demand
  response). Eso es un outcome de ecosistema, no de producto — requiere el
  estándar publicado, agentes nativos y partnerships. Es el mismo camino que
  Stripe tardó años en recorrer.
- **CO₂**: 10k pantallas = ~1.3 kt/año; 250k = ~32 kt/año; 1M = ~128 kt/año.
  Los créditos voluntarios a ~$5–15/t valen $0.6M–$1.9M anuales a escala
  250k pantallas — ingreso complementario, no el core.
- **Bienestar digital**: no se monetiza por pantalla sino como feature de
  retención familiar y argumento de venta a colegios/clínicas (screen-time
  pediátrico ya es vertical de salud — se enchufa con `school` y `healthcare`).

### 9.6 Qué falta para que los números sean reales (checklist)

1. Billing `tvScreenSaaS` + fleet dashboard (Fase C).
2. Agente nativo Tizen/webOS/Android TV con brillo real (Fase D).
3. Medidores reales (smart plugs / APIs de fabricante) para pasar de
   `estimated_spec` a `measured_agent_reported` — la vara de los BEMS.
4. 1 caso de éxito medido publicado (casino o cadena hotel) con kWh reales.
5. Defensive publication o filing provisional de BEDS (IP-V4-231) — el
   registro interno ya está en `docs/IP_REGISTRY_V4.md`.
