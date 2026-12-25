> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Análisis del Modelo de Miners - 2026-10-29

**Propósito**: Analizar el modelo actual de NFT miners de carbono y proponer mejoras para escalado de hashrate infinito, eficiencia basada en watts, y ROI porcentual anual.

---

## 📊 ANÁLISIS DEL ESTADO ACTUAL

### 1. Tipos de Miners Existentes (carbonCalculator.ts)

| Tipo       | Precio | Hashrate (TH) | Yield Diario (kg CO₂) | ROI Días (Hardcodeado) |
| ---------- | ------ | ------------- | --------------------- | ---------------------- |
| Basic      | $15    | 1.0 TH        | 0.05 kg (50g)         | 30 días                |
| Premium    | $60    | 5.0 TH        | 0.3 kg (300g)         | 25 días                |
| Enterprise | $200   | 20.0 TH       | 1.5 kg                | 20 días                |

### 2. Verificación de Realidad Matemática

**Precio del Carbono**: $0.05/kg (tasa conservadora de mercado)

**Premium Miner ($60)**:

- Yield diario: 0.3 kg × $0.05/kg = $0.015/día
- Días para recuperar: $60 / $0.015 = 4,000 días = **10.9 años**
- **ROI declarado**: 25 días ❌ (IMPOSIBLE)
- **ROI real**: 10.9 años ⚠️

**Enterprise Miner ($200)**:

- Yield diario: 1.5 kg × $0.05/kg = $0.075/día
- Días para recuperar: $200 / $0.075 = 2,667 días = **7.3 años**
- **ROI declarado**: 20 días ❌ (IMPOSIBLE)
- **ROI real**: 7.3 años ⚠️

### 3. Tasas de Yield del Smart Contract (ByeButCarbonNFT.sol)

```solidity
// Tasas de yield por rareza (basis points por día por co2Gram)
yieldRateBps["Starter"] = 1;      // 0.01% por día por gramo
yieldRateBps["Standard"] = 3;    // 0.03% por día por gramo
yieldRateBps["Premium"] = 7;     // 0.07% por día por gramo
yieldRateBps["Genesis"] = 15;    // 0.15% por día por gramo
```

**Fórmula**: `dailyYield = (co2Grams * yieldRateBps) / 10_000`

**Ejemplo**: Premium con 300g (0.3 kg) CO₂

- Yield diario = (300g * 7) / 10,000 = 0.21g CO₂/día
- Esto es **7x menos** que carbonCalculator.ts (0.3 kg = 300g)

**INCONSISTENCIA CRÍTICA**: El smart contract y el cálculo del frontend no coinciden.

### 4. Potencia de Dispositivos del CO2 Tracker (co2_tracker.rs)

| Tipo de Dispositivo | Potencia (kWh/h) | Watts |
| ------------------- | ---------------- | ----- |
| Smartphone          | 0.005 kWh/h      | 5W    |
| Tablet              | 0.012 kWh/h      | 12W   |
| Laptop              | 0.045 kWh/h      | 45W   |
| Desktop             | 0.150 kWh/h      | 150W  |
| Smart TV            | 0.120 kWh/h      | 120W  |
| Server              | 0.350 kWh/h      | 350W  |

**Intensidad de la Red Regional**:

- Latam: 0.28 kg CO₂/kWh
- Norteamérica: 0.38 kg CO₂/kWh
- Europa: 0.25 kg CO₂/kWh
- Promedio Global: 0.45 kg CO₂/kWh

### 5. Servicio de Minting de NFT (nftMinting.ts)

**Tiers de Rareza**:

- Genesis: ≥100 kg CO₂ → boost 1.5x
- Premium: ≥50 kg CO₂ → boost 1.25x
- Standard: ≥10 kg CO₂ → boost 1.1x
- Starter: <10 kg CO₂ → boost 1.0x

**Niveles de Certificación**:

- Platinum: ≥150h + ≥50kg → boost 1.4x
- Gold: ≥80h + ≥25kg → boost 1.25x
- Silver: ≥30h + ≥10kg → boost 1.1x
- Basic: <30h + <10kg → boost 1.0x

**Fórmula de Yield Diario**:

```typescript
baseDailyKg = co2Kg * 0.001 // 0.1% del CO2 base por día
dailyKg = baseDailyKg * rarityBoost * certBoost
dailyUSD = dailyKg * $0.05/kg
```

**Ejemplo**: Premium (50kg) + Platinum (150h)

- baseDailyKg = 50kg * 0.001 = 0.05 kg
- dailyKg = 0.05 * 1.25 * 1.4 = 0.0875 kg
- dailyUSD = 0.0875 * $0.05 = $0.004375/día
- ROI anual = ($0.004375 * 365) / $60 = **2.66% APY** (muy bajo)

