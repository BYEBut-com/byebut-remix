# Modelo Definitivo ByeBut - Arquitectura Híbrida

## Resumen Ejecutivo

ByeBut es una plataforma de bienestar digital con **arquitectura híbrida** que se adapta a diferentes tipos de clientes y regulaciones:

- **Cloud-First**: Para familias y empresas
- **On-Prem/Local-First**: Para instituciones (escuelas públicas, ministerios, gobierno)

## Segmentos de Clientes

### 1. Familias (B2C)
- **Objetivo**: Control parental y bienestar digital en el hogar
- **Modo**: Cloud-First
- **Modelo**: Free permanente (1 dispositivo) + planes de pago con Carbon Miners incluidos
- **Precios**:
  - Free: $0 / siempre — 1 dispositivo, sin miner
  - Básico: $4.99/mes — 2 dispositivos + Starter Miner (1 TH/s)
  - Premium: $9.99/mes — 4 dispositivos + IA + reportes + Standard Miner (5 TH/s)
  - Premium Plus: $14.99/mes — 6 dispositivos + múltiples hogares + Premium Miner (10 TH/s)
- **Landing**: /families
- **CTA Principal**: "Probar Premium 30 Días"
- **Nota**: Menores NO tienen acceso a $BYE ni transacciones. Ver MONETIZATION_MASTER.md — Programa Champions.

### 2. Escuelas (B2G/B2B)
- **Objetivo**: Entornos de aprendizaje digitales productivos
- **Modo**: On-Prem/Local-First (cuando la normativa lo exige)
- **Modelo**: Piloto gratuito → Suscripción por alumno
- **Precios**: $1-2/alumno/mes
- **Landing**: /schools
- **CTA Principal**: "Iniciar Piloto Institucional"

### 3. Empresas/Oficinas (B2B)
- **Objetivo**: Productividad digital empresarial y cumplimiento de impacto digital
- **Modo**: Cloud-First u On-Prem según necesidades
- **Modelo**: Demo → Suscripción empresarial
- **Precios**: $2,500-$5,000+/mes según tamaño
- **Landing**: /enterprise
- **CTA Principal**: "Solicitar Demo"
- **Subsegmento**: /tech-startups (startups tecnológicas)

## Modos de Operación

### 1. Cloud-First (Familias y PYMEs)
- **Infraestructura**: Nube de ByeBut (Railway, Supabase)
- **Gestión**: Dashboard web + agente opcional en dispositivo
- **Datos**: Almacenados en infraestructura de ByeBut con estándares de seguridad industriales
- **Modelo de negocio**: Trial Premium 30 días → Suscripción mensual/anual
- **Acceso**: Fácil registro desde web, sin fricción técnica

### 2. On-Prem/Local-First (Instituciones)
- **Infraestructura**: Desplegado en servidores del cliente (datacenter del ministerio, nube soberana)
- **Gestión**: Dashboard web en red interna + agentes en dispositivos
- **Datos**: Residen exclusivamente en infraestructura del cliente
- **Modelo de negocio**: Piloto gratuito → Suscripción por alumno/mes
- **Cumplimiento**: Soberanía de datos, normas de protección de menores

## Componentes del Sistema

### Dashboard Web
- **Ubicación**: Cloud (byebut.com) o On-Prem (red interna del cliente)
- **Función**: Configuración, monitoreo, reportes, gestión de usuarios
- **Acceso**: Navegador web autenticado

### Agente en Dispositivo (Device Agent)
- **Nombre en UI**: "App de control en el dispositivo" (no "Device Agent")
- **Plataformas**: Windows, Mac, Linux
- **Función**: Aplica reglas localmente, reporta estado al backend
- **Comunicación**: Con backend correspondiente (cloud o on-prem)
- **Offline**: Funciona con reglas cacheadas si pierde conectividad

### Backend
- **Cloud**: API en Railway, base de datos en Supabase
- **On-Prem**: Mismo código empaquetado, desplegado en infraestructura del cliente
- **Función**: Autenticación, gestión de reglas, procesamiento de eventos

## Flujos de Usuario

