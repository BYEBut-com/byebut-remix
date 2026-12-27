# Flujo Principal ByeBut - Arquitectura Premium

## 🔄 Prácticas de Actualización

### Responsabilidad del Desarrollador
**CUANDO SE ACTUALIZA CÓDIGO, SIEMPRE ACTUALIZAR DOCUMENTACIÓN.**

### Flujo de Trabajo Correcto:
1. **Modifico código** → 2. **Actualizo MODELO_DEFINITIVO.md** → 3. **Actualizo FLUJO_PRINCIPAL.md** → 4. **Verifico coherencia**

### Errores que NO deben repetirse:
- ❌ Actualizar código sin actualizar documentación
- ❌ Crear componentes duplicados (Footer + FooterPremium)
- ❌ Cambiar paleta de colores sin documentar
- ❌ Agregar elementos que violan las reglas de coherencia
- ❌ No revisar archivos relacionados antes de hacer cambios

### Check-list antes de cualquier cambio:
- [ ] ¿Esto afecta otros archivos? (buscar referencias)
- [ ] ¿Está alineado con MODELO_DEFITIVO.md?
- [ ] ¿Rompe alguna regla de coherencia?
- [ ] ¿Necesito actualizar este documento?
- [ ] ¿Hay componentes obsoletos que eliminar?

### Cambios que requieren actualización obligatoria:
- ✅ Nuevos segmentos o landings
- ✅ Cambios en modelo de negocio o precios  
- ✅ Modificaciones en flujo de usuario
- ✅ Cambios en arquitectura técnica
- ✅ Actualizaciones de componentes compartidos (Header, Footer)
- ✅ Cambios en terminología o nomenclatura
- ✅ Modificaciones en paleta de colores
- ✅ Creación o eliminación de componentes

### Referencias cruzadas que mantener:
- Landing principal → → /page.tsx
- Familias → → /families/page.tsx
- Escuelas → → /schools/page.tsx
- Empresas → → /enterprise/page.tsx
- Tech-startups → → /tech-startups/page.tsx (subsegmento)
- FooterPremium → Único footer en todo el sitio
- Header → Navegación por 3 segmentos

## Estructura de Navegación

### Landing Principal (/)
- **Hero**: Bienvenida clara con los 3 segmentos
- **SegmentSelector**: Tarjetas visuales para Familias, Escuelas, Empresas
- **Benefits**: Beneficios generales aplicables a todos los segmentos
- **CTA**: Llamada a acción dirigida a elegir segmento
- **Footer**: Enlaces limpios por segmento

### Segmentos Específicos

#### Familias (/families)
- **Enfoque**: Control parental y bienestar digital en el hogar
- **CTA Principal**: "Probar Premium 30 Días"
- **Modelo**: Trial → Pago → Degradación
- **Precios**: $4.99-$14.99/mes
- **Características**: Modo académico, tiempo en familia, optimización del sueño, filtrado de contenido

#### Escuelas (/schools)
- **Enfoque**: Entornos de aprendizaje digitales productivos
- **CTA Principal**: "Iniciar Piloto Institucional"
- **Modelo**: Piloto gratuito → Suscripción por alumno
- **Precios**: $1-2/alumno/mes
- **Características**: Filtrado educativo, panel docente, portal para padres, reportes de cumplimiento

#### Empresas (/enterprise)
- **Enfoque**: Productividad digital empresarial
- **CTA Principal**: "Solicitar Demo"
- **Modelo**: Demo → Suscripción empresarial
- **Precios**: $2,500-$5,000+/mes
- **Características**: Seguimiento inteligente, modo enfoque, optimización energética, reportes de impacto

## Navegación del Header

### Links Principales
- **Familias** → /families
- **Escuelas** → /schools  
- **Empresas** → /enterprise

### CTA Principal
- **Probar Premium 30 Días** → Registro/autenticación

## Footer Premium

