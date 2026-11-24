# BEDS-2026 — Modelo numérico de mercado y predicción

> Estado: modelo de análisis con supuestos explícitos. NO son proyecciones
> garantizadas — son escenarios discutibles. Cada supuesto está declarado
> para poder pelearlo con datos. Fuentes: IEA, Ember, IRENA, IoT Analytics,
> Statista/GSMA, Place Exchange/OAAA, EU Ecodesign (compiladas 2026-11-24
> por subagentes de investigación).

## 1. El mercado en una frase

La electricidad global es ~30,000–30,400 TWh/año (IEA STEPS 2025) y crece a
~37,800 TWh para 2035. BEDS apunta a la fracción de esa energía que pasa
por **dispositivos finales identificables** — y la IEA ya midió que el
vector más grande no son las pantallas: son los **motor systems**.

## 2. Datos duros del installed base (unidades en uso, 2025–2026)

| Vertical                                                  | Unidades                                   | Confianza  | Fuente                         |
| --------------------------------------------------------- | ------------------------------------------ | ---------- | ------------------------------ |
| Smart TVs / CTV                                           | ~2,650M (activos conectados ~1,100M)       | Media-alta | Rethink TV, Dataxis            |
| Pantallas comerciales direccionales (DOOH/signage/casino) | ~2–3M                                      | Media      | Place Exchange, JCDecaux, OAAA |
| Smartphones                                               | ~7,300M suscripciones (~4,700M devices)    | Alta       | GSMA/Statista                  |
| PCs/laptops/workstations                                  | ~1,500–1,600M                              | Media-alta | IDC/Gartner                    |
| GPUs discretas (PC)                                       | ~350–400M                                  | Media      | Jon Peddie Research            |
| GPUs datacenter (aceleradores AI)                         | >10M unidades/año despachadas              | Media      | Epoch AI/NVIDIA                |
| Heladeras (domésticas + comercial frío)                   | ~2,200M + ~120M                            | Alta       | UNEP/IIR 2025                  |
| Aires acondicionados                                      | ~2,400–2,500M                              | Alta       | IEA Cooling                    |
| Calderas/calefacción                                      | ~200M                                      | Media-alta | BSRIA                          |
| Termotanques/calefones                                    | ~300–500M (dato flojo)                     | Baja-media | BSRIA/extrapolación            |
| Lavarropas                                                | ~1,200–1,500M (extrapolado)                | Baja-media | BigEE/JRC                      |
| EVs (autos)                                               | ~76M                                       | Alta       | IEA Global EV Outlook          |
| 2/3 ruedas eléctricos                                     | ~60–70M                                    | Media-alta | IEA GEO 2026                   |
| E-bikes                                                   | ~150–280M                                  | Media      | Drawdown/ITDP                  |
| Packs Li-ion acumulados                                   | ~6–8 TWh (EVs ~4–5, grid ~1, resto)        | Media-alta | IEA GER 2026                   |
| Cargadores EV (públicos + home)                           | ~50M                                       | Alta       | IEA GEO 2026                   |
| Motores eléctricos (stock global)                         | ~2,230M (~230M medianos = 68% del consumo) | Media      | EU Ecodesign/ABB               |
| Alumbrado público                                         | ~320M puntos                               | Media-alta | Arthur D. Little/UNEP          |
| Smart poles                                               | ~10M                                       | Media      | EU Smart Cities                |
| Dispositivos IoT conectados (total)                       | ~21,000M                                   | Alta       | IoT Analytics 2025             |

**Regla anti doble-conteo**: los 21B IoT excluyen móviles/PCs; los packs de
batería se solapan con EVs/e-bikes (un pack = un dispositivo BMS, no dos
líneas de revenue).

## 3. Dónde está la energía (IEA, datos 2023–2025)