### 6. Integración de los 5 Superpoderes

**Superpoderes disponibles en rust-sidecar-core**:

1. **Intelligence Engine**: NLP de seguridad infantil (no directamente relacionado con mining)
2. **Crypto Envelope**: ZK + AES-256-GCM (seguridad para miners)
3. **CO2 Tracker**: Rastreo de impacto de carbono (fuente de mining)
4. **Security Sentry**: Kill-switch + SHA-256 audit (seguridad de miners)
5. **Energy Discovery v2**: Análisis molecular + simulación cuántica (optimización de eficiencia)

**Estado Actual**: Los superpoderes existen pero NO están integrados en el cálculo de yield de los miners.

---

## 🎯 MEJORAS PROPUESTAS

### Mejora 1: Escalado de Hashrate Infinito

**Problema Actual**: Tiers de hashrate fijos (1, 5, 20 TH) limitan la escalabilidad.

**Solución**: Hashrate continuo con pricing lineal.

```typescript
interface MinerConfig {
  hashrateTH: number; // Cualquier valor de 0.1 a 10,000+ TH
  pricePerTH: number; // Pricing dinámico basado en volumen
  wattsEfficiency: number; // Rating de eficiencia (kWh/TH)
  rarityBoost: number; // Multiplicador basado en rareza
}

// Modelo de pricing (descuento por volumen)
function calculateMinerPrice(hashrateTH: number): number {
  const basePricePerTH = 15; // $15 por TH para miners pequeños
  const bulkDiscount = Math.min(0.3, Math.log10(hashrateTH) * 0.1);
  const pricePerTH = basePricePerTH * (1 - bulkDiscount);
  return pricePerTH * hashrateTH;
}

// Ejemplo: Miner de 100 TH
// basePricePerTH = $15
// bulkDiscount = Math.log10(100) * 0.1 = 2 * 0.1 = 0.2 (20% descuento)
// pricePerTH = $15 * 0.8 = $12
// totalPrice = $12 * 100 = $1,200
```

### Mejora 2: Eficiencia Basada en Watts

**Problema Actual**: Sin rating de eficiencia - todos los miners asumen igual.

**Solución**: Tiers de eficiencia basados en watts por TH.

```typescript
interface EfficiencyTier {
  name: string;
  wattsPerTH: number; // kWh por TH/día
  multiplier: number; // Multiplicador de yield por eficiencia
}

const EFFICIENCY_TIERS: EfficiencyTier[] = [
  { name: 'Basic', wattsPerTH: 0.5, multiplier: 1.0 },
  { name: 'Efficient', wattsPerTH: 0.3, multiplier: 1.2 },
  { name: 'Ultra-Efficient', wattsPerTH: 0.15, multiplier: 1.5 },
  { name: 'Quantum-Grade', wattsPerTH: 0.05, multiplier: 2.0 },
];

// Calcular tier de eficiencia
function getEfficiencyTier(wattsPerTH: number): EfficiencyTier {
  if (wattsPerTH <= 0.05) return EFFICIENCY_TIERS[3]; // Quantum-Grade
  if (wattsPerTH <= 0.15) return EFFICIENCY_TIERS[2]; // Ultra-Efficient
  if (wattsPerTH <= 0.3) return EFFICIENCY_TIERS[1]; // Efficient
  return EFFICIENCY_TIERS[0]; // Basic
}
```

### Mejora 3: ROI Porcentual Anual (No Días)

**Problema Actual**: ROI en días es engañoso y matemáticamente incorrecto.

**Solución**: ROI como porcentaje anual (APY).

```typescript
interface MinerROI {
  initialInvestmentUSD: number;
  dailyYieldUSD: number;
  annualYieldUSD: number;
  apy: number; // Annual Percentage Yield
  paybackPeriodYears: number;
  paybackPeriodDays: number;
}

function calculateMinerROI(
  hashrateTH: number,
  efficiencyMultiplier: number,
  rarityBoost: number,
  carbonPricePerKg: number = 0.05
): MinerROI {
  // Yield base: 0.1 kg CO₂ por TH por día
  const baseDailyYieldKg = hashrateTH * 0.1;

  // Aplicar multiplicadores
  const dailyYieldKg = baseDailyYieldKg * efficiencyMultiplier * rarityBoost;
  const dailyYieldUSD = dailyYieldKg * carbonPricePerKg;

  // Calcular inversión
  const investmentUSD = calculateMinerPrice(hashrateTH);

  // Cálculos anuales
  const annualYieldUSD = dailyYieldUSD * 365;
  const apy = (annualYieldUSD / investmentUSD) * 100;
  const paybackPeriodYears = investmentUSD / annualYieldUSD;
  const paybackPeriodDays = paybackPeriodYears * 365;

  return {
    initialInvestmentUSD: investmentUSD,
    dailyYieldUSD,
    annualYieldUSD,
    apy,
    paybackPeriodYears,
    paybackPeriodDays,
  };
}

// Ejemplo: Miner Premium Ultra-Efficient de 100 TH
// hashrateTH = 100
// efficiencyMultiplier = 1.5 (Ultra-Efficient)
// rarityBoost = 1.25 (Premium)
// baseDailyYieldKg = 100 * 0.1 = 10 kg
// dailyYieldKg = 10 * 1.5 * 1.25 = 18.75 kg
// dailyYieldUSD = 18.75 * $0.05 = $0.9375
// investmentUSD = $1,200 (descuento por volumen aplicado)
// annualYieldUSD = $0.9375 * 365 = $342.19
// apy = ($342.19 / $1,200) * 100 = 28.5% APY
// paybackPeriodYears = $1,200 / $342.19 = 3.5 años
```

