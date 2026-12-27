# BLOQUE B: DOCUMENTOS LEGALES Y COMPLIANCE — ANÁLISIS Y PLAN

**Fecha:** 25 Agosto 2026  
**Prioridad:** 🔴 CRÍTICA ANTES DE MONETIZACIÓN  
**Jurisdicción Primaria:** Uruguay (LPDP Art. 1-27)  
**Jurisdicciones Secundarias:** UE (GDPR), Brasil (LGPD), USA California (CCPA recomendado)

---

## 📊 ESTADO ACTUAL DE COMPLIANCE

### ✅ DOCUMENTOS EXISTENTES (4 públicos + 2 estratégicos)

| Documento | Ubicación | Status | Completitud |
|-----------|-----------|--------|-------------|
| POLITICA_DE_PRIVACIDAD.md | `public/legal/` | ✅ Completo | 100% |
| COOKIES_POLICY.md | `public/legal/` | ✅ Completo | 100% |
| GDPR_INFO.md | `public/legal/` | ✅ Completo | 100% |
| TERMINOS_Y_CONDICIONES_MENORES.md | `public/legal/` | ✅ Completo | 90% |
| 00_COMPLIANCE_FRAMEWORK_URUGUAY_LPDP.md | (raíz proyecto) | ✅ Aprobado | 85% |
| GDPR_LGPD_COMPLIANCE_GUIDE.md | `docs/` | ✅ En progreso | 75% |

### ❌ DOCUMENTOS LEGALES CRÍTICOS QUE FALTAN

| Documento | Prioridad | Gap | Impacto | ETA Creación |
|-----------|-----------|-----|--------|--------------|
| CRYPTO_TOKEN_DISCLAIMER.md | 🔴 CRÍTICA | 100% falta | Exposición a reguladores | 4-6 horas |
| RISK_DISCLOSURE.md | 🔴 CRÍTICA | 100% falta | Responsabilidad civil | 4-6 horas |
| WITHDRAWAL_CASHOUT_TERMS.md | 🔴 CRÍTICA | 100% falta | Compliance financiero | 6-8 horas |
| CARBON_MINER_TERMS.md | 🔴 CRÍTICA | 100% falta | Propiedad/derechos | 6-8 horas |
| TOKENOMICS_OFFICIAL.md | 🔴 CRÍTICA | 100% falta | Inversores + reguladores | 4-6 horas |
| POD_TERMS.md | 🟡 IMPORTANTE | 100% falta | Fraud prevention | 4 horas |
| CCPA_COMPLIANCE.md | 🟡 IMPORTANTE | 100% falta | Usuarios USA | 4 horas |

---

## 🔴 RIESGOS LEGALES IDENTIFICADOS (CRÍTICOS)

### Riesgo 1: Monetización de Tokens Sin Disclaimer

**Exposición Legal:**
- Reguladores pueden clasificar $BYE como "valor" (security)
- FINRA/SEC (USA) o BDV (Uruguay) pueden investigar
- Usuarios pueden demandar por "misleading investment opportunity"

**Evidencia en código:**
- `MONETIZATION_MASTER.md` describe venta de Carbon Miners + $BYE ROI
- NO existe disclaimer de riesgos
- Falta "NOT FINANCIAL ADVICE"

**Solución:**
```
1. Crear CRYPTO_TOKEN_DISCLAIMER.md
2. Crear RISK_DISCLOSURE.md
3. Firmar con abogado LPDP Uruguay antes de monetización
```

### Riesgo 2: Menores Poseyendo Activos Digitales

**Exposición Legal:**
- Documentos dicen "consentimiento parental requerido" pero NO definen PROPIEDAD
- ¿Es menor el "dueño" o padre es "custodio"?
- ¿Qué pasa si menor cumple 18 y quiere retira $BYE?
- ¿Se permite transferencia entre menores?

**Evidencia en código:**
- TERMINOS_Y_CONDICIONES_MENORES.md cubre consentimiento
- PERO NO cubre modelo de custodia para activos digitales

**Solución:**
```
1. Crear CARBON_MINER_TERMS.md con modelo de custodia explícito
2. Especificar si padre es custodio o menor es dueño
3. Definir qué pasa al cumplir mayoría de edad
```

### Riesgo 3: Retiro/Cashout de Tokens Sin Términos