| Sector         | % demanda eléctrica | TWh aprox.     | Qué domina                                                                       |
| -------------- | ------------------- | -------------- | -------------------------------------------------------------------------------- |
| Industrial     | 42%                 | ~12,700        | **Motor systems = 53% de TODA la electricidad global** (72% dentro de industria) |
| Residencial    | 27%                 | ~8,100         | HVAC + agua caliente + refrigeración                                             |
| Comercial      | 20%                 | ~6,000         | Iluminación, HVAC, equipamiento                                                  |
| Datacenters/IA | ~1.5% → ~3% 2030    | 415 → ~945 TWh | GPUs/accelerators                                                                |
| Carga EV       | ~0.7% → ~4% 2030    | 180 → ~780 TWh | Baterías + chargers                                                              |

**El dato que reordena la estrategia**: la IEA (EMSA9, 2025) midió que los
sistemas motorizados consumen **13,462 TWh — el 53% de toda la electricidad
global**. Pantallas y TVs son el nicho de entrada comercial; el TAM energético
real es industrial + térmico residencial + compute.

## 4. Intensidad de carbono por región (Ember 2025, gCO₂/kWh)

| Región           | gCO₂/kWh | vs global (~470) |
| ---------------- | -------- | ---------------- |
| Global           | ~460–480 | 1.0x             |
| Asia             | 547      | 1.17x            |
| Africa           | 521      | 1.11x            |
| Medio Oriente    | 626      | 1.33x            |
| Europa (UE ~211) | 284      | 0.60x            |
| Norteamérica     | 360      | 0.77x            |
| **LatAm-Caribe** | **248**  | **0.53x**        |

Implicación de pricing: el mismo kWh ahorrado vale ~2x más en carbono en
Asia/Medio Oriente que en Europa. El tier de precio BEDS puede variar por
factor de emisión regional — el que más contamina paga más por el mismo
ahorro (y lo reporta como Scope 2 reducido).

## 5. Modelo de ahorro por vertical (supuestos explícitos)

| Vertical                                  | Unidades SAM | Ahorro/día por unidad     | Ahorro anual total | CO₂ evitado (factor global) |
| ----------------------------------------- | ------------ | ------------------------- | ------------------ | --------------------------- |
| TVs/screens comercial                     | 3M           | ~0.3 kWh (casino dimming) | ~330 GWh           | ~155 kt                     |
| TVs residenciales                         | 500M SAM     | ~0.1 kWh                  | ~18 TWh            | ~8.5 Mt                     |
| Electrodomésticos térmicos (fridge+AC+WH) | 500M         | ~0.5 kWh                  | ~91 TWh            | ~43 Mt                      |
| Motores industriales medianos             | 50M          | ~5 kWh                    | ~91 TWh            | ~43 Mt                      |
| PCs + GPUs (incl. datacenter)             | 100M SAM     | ~0.3 kWh                  | ~11 TWh            | ~5 Mt                       |
| EVs + micromovilidad (eficiencia+V2G)     | 50M          | ~2 kWh                    | ~36 TWh            | ~17 Mt                      |
| Alumbrado público                         | 100M         | ~0.1 kWh                  | ~3.7 TWh           | ~1.7 Mt                     |

**Total SAM energético plausible (suma conservadora, sin solapes)**:
~250–300 TWh/año evitables = **~120–140 Mt CO₂e/año** si el factor es
~470g/kWh; ~65–75 Mt si LatAm/Europa. Es el orden de magnitud del
"kilotones" que el usuario intuía: correcto, pero la palanca grande no son
las pantallas — son motores y térmico.

## 6. Modelo de revenue (3 escenarios, ARPU por dispositivo/mes)