### Secciones
- **Segmentos**: Familias, Escuelas, Empresas
- **Recursos**: Sobre Nosotros, Contacto, Blog
- **Legal**: Privacidad, Términos, Seguridad
- **Soporte**: Ayuda, Dashboard

## Reglas de Experiencia Premium

### Elementos Eliminados
- ❌ Demo interactiva en landing principal
- ❌ Calculadora ROI en landing principal
- ❌ Testimonios falsos
- ❌ Descargas directas sin contexto
- ❌ FAQ genérico en landing principal
- ❌ CTAs redundantes o confusos

### Elementos Mantenidos
- ✅ Selección clara de segmentos
- ✅ CTAs específicos por segmento
- ✅ Información relevante y concisa
- ✅ Navegación lógica y directa
- ✅ Footer limpio y funcional

### Criterios de Diseño
- **Minimalismo**: Solo elementos esenciales
- **Claridad**: Mensajes directos sin ambigüedad
- **Coherencia**: Mismo estilo visual en todos los segmentos
- **Premium**: Diseño profesional y sobrio
- **Funcionalidad**: Cada elemento tiene un propósito claro

## Flujo de Usuario Tipo

### Nuevo Usuario
1. Llega a landing principal
2. Ve los 3 segmentos claramente diferenciados
3. Elige el segmento que le corresponde
4. Llega a landing específica del segmento
5. Realiza la acción principal (CTA específico)

### Usuario Familiar
1. Navega a /families
2. Ve "Probar Premium 30 Días"
3. Se registra e inicia trial
4. Después de 30 días: paga o se degrada

### Usuario Institucional
1. Navega a /schools o /enterprise
2. Ve "Iniciar Piloto" o "Solicitar Demo"
3. Contacta con ventas
4. Recibe implementación según necesidades

## Integración de Arquitectura Híbrida

### Mención Consistente
- En todas las landings específicas
- En documentación legal
- En páginas institucionales
- En modelos de negocio

### Terminología Correcta
- Cloud-First para familias y empresas
- On-Prem/Local-First para instituciones cuando corresponde
- App de control en el dispositivo (no Device Agent)
- Impacto digital/sostenibilidad (no ESG en copy familiar)

## Estado Actual

✅ Landing principal reestructurada con componentes premium
✅ Header actualizado con navegación por segmentos
✅ Landing de empresas creada (/enterprise)
✅ Landing de tech-startups traducida y ajustada
✅ Footer premium limpio y funcional
✅ CTAs actualizados a "Probar Premium 30 Días"
✅ Calculadora ROI eliminada de landing principal
✅ Demo interactiva eliminada de landing principal
✅ Testimonios eliminados de landing principal
✅ MODELO_DEFINITIVO.md actualizado con 3 segmentos
✅ Componentes legacy movidos a /components/archived (24/08/2026)

## Componentes Archivados (Legacy/Unused)

Los siguientes componentes fueron movidos a `landing-next/src/components/archived/` el 24/08/2026:
- Hero.tsx (reemplazado por HeroPremium)
- SegmentSelector.tsx (reemplazado por SegmentSelectorPremium)
- SegmentSelectorGamified.tsx (no usado, contiene emojis)
- InteractiveDemo.tsx (eliminado según FLUJO_PRINCIPAL.md)
- CTAFinal.tsx (reemplazado por CTAPremium)
- Downloads.tsx (eliminado según FLUJO_PRINCIPAL.md)
- FAQ.tsx (eliminado según FLUJO_PRINCIPAL.md)
- Comparison.tsx (no usado actualmente)
- Testimonials.tsx (reemplazado por SocialProofReal)
- UseCases.tsx (no usado actualmente)
- Features.tsx (no usado como componente standalone)

**Nota:** El barrel file `index.ts` se regenera automáticamente con `npx tsx scripts/auto-organization/generate-barrels.ts landing-next/src/components/sections`

## Próximos Pasos