### Mejora 4: Griddy Machines (Eficiencia Basada en Red)

**Concepto**: Miners que se benefician de la eficiencia de la red regional.

```typescript
interface GriddyMachine {
  baseHashrateTH: number;
  wattsPerTH: number;
  gridEfficiencyBonus: number; // Bonus basado en región
  region: RegionalGridIntensity;
}

// Calcular bonus de eficiencia de red
function calculateGridEfficiencyBonus(region: RegionalGridIntensity): number {
  // Menor intensidad de carbono = mayor bonus
  switch (region) {
    case RegionalGridIntensity.Europe: // 0.25 kg/kWh (más limpio)
      return 1.3; // 30% bonus
    case RegionalGridIntensity.Latam: // 0.28 kg/kWh
      return 1.2; // 20% bonus
    case RegionalGridIntensity.NorthAmerica: // 0.38 kg/kWh
      return 1.1; // 10% bonus
    case RegionalGridIntensity.GlobalAverage: // 0.45 kg/kWh (más sucio)
      return 1.0; // Sin bonus
  }
}

// Ejemplo: Griddy Machine en Europa
// baseHashrateTH = 50
// wattsPerTH = 0.2 (Efficient)
// gridEfficiencyBonus = 1.3 (Europa)
// effectiveHashrate = 50 * 1.3 = 65 TH equivalente
```

### Mejora 5: Integración de Superpoderes en el Yield

**Concepto**: Cada superpoder proporciona un boost de yield.

```typescript
interface SuperpoderBoost {
  superpoder: string;
  boost: number;
  condition: string;
}

const SUPERPODER_BOOSTS: SuperpoderBoost[] = [
  {
    superpoder: 'Intelligence Engine',
    boost: 1.05, // 5% boost
    condition: 'Características de seguridad infantil activadas',
  },
  {
    superpoder: 'Crypto Envelope',
    boost: 1.1, // 10% boost
    condition: 'Encriptación ZK activa',
  },
  {
    superpoder: 'CO2 Tracker',
    boost: 1.15, // 15% boost
    condition: 'Certificado ESG Merkle emitido',
  },
  {
    superpoder: 'Security Sentry',
    boost: 1.08, // 8% boost
    condition: 'Kill-switch armado',
  },
  {
    superpoder: 'Energy Discovery v2',
    boost: 1.2, // 20% boost
    condition: 'Simulación cuántica optimizada',
  },
];

function calculateSuperpoderMultiplier(activeSuperpoderes: string[]): number {
  let multiplier = 1.0;
  for (const superpoder of activeSuperpoderes) {
    const boost = SUPERPODER_BOOSTS.find((b) => b.superpoder === superpoder);
    if (boost) multiplier *= boost.boost;
  }
  return multiplier;
}

// Ejemplo: Los 5 superpoderes activos
// multiplier = 1.05 * 1.1 * 1.15 * 1.08 * 1.2 = 1.68x boost
```

---

## 📋 ROADMAP DE IMPLEMENTACIÓN

### Fase 1: Corregir Inconsistencias Matemáticas (Semana 1)

- [ ] Eliminar ROI días hardcodeado de carbonCalculator.ts
- [ ] Alinear tasas de yield del smart contract con cálculo del frontend
- [ ] Implementar cálculo de ROI en tiempo real basado en precio del carbono
- [ ] Agregar display de ROI porcentual anual (APY)

### Fase 2: Escalado de Hashrate Infinito (Semanas 2-3)

- [ ] Reemplazar tiers fijos con modelo de hashrate continuo
- [ ] Implementar pricing con descuento por volumen
- [ ] Actualizar servicio de minting de NFT para soportar hashrate personalizado
- [ ] Actualizar smart contract para aceptar valores de hashrate dinámicos

### Fase 3: Eficiencia Basada en Watts (Semanas 3-4)