**Exposición Legal:**
- "Money transmission" sin términos = regulación severa
- ¿Qué fees? ¿Qué timeframe? ¿Qué canales?
- Para menores, ¿quién recibe dinero?
- Responsabilidad indefinida si retiro falla

**Evidencia en código:**
- NO existe documento de retiro
- `mobileBridge.ts` calcula yield pero NO especifica cómo se retira

**Solución:**
```
1. Crear WITHDRAWAL_CASHOUT_TERMS.md con:
   - Mínimo/máximo de retiro
   - Tarifas aplicables
   - Timeframe (24-48 horas)
   - Canales soportados (USDC, stablecoin, etc.)
   - Restricciones para menores
```

### Riesgo 4: Tokenomics No Documentado

**Exposición Legal:**
- Inversores necesitan claridad sobre supply/demand
- Reguladores necesitan entender emisión
- Sin cap de emisión = riesgo inflacionario

**Evidencia en código:**
- `byeTokenSpec.ts` define 1B tokens max pero NO en documento legal público
- Burn rate (0.5%) mencionado técnicamente pero SIN disclaimer

**Solución:**
```
1. Crear TOKENOMICS_OFFICIAL.md con:
   - Supply total: 1,000,000,000 $BYE (fijo)
   - Distribución: 55% PoD, 15% treasury, 10% team, etc.
   - Burn rate: 0.5% por transferencia (deflationary)
   - Vesting schedule para founders
   - Emisión cap: 150K $BYE/día máximo
```

### Riesgo 5: Garantías Limitadas Incompletas

**Exposición Legal:**
- T&C dice "responsabilidad limitada" pero SIN NÚMERO
- Juez puede interpretar como responsabilidad ilimitada
- Best practice: "$USD 100 o 30 días de pago, lo que sea menor"

**Evidencia en código:**
- TERMINOS_Y_CONDICIONES_MENORES.md Sección 2.1-2.2
- Define limitaciones pero SIN cantidad (USD$, porcentaje)

**Solución:**
```
Agregar a T&C:
"In no event shall ByeBut's total liability exceed 
the amount paid by user in the 30 days preceding the claim, 
or USD $100, whichever is less."
```

### Riesgo 6: Proof of Disconnect Sin Términos

**Exposición Legal:**
- ByeBut introduce mecanismo nuevo ("gana $BYE por estar offline")
- Cómo se verifica? Auditable?
- Fraude potencial: usuario desactiva GPS pero sigue online
- SIN términos = "false advertising"

**Evidencia en código:**
- `byeTokenSpec.ts` define PoD con cap 1,500 $BYE/sesión
- Mencionado en MONETIZATION_MASTER.md pero SIN términos legales

**Solución:**
```
Crear POD_TERMS.md con:
1. Definición técnica de "Proof of Disconnect"
2. Cómo se verifica (qué datos se recopilan)
3. Período de verificación
4. Disclaimer: "No garantía de exactitud de medición"
5. Prohibición de fraude + consecuencias
```

### Riesgo 7: CCPA Incompleto (Para Usuarios USA)

**Exposición Legal:**
- California Privacy Rights Act (CPRA) aplica si hay residentes CA
- POLITICA_DE_PRIVACIDAD.md cubre GDPR/LGPD pero NO CCPA
- Faltan derechos: "right to know", "right to delete", "right to opt-out"

**Solución:**
```
Si hay usuarios USA:
1. Crear CCPA_COMPLIANCE.md
2. Agregar derechos específicos CCPA
3. Actualizar POLITICA_DE_PRIVACIDAD.md con sección CCPA
```

---

## ✅ DOCUMENTOS QUE CUBREN BIEN

### 1. TERMINOS_Y_CONDICIONES_MENORES.md (90% completo)

**Qué cubre:**
- ✅ Edad mínima: 13 años
- ✅ Consentimiento parental para menores
- ✅ Prohibición de comercio de datos
- ✅ Responsabilidad limitada (general)
- ✅ Términos de servicio básicos

**Qué falta (10%):**
- ❌ Propiedad de mineradores/tokens
- ❌ Transferibilidad de activos
- ❌ Retiro/cashout de $BYE
- ❌ Cap de responsabilidad en USD

**Acción:** Revisar + actualizar con secciones de minería