### Familia - Cloud-First
1. **Landing** → CTA "Probar Premium 30 Días"
2. **Registro** → Crear cuenta + suscripción en estado `trialing`
3. **Día 1-30** → Usuario con funcionalidad premium completa
4. **Día 25-30** → Aviso "tu trial termina pronto"
5. **Día 30** → Opciones:
   - Suscribirse a plan pago ($4.99/$9.99/$14.99) vía Mercado Pago
   - Degración automática a modo básico gratuito (1 dispositivo, funciones mínimas)

### Escuela - On-Prem
1. **Landing** → CTA "Iniciar Piloto Institucional"
2. **Contacto** → Evaluación de requisitos técnicos
3. **Despliegue** → Instalación on-prem en infraestructura del cliente
4. **Piloto** → 60 días gratis, hasta 100 estudiantes
5. **Producción** → Plan Institución ($1/alumno/mes) o Plan Red-Distrito ($2/alumno/mes)

### Empresa - Cloud-First u On-Prem
1. **Landing** → CTA "Solicitar Demo"
2. **Contacto** → Evaluación de necesidades y tamaño
3. **Demo** → Presentación de funcionalidades y arquitectura
4. **Implementación** → Cloud-first (24-48h) u On-Prem según requisitos
5. **Producción** → Plan Startup ($2,500/mes), Scale-Up ($5,000/mes) o Enterprise (personalizado)

## Precios

### Familias (Cloud-First)
- **Free**: $0 / siempre — 1 dispositivo, funciones básicas, sin miner
- **Básico**: $4.99/mes — 2 dispositivos + Starter Miner incluido
- **Premium**: $9.99/mes — 4 dispositivos + IA + reportes + Standard Miner incluido
- **Premium Plus**: $14.99/mes — 6 dispositivos + múltiples hogares + Premium Miner incluido

**Miners adicionales**: comprables por separado en tienda, activos propios no vinculados a suscripción.
**$BYE**: solo titulares adultos. Menores generan CO₂ que se suma al balance familiar del adulto.
**Champions**: menores acumulan puntos canjeables por productos de bienestar (deporte, educación) con aprobación parental. Ver `MONETIZATION_MASTER.md`.

### Escuelas (On-Prem)
- **Piloto Institucional**: Gratis (hasta 100 estudiantes, 60 días)
- **Plan Institución**: $1/alumno/mes (escuelas individuales)
- **Plan Red-Distrito**: $2/alumno/mes (múltiples escuelas)

### Empresas (Cloud-First u On-Prem)
- **Plan Startup**: $2,500/mes (50-200 empleados)
- **Plan Scale-Up**: $5,000/mes (201-500 empleados)
- **Plan Enterprise**: Personalizado (500+ empleados)

## Seguridad y Privacidad

### Cloud-First
- Encriptación AES-256 para datos en reposo
- Encriptación TLS para datos en tránsito
- Cumplimiento GDPR/CCPA/COPPA
- Datos en regiones que cumplen estándares internacionales

### On-Prem
- Mismos estándares de encriptación
- Datos no salen de la infraestructura del cliente
- Sin transferencias internacionales desde ByeBut
- Cumplimiento con normativas locales de soberanía de datos

## Terminología Correcta

| Concepto | Nombre Interno | Nombre en UI |
|----------|---------------|-------------|
| Device Agent | Device Agent | App de control en el dispositivo |
| Local-First puro | Local-First | Arquitectura híbrida |
| Cloud-only | Cloud-First | Cloud-First |
| Servidor institucional | On-Prem | Infraestructura del cliente |
| ESG | ESG | Impacto digital / sostenibilidad (solo B2B empresas) |
| Tech-startups | Tech-startups | Startups tecnológicas (subsegmento de empresas) |

## Reglas de Coherencia