| Escenario                | Dispositivos pagos | ARPU medio     | ARR       | Notas                              |
| ------------------------ | ------------------ | -------------- | --------- | ---------------------------------- |
| Piloto comercial         | 5,000              | $10            | $600k     | 2–3 casinos/cadenas hoteleras      |
| Tracción vertical        | 100,000            | $6             | $7.2M     | Flotas + electrodomésticos premium |
| Escala multi-vertical    | 1M                 | $4             | $48M      | SaaS self-serve + API B2B          |
| Plataforma estandarizada | 10M+               | $3 + licensing | $360M–$1B | BEDS adoptado por OEMs/CMS         |
| Límite superior teórico  | 100M               | $3             | $3.6B     | Requiere estándar de facto         |

**Revenue no-SaaS que se suma**:

- Carbon API B2B ya vendible: $200/org/mes (SKU `apiAccess` existe).
- Gain-share 30–50% del ahorro del cliente en verticales medidos.
- Battery-health credit: nuevo asset class, nadie lo vende hoy.
- V2G aggregation: mercado proyectado $17.9B USD para 2030 (BCC/GVR).
- White-label BEDS para manufacturers: licencia anual por volumen.

## 7. Predicción de adopción (curvas honestas)

- **Año 1**: vertical comercial (casinos/hoteles/DOOH) — ciclo de venta
  corto, dolor de costos visible, $600k–$2M ARR. Probabilidad alta de
  cerrar pilotos porque el producto ya existe.
- **Años 2–3**: electrodomésticos térmicos vía smart plugs + OEMs que
  licencian la librería BEDS. La batería es el wedge: "tu batería dura más"
  es un argumento de venta al consumidor final que el ahorro de luz no es.
- **Años 3–5**: industrial vía gateways edge + municipal (streetlights) vía
  concesiones. Ahí el ticket es enterprise y el ciclo de venta es 12–18
  meses — planificar pipeline con 8+ quarters de anticipación.
- **Año 5+**: si BEDS se publica como estándar abierto antes que el producto
  madure, los device-makers lo integran por free-rider benefit (les damos
  telemetría ESG gratis) y nosotros cobramos por MRV + comandos + reporting.

## 8. Dónde se puede disruptir (innovaciones que nadie tiene)

1. **Primer MRV a nivel dispositivo final** — todos miden edificios o
   inventarios estimados; nadie certifica "este televisor evitó 128 kg
   CO₂e este año" con dedup + provenance.
2. **Battery-life credit** — extender vida útil de packs como activo de
   carbono (Scope 3 embebido evitado). Asset class nuevo.
3. **Efficiency passport por dispositivo** — cada aparato tiene un
   historial verificable de eficiencia → revaloriza el used market
   (un TV con 5 años de BEDS vale más usado). Nadie hizo esto.
4. **V2G aggregation layer** — los 50M chargers + EVs son baterías
   distribuidas; BEDS ya tiene la identidad + telemetría + comandos que
   demand-response necesita.
5. **GPU efficiency certificates** — los datacenters de IA necesitan
   reportar eficiencia energética por workload para sus clientes ESG;
   BEDS es el único que mide por GPU real, no por PUE del edificio.
6. **Municipal streetlight concession** — 320M puntos de luz, conversión
   LED+smart marginal; el modelo es licitación, no SaaS.

## 9. Riesgos y honestidad

- **Eficiencia vs renovables**: nuestro ahorro es % del consumo; si el grid
  se descarboniza, el CO₂ evitado baja aunque el kWh ahorrado sea igual.
  El valor migra de "carbono" a "costo + confiabilidad de red" — hay que
  modelar ambos revenue streams.
- **Adoption gap**: IEA confirma que ~90% del gasto en eficiencia está en
  China + economías avanzadas. LatAm tiene grids más limpios (248 g) →
  menos carbono evitado por kWh, pero más costo evitado si la tarifa es
  alta. El pitch cambia por región.
- **Datos flojos**: stock de termotanques, e-scooters totales, installed
  base de smart speakers — marcados como baja confianza arriba.
- **No somos utility**: nunca controlamos la red; demand response es
  agregación de dispositivos voluntarios, no dispatch de grid.