- [ ] Definir tiers de eficiencia (Basic → Quantum-Grade)
- [ ] Integrar con datos de potencia de dispositivos del CO2 Tracker
- [ ] Agregar multiplicador de eficiencia al cálculo de yield
- [ ] Mostrar rating de eficiencia en el marketplace

### Fase 4: Griddy Machines (Semanas 4-5)

- [ ] Implementar integración de intensidad de red regional
- [ ] Agregar cálculo de bonus de eficiencia de red
- [ ] Crear tipo especial de miner Griddy Machine
- [ ] Agregar leaderboards regionales

### Fase 5: Integración de Superpoderes (Semanas 5-6)

- [ ] Mapear superpoderes a multiplicadores de yield
- [ ] Agregar activación de superpoderes a config de miner
- [ ] Implementar verificación de superpoderes
- [ ] Mostrar boosts de superpoderes en la UI

### Fase 6: Optimización del Marketplace (Semanas 6-7)

- [ ] Actualizar marketplace para soportar miners dinámicos
- [ ] Agregar filtrado por hashrate, eficiencia, APY
- [ ] Implementar tarjetas de portafolio estilo GoMining
- [ ] Agregar operaciones de mining en volumen

---

## 🎨 RECOMENDACIONES UI/UX (Estilo GoMining)

### Diseño de Tarjeta de Miner

```
┌─────────────────────────────────────┐
│  ⚡ QUANTUM-GRADE PREMIUM           │
│  Hashrate: 100 TH                   │
│  Eficiencia: 0.05 kWh/TH (2.0x)    │
│  Región: Europa (1.3x bonus red)   │
│                                     │
│  Yield Diario: $0.94 USD            │
│  APY Anual: 28.5%                  │
│  Payback: 3.5 años                 │
│                                     │
│  Precio: $1,200 USD                │
│  [Comprar] [Stakear] [Ver Detalles] │
└─────────────────────────────────────┘
```

### Resumen de Portafolio (Estilo GoMining)

```
┌─────────────────────────────────────┐
│  VALOR TOTAL DEL PORTAFOLIO         │
│  $12,450 USD                       │
│                                     │
│  Yield Diario: +$9.35 USD          │
│  Yield Mensual: +$280.50 USD      │
│  Yield Anual: +$3,412.50 USD       │
│                                     │
│  APY Ponderado: 27.4%              │
│  Payback Promedio: 3.6 años       │
└─────────────────────────────────────┘
```

---

## 💰 COMPARACIÓN DE MODELO ECONÓMICO

### Modelo Actual (Tiers Fijos)

- Limitado a 3 tipos de miners
- ROI días hardcodeado (incorrecto)
- Sin diferenciación de eficiencia
- Hashrate máximo: 20 TH
- APY máximo: ~2.66% (Premium Platinum)

### Modelo Propuesto (Escalado Infinito)

- Hashrate ilimitado (0.1 - 10,000+ TH)
- ROI como APY preciso
- 4 tiers de eficiencia (1.0x - 2.0x)
- Bonuses de red regional (1.0x - 1.3x)
- Multiplicadores de superpoderes (1.0x - 1.68x)
- **APY máximo: 50%+** (100 TH Quantum-Grade en Europa con todos los superpoderes)

---

## ⚠️ RIESGOS Y MITIGACIONES

### Riesgo 1: Inflación de Hashrate Infinito

- **Riesgo**: Usuarios compran hashrate ilimitado, devaluando créditos de carbono
- **Mitigación**:
  - Curva de pricing exponencial (no lineal)
  - Cap de hashrate global por usuario
  - Suministro de créditos de carbono limitado por desconexiones del mundo real

### Riesgo 2: Manipulación de Mercado

- **Riesgo**: Whales controlan tiers de eficiencia
- **Mitigación**:
  - Algoritmo de distribución justo
  - Decaimiento de eficiencia con el tiempo
  - Mecanismos anti-whale

### Riesgo 3: Costos de Gas del Smart Contract

- **Riesgo**: Hashrate dinámico aumenta costos de gas
- **Mitigación**:
  - Operaciones en batch
  - Optimización de Layer 2
  - Cálculo off-chain, verificación on-chain

---

## ✅ PRÓXIMOS PASOS

1. **Revisar y aprobar** este documento de análisis
2. **Decidir prioridad** (qué fase comenzar primero)
3. **Asignar desarrolladores** a cada fase
4. **Actualizar documentación** (AGENTS.md, contratos)
5. **Crear plan de migración** del modelo actual al nuevo

---

**ID del Documento**: ANALISIS-MODELO-MINERS-2026-10-29
**Versión**: 1.0
**Estado**: BORRADOR - ESPERANDO APROBACIÓN