### 2. POLITICA_DE_PRIVACIDAD.md (100% completo)

**Qué cubre:**
- ✅ Recopilación de datos
- ✅ LPDP Art. 1-27
- ✅ GDPR derechos
- ✅ Derecho al olvido
- ✅ Protección de menores

**Acción:** Publicar sin cambios

### 3. 00_COMPLIANCE_FRAMEWORK_URUGUAY_LPDP.md (85% completo)

**Qué cubre:**
- ✅ Cumplimiento LPDP
- ✅ Consentimiento informado
- ✅ Data residency
- ✅ RLS implementation

**Qué falta (15%):**
- ⚠️ Token/cryptoassets no mencionados
- ⚠️ Retiro de datos mencionado pero SIN procedimiento de retiro de $BYE

**Acción:** Usar como base + agregar sección de tokens

---

## 📋 PLAN DE ACCIÓN POR FASE

### FASE 1: CRÍTICA (Antes de Monetización) — 1 Semana

**Documentos a crear:**

#### 1. CRYPTO_TOKEN_DISCLAIMER.md (4-6 horas)
```markdown
# Token $BYE — Disclaimer & Risk Warnings

## 1. Not Financial Advice
This is NOT financial or investment advice. 

## 2. Speculative Asset
$BYE is a speculative digital asset with NO 
guarantee of value, use, or liquidity.

## 3. Regulatory Risk
$BYE is subject to regulatory changes.

## 4. No Insurance
Tokens NOT insured by FDIC, SIPC, or equivalents.

## 5. Subject to Loss
You may lose 100% of the value of your $BYE.

## 6. Legal Compliance
By acquiring $BYE, you represent:
- You understand the risks
- You comply with local laws
- You are not in prohibited jurisdiction
```

#### 2. RISK_DISCLOSURE.md (4-6 horas)
```markdown
# Riesgos de ByeBut & Carbon Miners

## A. Riesgo de Pérdida de Valor

### Volatilidad de Precio
$BYE no tiene mercado establecido.
Si se crea mercado, volatilidad puede ser >90%.

### Illiquidity Risk
No hay garantía de poder vender $BYE.
El mercado puede estar CERRADO sin aviso.

## B. Riesgos Técnicos

### Smart Contract Risk
Los smart contracts en Solana pueden tener bugs.
ByeBut no es responsable de pérdidas por bugs.

### Hack/Theft Risk
Tu wallet puede ser hackeada.
ByeBut no recupera fondos perdidos.

## C. Riesgos Regulatorios

### Regulatory Change
Reguladores pueden prohibir $BYE o PoD.
Tu inversión puede volverse inútil.

### Securities Classification
Regulador puede clasificar $BYE como "valor"
requeriendo registro que ByeBut no tiene.

## D. Riesgos Operacionales

### Service Outage
ByeBut puede estar offline sin aviso.
Yield o retiros pueden atrasarse.

### Discontinuation
ByeBut puede discontinuar $BYE o PoD.
Usuarios NO reciben compensación.

## E. Limitación de Responsabilidad

ByeBut NO es responsable por:
- Pérdida de valor
- Inaccesibilidad de fondos
- Cambios regulatorios
- Decisiones de inversión

```

#### 3. WITHDRAWAL_CASHOUT_TERMS.md (6-8 horas)
```markdown
# Términos de Retiro/Cashout de $BYE

## 1. Elegibilidad

- Mínimo edad: 18 años (no menores)
- Si menor: padre/tutor retira en nombre
- KYC requerido: Cédula o documento válido

## 2. Límites de Retiro

- Mínimo: USD $5 o equivalente en $BYE
- Máximo: USD $5,000 por día
- Máximo: USD $50,000 por mes

## 3. Métodos de Retiro

Soportados:
- USDC en Solana (mainnet)
- Transferencia SWIFT (después de 100 retiros exitosos)
- Stablecoin (USDT, DAI)

NO soportados:
- Cash out directo a tarjeta (fase 2)
- Fiat directo (hasta terceros integrados)

## 4. Tarifas

- Standard: 1% + $0.50 por retiro
- Network fee: 0.000005 SOL (pagado por ByeBut)
- Mínimo: $0.50

## 5. Timeframe

- Initiation: Inmediato (si sistema operativo)
- Blockchain confirmation: 6-12 segundos
- Bank transfer (SWIFT): 1-3 días hábiles

## 6. Limitación de Responsabilidad

ByeBut NO es responsable por:
- Retrasos causados por terceros (banks, DEX)
- Cambios de precio durante retiro
- Perdida de fondos en tránsito

```

