# ByeBut — Modelo de Monetización Definitivo
**Versión**: 2.0 — Agosto 24, 2026  
**Autor**: Christian Andrés Pereira Burgos  
**Status**: FUENTE DE VERDAD — actualizar antes que cualquier otro doc

---

## Principio central

ByeBut tiene dos capas que se potencian mutuamente:

- **Capa 1 — Software de bienestar digital**: suscripciones recurrentes (caja predecible)
- **Capa 2 — Economía de carbono + $BYE**: ingresos por volumen y apreciación del token (caja exponencial)

Ambas capas se alimentan del mismo comportamiento del usuario: usar menos pantallas.

---

## Segmento 1: Familias (B2C Cloud-First)

### Planes definitivos

| Plan | Precio | Dispositivos | Carbon Miner incluido | Acceso $BYE |
|---|---|---|---|---|
| **Free** | $0 / siempre | 1 | No | No |
| **Básico** | $4.99 / mes | 2 | Starter Miner (1 TH/s) | Solo ver balance |
| **Premium** | $9.99 / mes | 4 + IA + reportes | Standard Miner (5 TH/s) | Ver + canje Brotes |
| **Premium Plus** | $14.99 / mes | 6 + múltiples hogares | Premium Miner (10 TH/s) | Ver + canje + transfers |

### Reglas de los Miners incluidos en plan

- El miner está **vinculado a la suscripción activa**. Si el plan se cancela, el miner pasa a modo dormido (no genera, no pierde el balance acumulado).
- Upgrading de plan = upgrade automático del miner sin costo adicional.
- Los usuarios pueden **comprar miners adicionales** por encima del que incluye su plan (tienda separada).
- Los miners adicionales **no están vinculados a la suscripción**: son activos propios del usuario, funcionan aunque el plan cambie.

### Generación de $BYE para familias

- Solo los titulares adultos (mayores de 18) de la cuenta tienen wallet y pueden ver/usar $BYE.
- Los dispositivos de menores **generan CO₂ créditos** que se acumulan en la cuenta familiar, pero el menor NO tiene acceso a transacciones ni wallet.
- El CO₂ generado por menores se refleja como "contribución familiar" al balance de la cuenta del adulto.
- Regulación aplicable: COPPA (EE.UU.), GDPR-K (Europa), LGPD (Brasil) — ninguna permite transacciones financieras directas para menores de 13 años.

### Free para siempre (no trial degradado)

- Plan Free es permanente: 1 dispositivo, funciones básicas de límite de tiempo, sin reportes avanzados, sin miner.
- No hay degradación automática. El usuario elige cuándo pagar.
- CTA principal para Free: mostrar el balance de CO₂ que **podrían estar generando** si tuvieran un miner.

---

## Programa ByeBut Brotes (menores)

### Concepto

Los menores no pueden hacer transacciones financieras ni tener wallets, pero sí pueden **ganar Brotes** por su comportamiento digital saludable. Cada hora que un menor se desconecta, algo nuevo nace: su jardín de Brotes crece.

Un Brote es una unidad de recompensa no financiera. No es dinero, no es un token, no tiene valor monetario directo. Es el equivalente de los sellos del cuaderno escolar o los puntos de fidelidad de una aerolínea para menores — un reconocimiento tangible de un logro real.

El nombre refleja la identidad de ByeBut: los menores están en etapa de brote, creciendo. Cada vez que se desconectan, algo nuevo nace en su jardín digital.

### Mecánica

```
Menor usa ByeBut → acumula horas desconectado
     ↓
Sistema calcula CO₂ evitado (mismo carbonCalculator.ts)
     ↓
Convierte en puntos Brotes (100 pts = 1 kg CO₂)
     ↓
Panel del menor muestra: "Tienes X puntos Brotes"
     ↓
Padres aprueban el canje desde su cuenta (control parental)
     ↓
Menor canjea en tienda Brotes
```

### Categorías de recompensas (marcas partners)

| Categoría | Ejemplos de productos | Por qué funciona |
|---|---|---|
| Deporte | Zapatillas, ropa deportiva, accesorios de running | Bienestar físico alineado al mensaje de la app |
| Bienestar | Relojes fitness, bandas de actividad, auriculares | El menor lo ve como aspiracional |
| Descuentos | Clases de natación, fútbol, artes marciales | Las familias también se benefician |
| Educación | Cursos online, libros, materiales escolares | Justifica el programa ante padres y escuelas |
| Gaming saludable | Juegos de mesa, puzzles, lego | El canje no premia más pantallas |

### Modelo de negocio del programa Brotes

ByeBut cobra a las marcas por aparecer en la tienda Brotes:

```
Listing fee básico:        $500/mes por marca
Featured placement:        $1,500/mes (primer lugar de categoría)
Comisión por canje:        5-10% del valor del producto/descuento
Co-marketing:              $2,000-5,000 por campaña activada
```

**Revenue anual estimado con 20 marcas partners:**
- 10 marcas básico: 10 × $500 = $5,000/mes
- 5 marcas featured: 5 × $1,500 = $7,500/mes
- Comisiones de canje: ~$2,000/mes (conservador)
- **Total Brotes revenue: ~$14,500/mes = $174,000/año**