1. Verificar que no existan más elementos innecesarios en otras páginas
2. Asegurar que todas las CTAs sean coherentes con el modelo de negocio
3. Verificar que el footer sea consistente en todas las páginas
4. Probar el flujo completo de usuario en los 3 segmentos
5. Actualizar cualquier documentación técnica que haga referencia a elementos eliminados

## 🔄 Prácticas de Actualización de Documentación

### Responsabilidad del Desarrollador
**CUANDO SE ACTUALIZA CÓDIGO, SIEMPRE ACTUALIZAR DOCUMENTACIÓN.**

### Flujo de Trabajo Correcto:
1. **Modifico código** → 2. **Actualizo MODELO_DEFITIVO.md** → 3. **Actualizo FLUJO_PRINCIPAL.md** → 4. **Verifico coherencia**

### Errores que NO deben repetirse:
- ❌ Actualizar código sin actualizar documentación
- ❌ Crear componentes duplicados (Footer + FooterPremium)
- ❌ Cambiar paleta de colores sin documentar
- ❌ Agregar elementos que violan las reglas de coherencia
- ❌ No revisar archivos relacionados antes de hacer cambios

### Check-list antes de cualquier cambio:
- [ ] ¿Esto afecta otros archivos? (buscar referencias con grep)
- [ ] ¿Está alineado con MODELO_DEFITIVO.md?
- [ ] ¿Rompe alguna regla de coherencia?
- [ ] ¿Necesito actualizar este documento?
- [ ] ¿Hay componentes obsoletos que eliminar?
- [ ] ¿Mantiene la paleta slate-700/slate-800?
- [ ] ¿Sin emojis en UI profesional?
- [ ] ¿Sin terminología técnica expuesta?

### Cambios que requieren actualización obligatoria:
- ✅ Nuevos segmentos o landings
- ✅ Cambios en modelo de negocio o precios
- ✅ Modificaciones en flujo de usuario
- ✅ Cambios en arquitectura técnica
- ✅ Actualizaciones de componentes compartidos (Header, Footer)
- ✅ Cambios en terminología o nomenclatura
- ✅ Modificaciones en paleta de colores
- ✅ Creación o eliminación de componentes
- ✅ Cambios en estructura de navegación

### Comandos de verificación obligatorios:
```bash
# Buscar referencias a componentes antes de eliminar
grep -r "Footer" src/app/ --include="*.tsx" --include="*.ts"

# Buscar paleta de colores para verificar consistencia
grep -r "text-blue-600\|text-green-600\|text-purple-600" src/app/ --include="*.tsx"

# Buscar terminología técnica expuesta
grep -r "cloud-first\|on-prem\|Local-First" src/app/ --include="*.tsx"
```

### Referencias cruzadas que mantener:
- Landing principal → /page.tsx (HeroPremium, SegmentSelectorPremium, BenefitsPremium, CTAPremium, FooterPremium)
- Familias → /families/page.tsx (Header, FooterPremium)
- Escuelas → /schools/page.tsx (Header, FooterPremium)
- Empresas → /enterprise/page.tsx (Header, FooterPremium)
- Tech-startups → /tech-startups/page.tsx (Header, FooterPremium, subsegmento)
- Blog → /blog/page.tsx y /blog/[slug]/page.tsx (Header, FooterPremium)
- Legal → /privacy/page.tsx, /terms/page.tsx, etc. (Header, FooterPremium)
- FooterPremium → Único footer en todo el sitio (Footer viejo eliminado)
- Header → Navegación por 3 segmentos + CTA "Probar Premium 30 Días"

### Archivos centrales de referencia:
- **MODELO_DEFITIVO.md**: Modelo de negocio, segmentos, precios, reglas de coherencia
- **FLUJO_PRINCIPAL.md**: Estructura de navegación, experiencia premium, componentes activos
- **MERCADO_PAGO_INTEGRATION.md**: Especificación técnica de pagos (familias)