#### 4. CARBON_MINER_TERMS.md (6-8 horas)
```markdown
# Términos de Propiedad de Carbon Miners

## 1. Propiedad

You own your Carbon Miner NFT.
ByeBut does NOT own your miner.
You control all rights to your miner.

## 2. Transferibilidad

- Transferencia a otro usuario: SÍ permitido
- Venta de minero: SÍ (marketplace previsto Q4 2026)
- Intercambio: SÍ con otro minero

## 3. Derechos del Menor

For users <18 years:
- Minor owns the miner
- Parent/guardian is custodian
- At age 18, minor gains full control

## 4. ROI Proyectado vs Realizado

PROYECCIÓN (ejemplo):
- Miner Premium: $60 USD
- ROI estimado: Retorna $60 en 2 años de yield

DISCLAIMER:
- This is a projection only
- NO guarantía de ROI
- Payout depende de: uso real, cambios de precio, PoD viability
- $BYE puede perder value = menor payout

## 5. Qué Pasa si Miner Falla

If miner technical fails:
1. ByeBut intenta reparar (7 días)
2. Si no se repara: reembolso de 50% original
3. NO es cobertura 100%

## 6. Abandonment

Si usuario no usa miner 365 días:
- Miner se desactiva
- Yield se detiene
- Puede reactivarse con fee de $5

```

#### 5. TOKENOMICS_OFFICIAL.md (4-6 horas)
```markdown
# $BYE Tokenomics — Especificación Oficial

## 1. Parámetros del Token

- **Nombre:** ByeBut Digital Wellness Token
- **Symbol:** $BYE
- **Standard:** SPL Token-2022 (Solana)
- **Decimales:** 9
- **Max Supply:** 1,000,000,000 tokens (1 Billón)
- **Pre-mine:** 0% (100% ganado via PoD)

## 2. Distribución Inicial

| Categoría | % | Tokens | Vesting |
|---|---|---|---|
| PoD Mining | 55% | 550M | Continuo, 150K cap/día |
| Ecosystem Treasury | 15% | 150M | Lineal 36 meses, cliff 6m |
| Team & Founders | 10% | 100M | Cliff 12m, lineal 36m |
| Buy-Back & Burn | 10% | 100M | 30% revenue share, semanal |
| Initial Liquidity | 5% | 50M | Locked 24 meses |
| Community Rewards | 5% | 50M | Por milestones crecimiento |

## 3. Emisión

- **Daily Cap:** 150,000 $BYE/día máximo
- **Annual Cap:** 150K × 365 = 54.75M $BYE/año
- **Source:** Proof of Disconnect (PoD) validation

## 4. Burn & Deflation

- **Transfer Burn:** 0.5% por cada transferencia
- **Buy-Back Burn:** 30% ingresos B2B → comprar $BYE mercado → quemar
- **Frequency:** Semanal, viernes 00:00 UTC
- **Effect:** Reduces supply over time

## 5. APY (Para Stakers)

- **Base:** 3.2%-12% según rareza minero
- **Bonus:** +1% por cada 10,000 $BYE staqueados
- **Cap:** 18% APY máximo

```

### FASE 2: IMPORTANTE (Antes de Expansion) — 2-3 Días

#### 6. POD_TERMS.md (4 horas)
```markdown
# Proof of Disconnect (PoD) — Términos de Servicio

## 1. Definición

PoD = Verificación que usuario desconectó pantalla por período mínimo
Validación on-chain con timestamp + hash de sesión

## 2. Cómo Funciona

1. Usuario inicia sesión en ByeBut app
2. App monitorea desconexión de pantalla (tiempo inactivo)
3. Si >10 minutos inactivo: sesión PoD iniciada
4. Al reconectar: hash de sesión se verifica on-chain
5. Si válido: $BYE se emite (hasta 1,500/sesión)

## 3. Verificación Técnica

Data recopilado:
- Timestamp inicio/fin
- Duration de desconexión
- Hash de sesión
- Device ID anonimizado

NO se recopila:
- Contenido de pantalla
- Audio/video
- Ubicación

## 4. Disclaimer

- No guaranteed accuracy of measurement
- Puede haber falsos positivos/negativos
- ByeBut NO garantiza precisión exacta

## 5. Prohibición de Fraude

Prohibido:
- Automatizar/botear sesiones PoD
- Falsificar desconexión (software fake-disconnect)
- Vender sesiones PoD a terceros

Consecuencias:
- Suspensión cuenta
- Confiscación $BYE ganado fraudulentamente
- Reporte a autoridades si warranted

```