Y lo más importante: el programa Brotes **aumenta la retención de los planes de pago** porque el menor se convierte en embajador interno de la app. El padre no puede cancelar el plan sin que el hijo proteste.

---

## Segmento 2: Escuelas (B2G / B2B On-Prem o Cloud)

### Planes

| Plan | Precio | Capacidad | Notas |
|---|---|---|---|
| **Piloto Institucional** | Gratis | 100 alumnos, 60 días | Sin tarjeta, sin contrato |
| **Plan Institución** | $1/alumno/mes | Ilimitado | Escuela individual |
| **Plan Red-Distrito** | $2/alumno/mes | Multi-campus | Reportes a nivel distrito |
| **On-Premise** | Negociado | Ilimitado | Datos no salen de la institución |

### Brotes en escuelas

Las escuelas pueden activar el programa Brotes para sus alumnos como herramienta pedagógica. Las marcas partners del programa Brotes pueden hacer campañas específicas para instituciones educativas (ej: "Colegio X logró 500 kg CO₂ este trimestre → todos los alumnos reciben descuento en librería Y").

Esto le da a la escuela un argumento adicional para vender el programa a padres.

### Revenue anual proyectado escuelas

| Escenario | Escuelas | Alumnos prom. | ARR |
|---|---|---|---|
| Conservador | 50 | 300 | $180,000 |
| Moderado | 150 | 400 | $720,000 |
| Optimista | 400 | 500 | $2,400,000 |

---

## Segmento 3: Empresas (B2B Cloud-First u On-Prem)

### Planes

| Plan | Precio | Empleados | Incluye |
|---|---|---|---|
| **Startup** | $2,500/mes | 50-200 | Dashboard, reportes ESG básicos, soporte prioritario |
| **Scale-Up** | $5,000/mes | 201-500 | Todo Startup + integraciones SSO, reportes avanzados |
| **Enterprise** | Negociado | 500+ | Todo + account manager, SLA 99.9%, white-label |

### Miners en empresas

Las empresas reciben **Enterprise Miners** como parte del plan (uno por cada 50 empleados). El CO₂ generado por el uso de ByeBut en la empresa se convierte en créditos ESG certificables + $BYE acumulado en la cuenta corporativa.

El administrador puede:
- Redistribuir el $BYE generado como bonus a empleados (conversión a gift cards u otros)
- Usar el CO₂ para los reportes ESG trimestrales
- Vender los Carbon NFTs generados en el marketplace (solo empresa o admin autorizado)

### ESG Reports como add-on

```
ESG Report Generator:    $49.99/mes adicional
Certificación básica:    Incluida en Scale-Up y Enterprise
Certificación Gold:      +$199/mes
Certificación Platinum:  Negociado con partner certificador
```

### Buy-back desde empresas

El 30% del ingreso mensual de los planes Scale-Up y Enterprise se destina automáticamente a comprar $BYE del mercado y quemarlos. Esto:
- Reduce el supply del token (sube el valor)
- Le da a las empresas un reporte de "impacto en la economía del carbono digital"
- Es un argumento de venta adicional para el equipo de ESG corporativo

---

## Segmento 4: White-Label / SDK B2B

### Para ISPs, Telcos y Distribuidores

| Tier | Setup Fee | Revenue Share | Usuarios |
|---|---|---|---|
| Starter | $2,000 | 40% ByeBut / 60% partner | Hasta 1,000 |
| Growth | $5,000 | 30% ByeBut / 70% partner | 1,000-10,000 |
| Enterprise | $10,000 | 20% ByeBut / 80% partner | 10,000+ |

### SaaS alternativo (sin revenue share)

- $2-5 por usuario activo/mes (el partner controla el precio final)
- Mínimo: $500/mes de garantía

---

## Los Carbon Miners: Producto Standalone

### Tienda de Miners (separada de los planes de suscripción)

Los usuarios pueden comprar miners adicionales más allá del que incluye su plan. Son activos propios, no vinculados a la suscripción.

| Miner | Precio | Hashrate | Yield diario CO₂ | $BYE diario (aprox) |
|---|---|---|---|---|
| **Starter** | $15 | 1 TH/s | 0.05 kg | ~0.5 $BYE |
| **Standard** | $60 | 5 TH/s | 0.30 kg | ~3 $BYE |
| **Premium** | $200 | 20 TH/s | 1.5 kg | ~15 $BYE |
| **Genesis** | $800 | 100 TH/s | 8 kg | ~80 $BYE |

*$BYE calculado a tasa base: 10 $BYE/kg CO₂. Sin streak bonus.*

### Acceso al $BYE: solo a través de miners

- El token $BYE **solo se gana a través de Carbon Miners** (incluidos en plan o comprados).
- No hay forma de comprar $BYE directamente en la primera etapa (no hay ICO, no hay preventa).
- Esto garantiza que el supply crece solo en proporción al CO₂ real evitado.
- Una vez que el marketplace esté activo, $BYE se podrá intercambiar entre usuarios con Carbon Miners.

---