1. **Nunca prometer Local-First puro** en landing de familias
2. **Siempre mencionar arquitectura híbrida** en documentación legal
3. **Usar nombres amigables en UI** (no términos técnicos)
4. **Diferenciar claramente** entre cloud-first y on-prem
5. **ESG solo en B2B empresas** (impacto digital/sostenibilidad), no en copy familiar
6. **Device Agent** solo en docs técnicas, nunca en UI pública
7. **CTA principal en families**: "Probar Premium 30 Días" (nunca "Registrarse gratis")
8. **Flujo principal**: Landing principal debe dirigir a segmentos específicos
9. **Sin elementos innecesarios**: Eliminar demos, calculadoras, testimonios falsos en landing principal
10. **Footer limpio**: Solo enlaces lógicos por segmento, sin elementos redundantes
11. **Sin emojis**: No usar emojis en UI profesional (solo iconos SVG cuando sea necesario)
12. **Paleta consistente**: Usar slate-700/slate-800 para gradients, no colores de arcoíris
13. **Un solo footer**: Todo el sitio usa FooterPremium, Footer viejo eliminado
14. **Sin efectos visuales innecesarios**: Eliminar glow ambient, gradients coloridos, shadows excesivos
15. **Terminología simple**: "gestión desde la nube o instalación en tus servidores" en lugar de "cloud-first/on-prem"

## Prácticas de Actualización

### Cuando se actualiza el código:
1. **Actualizar inmediatamente** este documento (MODELO_DEFITIVO.md)
2. **Actualizar FLUJO_PRINCIPAL.md** con cambios en estructura o navegación
3. **Mantener coherencia** entre código y documentación
4. **Revisar archivos relacionados** antes de hacer cambios
5. **Eliminar componentes obsoletos** inmediatamente (como Footer viejo)

### Cambios que requieren actualización de documentación:
- ✅ Nuevos segmentos o landings
- ✅ Cambios en modelo de negocio o precios
- ✅ Modificaciones en flujo de usuario
- ✅ Cambios en arquitectura técnica
- ✅ Actualizaciones de componentes compartidos (Header, Footer)
- ✅ Cambios en terminología o nomenclatura

### Verificación antes de implementar:
- Chequear si el cambio afecta otros archivos
- Verificar coherencia con modelo de negocio
- Asegurar que no rompe flujos existentes
- Validar que mantiene las reglas de coherencia

## Estados de Suscripción (Cloud-First)

- `trialing` - Usuario en trial 30 días (funcionalidad premium)
- `active` - Usuario con suscripción paga
- `past_due` - Usuario con pago fallido (período de gracia)
- `canceled` - Suscripción cancelada
- `free_degraded` - Modo básico gratuito después de trial sin pago

## Integración de Pagos

### Mercado Pago (Cloud-First)
- Checkout de Mercado Pago (redirect o Brick/embedded)
- Webhooks para actualización de estado
- Preapproval plans para suscripciones recurrentes
- No procesar tarjetas directamente (PCI compliance)

### Pagos Institucionales (On-Prem)
- Facturación tradicional B2B
- Transferencias bancarias
- Opcional: Crypto (stablecoins) en fase 2
- Token propio: fase posterior, no bloquea lanzamiento

## Futuro

### Fase 1 (Actual)
- Mercado Pago + trial + degradación + webhooks sólidos
- Lanzamiento cloud-first para familias
- Pilotos on-prem para instituciones

### Fase 2
- Crypto (USDT/USDC) como método opcional
- Multi-currency (ARS, BRL, MXN)
- Annual plans con descuentos

### Fase 3
- Token propio (utility/governance)
- Marketplace de carbon credits (si aplica ESG)
- Advanced analytics para instituciones

## Documentación Relacionada

- `MONETIZATION_MASTER.md` — **Fuente de verdad en monetización** (planes, miners, Champions, $BYE, revenue streams)
- `MERCADO_PAGO_INTEGRATION.md` — Especificación técnica de pagos
- Landing pages actualizadas con modelo híbrido
- Documentación legal actualizada (privacy, terms, GDPR, COPPA)

## Conclusión

Este modelo híbrido permite:
- **Escalabilidad**: Cloud-first para mercado masivo
- **Cumplimiento**: On-prem para regulaciones estrictas
- **Flexibilidad**: Adaptación a diferentes clientes
- **Rentabilidad**: Modelo cloud-first + upsell institucional
- **Privacidad**: Respeto a soberanía de datos cuando se requiere

**Principio**: No dar nada por verdad absoluta. Este documento es la última actualización del trabajo y puede modificarse según nuevas necesidades o insights del mercado.