#### 7. CCPA_COMPLIANCE.md (4 horas) — Si hay usuarios USA

```markdown
# CCPA Compliance — California Privacy Rights Act

## 1. Derechos CCPA

Users in California have rights to:

### Right to Know
- What personal info is collected
- How it's used
- Who it's shared with

### Right to Delete
- Request deletion of personal info
- ByeBut deletes within 45 days

### Right to Opt-Out of Sale
- No venta de datos personales a terceros
- Si vende: derecho a opt-out

### Right to Correct
- Corregir datos inexactos
- Actualizar información

## 2. Request Procedures

Enviar request a: privacy@byebut.com
Respuesta: Within 45 days

## 3. No Discrimination
ByeBut no discrimina contra usuarios que ejercen derechos CCPA.

```

---

## 📝 CHECKLIST EJECUTIVO

### SEMANA 1 (Antes Monetización):

```
[] CRYPTO_TOKEN_DISCLAIMER.md — Crear (4-6h)
[] RISK_DISCLOSURE.md — Crear (4-6h)
[] WITHDRAWAL_CASHOUT_TERMS.md — Crear (6-8h)
[] CARBON_MINER_TERMS.md — Crear (6-8h)
[] TOKENOMICS_OFFICIAL.md — Crear (4-6h)
[] Todos documentos — Revisar con abogado LPDP Uruguay (48h)
[] Firma legal — Obtener certificación (24h)
[] Publicar en public/legal/ — Deploy (1h)
```

### SEMANA 2 (Antes Cashout Real):

```
[] POD_TERMS.md — Crear (4h)
[] TERMINOS_Y_CONDICIONES_MENORES.md — Actualizar (2h)
[] Test legal email — Verificar links (1h)
```

### SEMANA 3+ (Expansion):

```
[] CCPA_COMPLIANCE.md — Crear si usuarios USA (4h)
[] Auditoría externa GDPR — Contratar (48h)
[] Certificación ISO 27001 — Iniciar proceso (weeks)
```

---

## 💰 Estimado de Costo Legal

| Ítem | Costo Estimado |
|---|---|
| Redacción interna (8-10 documentos) | ~$0 (tiempo interno) |
| Revisión abogado LPDP Uruguay | $1,500 - $2,500 USD |
| Traducción legal (español/inglés) | $800 - $1,200 USD |
| Filing/registro legal | $200 - $500 USD |
| **Total inicial** | **~$2,500 - $4,200 USD** |
| Auditoría externa GDPR (posteriormente) | $5,000 - $10,000 USD |

---

## 🎯 CONCLUSIONES

### Status Actual:
- ✅ **90%** de protección de menores implementada
- ✅ **85%** de LPDP compliance documentado
- ❌ **0%** de disclaimers de tokens/riesgos
- ❌ **0%** de términos de retiro/cashout

### Riesgo Legal si se Monetiza Sin Documentos:
- **Exposición a reguladores:** 🔴 MUY ALTA
- **Demandas de usuarios:** 🔴 MUY PROBABLE
- **Sanción de FINRA/BDV:** 🔴 POSIBLE

### Recomendación:
**NO LANZAR MONETIZACIÓN HASTA CREAR 5 DOCUMENTOS CRÍTICOS** (CRYPTO_TOKEN_DISCLAIMER + RISK_DISCLOSURE + WITHDRAWAL_CASHOUT_TERMS + CARBON_MINER_TERMS + TOKENOMICS_OFFICIAL).

**Timeline Realista:** 1 semana de redacción interna + revisión legal Uruguay.

---

**Documento generado:** 25 Agosto 2026  
**Próxima fase:** Bloque C (UI/Header/Footer)