## El Token $BYE (Solana SPL Token-2022)

### En lenguaje simple

- Ganas $BYE desconectándote (a través de tu miner)
- Cada kg de CO₂ evitado = 10 $BYE base (x rareza del miner, x días consecutivos)
- Supply máximo: 1 billón. Sin pre-mine. Sin ICO. Solo se minta si hay CO₂ real evitado.
- Cada transferencia quema 0.5% automáticamente (deflacionario)
- 30% de ingresos enterprise va a comprar $BYE del mercado y quemarlos (buy-back)

### Fórmula de ganancia de $BYE

```
BYE_ganados = CO₂_kg × 10 × multiplicador_rareza × (1 + streak_bonus)

Multiplicadores de rareza:
  Starter:  1.0x
  Standard: 1.5x
  Premium:  2.5x
  Genesis:  4.0x

Streak bonus: +5% por día consecutivo, máximo +50%

Ejemplo: Usuario con Premium Miner, 3 días consecutivos, 0.5 kg CO₂/día
  BYE = 0.5 × 10 × 2.5 × 1.15 = 14.375 $BYE/día
```

### APY de Staking

| Miner | APY Base | APY si stakeas 10K+ $BYE | APY máximo |
|---|---|---|---|
| Starter | 3.2% | 4.2% | 6% |
| Standard | 5.0% | 6.5% | 9% |
| Premium | 8.0% | 10% | 14% |
| Genesis | 12.0% | 14% | 18% |

---

## Revenue Streams Completos — Resumen

| # | Stream | Tipo | MRR estimado (año 1) |
|---|---|---|---|
| 1 | Suscripciones familias | Recurrente | $5,000-15,000 |
| 2 | Suscripciones escuelas | Recurrente | $15,000-30,000 |
| 3 | Suscripciones empresas | Recurrente | $7,500-25,000 |
| 4 | Venta de miners adicionales | One-time | $5,000-15,000 |
| 5 | Comisiones marketplace NFT | Variable | $1,200-6,000 |
| 6 | White-label revenue share | Recurrente | $3,000-10,000 |
| 7 | Brotes — marcas partners | Recurrente | $5,000-14,500 |
| 8 | ESG Reports add-on | Recurrente | $1,000-5,000 |
| **Total MRR conservador** | | | **$42,700** |
| **Total ARR conservador** | | | **$512,400** |

---

## ByeBut Brotes — Regulación y Separación Legal

### Por qué no es dinero

Los puntos Brotes son un **programa de beneficios no financieros** para menores. No tienen valor monetario directo, no son transferibles, no se pueden convertir a dinero ni a tokens. Son equivalentes a:
- Puntos de fidelidad de supermercado
- Estrellas de Starbucks
- Sellos del cuaderno escolar

### Regulaciones que aplican

| Regulación | Territorio | Qué dice ByeBut |
|---|---|---|
| COPPA | EE.UU. | Menores <13 no pueden crear cuentas directas. El menor usa la cuenta del padre. |
| GDPR / Article 8 | Europa | Consentimiento parental requerido para menores <16. |
| LGPD | Brasil | Datos de menores requieren consentimiento parental explícito. |
| CDPA | Virginia | Igual a COPPA |

### Flujo legal del canje Brotes

1. Menor acumula puntos automáticamente (el sistema lo hace, no el menor)
2. El menor ve sus puntos en su vista restringida del dashboard
3. Para canjear: el menor selecciona el producto, **el padre aprueba desde su cuenta**
4. El producto/descuento se entrega a la cuenta del padre o directamente al menor (según el tipo)
5. Nunca hay transacción financiera en la cuenta del menor

---

## Cronograma de Activación por Stream

| Stream | Estado actual | Cuándo activar |
|---|---|---|
| Suscripciones familias | Implementado parcialmente | Lanzamiento inmediato |
| Suscripciones escuelas | Landing existe | Lanzamiento inmediato |
| Suscripciones empresas | Landing existe | Lanzamiento inmediato |
| Miners en planes | Necesita implementar | Sprint 1 (2 semanas) |
| Tienda de miners adicionales | Carbon calculator existe | Sprint 2 (4 semanas) |
| Programa Brotes | No existe | Sprint 3 (8 semanas) |
| Marketplace NFT | En roadmap | Fase 1 NFT (Q4 2026) |
| Token $BYE | Spec completo en código | Post-MVP marketplace |
| White-label SDK | Documentado | Con primer partner |
| ESG Reports add-on | Dashboard existe | Sprint 2 |

---

## Coherencia con MODELO_DEFINITIVO.md

Este documento reemplaza y amplía al MODELO_DEFINITIVO.md en los puntos de monetización.
Los puntos de arquitectura técnica (cloud-first, on-prem, device agent) siguen vigentes en MODELO_DEFINITIVO.md.

**Reglas que se mantienen del MODELO_DEFINITIVO:**
- Sin emojis en UI profesional
- Paleta consistente (slate-700/slate-800)
- CTA principal en families: "Probar Premium 30 Días"
- ESG terminología: solo en B2B empresas
- Device Agent: solo en docs técnicos, nunca en UI pública
