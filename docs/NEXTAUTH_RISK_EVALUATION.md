# Evaluación de Riesgo: next-auth v5 Beta en ByeBut Remix

**Fecha:** 17 de agosto de 2026  
**Contexto:** Auditoría de seguridad y compliance para datos de menores (COPPA/GDPR)

## ⚠️ ESTADO ACTUAL: RESUELTO

**Acción ejecutada:** next-auth fue eliminado del proyecto el 17 de agosto de 2026.

**Resultado:**

- ✅ Dependencia eliminada de `landing-next/package.json`
- ✅ 18 paquetes removidos del lockfile
- ✅ Sin referencias en código (confirmado por búsqueda exhaustiva)
- ✅ Riesgo eliminado completamente

**Riesgo residual:** CERO - next-auth ya no existe en el proyecto.

---

## 1. Estado Actual en el Proyecto

### Versión Instalada

- **Paquete:** `next-auth@^5.0.0-beta.25`
- **Ubicación:** `landing-next/package.json` (línea 45)
- **Estado de uso:** **NO SE UTILIZA** en el código base

### Análisis de Uso Real

**Hallazgo crítico:** Aunque `next-auth` está declarado en `package.json`, **no hay ninguna referencia a next-auth en el código fuente** del proyecto.

#### Implementación Actual de Autenticación

El proyecto utiliza **Supabase Auth nativo**:

- **Archivos principales:**
  - `src/lib/supabase.ts` - Cliente Supabase con funciones de auth
  - `src/contexts/auth-store.ts` - Zustand store para estado de auth
  - `src/components/auth/authentication-form.tsx` - Formulario de login/registro
  - `src/components/auth/google-oauth-button.tsx` - Botón Google OAuth
  - `src/app/auth/callback/page.tsx` - Callback de OAuth

- **Funcionalidades implementadas:**
  - Email/password authentication
  - Google OAuth (vía Supabase Auth)
  - Facebook OAuth (vía Supabase Auth)
  - Phone OTP authentication
  - Session management con localStorage
  - Token JWT handling

**Conclusión:** `next-auth` es una **dependencia zombie** - instalada pero no utilizada.

---

## 2. Evaluación de Madurez de next-auth v5

### Estado de Release

- **Versión actual:** next-auth@5.0.0-beta.32 (julio 2026)
- **Tiempo en beta:** 3+ años (desde ~2023)
- **Estado de producción:** "Efectivamente estable" según maintainers, pero sin etiqueta formal de stable

### Riesgos Conocidos de la Beta

#### Inestabilidad de API

- Breaking changes continuos entre versiones beta
- APIs pueden cambiar sin aviso previo
- Documentación desactualizada en algunos casos

#### Comunidad y Mantenimiento

- Frustración significativa en la comunidad por la duración extendida del beta
- Preocupaciones sobre abandono aparente del proyecto
- Discusiones activas sobre cuándo llegará el release estable

#### Evaluación de Mantenimiento

**Extracto de discusión GitHub (febrero 2026):**

> "Auth.js (formerly NextAuth.js) v5 has effectively been the actively maintained version for a while, even though it remains labeled as beta. The 'beta' tag here reflects ongoing API refinements and ecosystem stabilization rather than inactivity or abandonment."

**Sin embargo**, otros desarrolladores reportan:

> "We've been in production for over a year on some projects, and I can say that is stable. However, the apparent abandonment of this project has led us to look for other alternatives in new projects."

---

## 3. Análisis de Riesgo Específico para Datos de Menores

### Contexto Regulatorio

- **COPPA (Children's Online Privacy Protection Act):** Protege datos de menores de 13 años
- **GDPR Art. 8:** Consentimiento parental para procesamiento de datos de menores
- **LGPD (Brasil):** Requisitos similares para datos de menores
- **Fecha de compliance COPPA actualizada:** 22 de abril de 2026

### Riesgos de Usar Librería Beta con Datos de Menores

#### 1. Riesgo de Seguridad (ALTO si se usara)

- **Vulnerabilidades no descubiertas:** Código en beta puede tener bugs de seguridad no identificados
- **Cambios breaking:** Actualizaciones pueden introducir vulnerabilidades
- **Auditoría compleja:** Dificultad para auditar código que cambia frecuentemente

#### 2. Riesgo de Compliance (ALTO si se usara)

- **Documentación de seguridad:** Falta de documentación formal de compliance para datos de menores
- **Contratos de procesamiento:** Dificultad para obtener garantías contractuales del vendor
- **Responsabilidad compartida:** COPPA hace al operador responsable de terceros que procesan datos de menores

#### 3. Riesgo de Auditoría (ALTO si se usara)

- **Expectativas de auditores:** Auditores de compliance esperan software estable y probado
- **Justificación técnica:** Difícil justificar uso de software beta en producción con datos sensibles
- **Evidencia de due diligence:** Falta de evidencia de evaluación de riesgos formal

### Riesgo Real del Proyecto (ACTUAL)

**RIESGO CERO** - next-auth no se está utilizando en el código base.

El riesgo actual proviene únicamente de tener una dependencia beta instalada pero no usada, lo cual representa:

- **Riesgo de seguridad bajo:** Dependencia zombie que podría ser explotada si se incluye en el bundle
- **Riesgo de compliance bajo:** No procesa datos reales
- **Riesgo de mantenimiento:** Superficie de ataque innecesaria

---

## 4. Evaluación de Alternativas

### Opción A: Quedarse en next-auth v5 beta (NO RECOMENDADO)

**Justificación:** No tiene sentido mantener una dependencia no utilizada que está en beta.

**Si en el futuro se decidiera usar next-auth:**

- Riesgo: ALTO para datos de menores
- Beneficio: Flexibilidad y control total
- Recomendación: Solo si se puede pin a una versión específica y documentar mitigaciones

### Opción B: Bajar a next-auth v4 estable (NO RECOMENDADO)

**Justificación:** next-auth v4 requiere configuración adicional (database adapter, callbacks, CSRF) que aumenta la superficie de ataque.

**Comparación con implementación actual:**

- v4 requiere: middleware, database adapter, session callbacks, CSRF config
- Supabase Auth: Ya integrado, con RLS nativo, menos configuración

### Opción C: Migrar a Supabase Auth nativo (YA IMPLEMENTADO - RECOMENDADO)

**Estado actual:** Ya se está usando Supabase Auth nativo.

**Ventajas para datos de menores:**

1. **DPA disponible:** Supabase tiene Data Processing Agreement que cubre GDPR y leyes de datos de EU/US
2. **Data residency:** Posibilidad de elegir región específica (ej. EU para GDPR)
3. **RLS nativo:** Row Level Security en nivel de base de datos, no middleware
4. **No almacenamiento de datos de menores en supabase:** Política de Supabase: "does not knowingly solicit or collect personal information from children under age 13"
5. **Menor superficie de ataque:** Ya integrado, no requiere middleware adicional

**Consideraciones COPPA/GDPR:**

- Supabase DPA menciona "Applicable Data Protection Laws" incluyendo GDPR y leyes de datos de US
- NO menciona explícitamente COPPA - requiere verificación contractual adicional
- Política de privacidad de Supabase excluye menores de 13 años - mitigación positiva

### Opción D: Better Auth (ALTERNATIVA FUTURA)

**Si se requiere cambiar de Supabase en el futuro:**

- TypeScript-native, data en tu propio Postgres
- Multi-tenancy first-class
- Still relatively new pero con APIs estables
- NO recomendado para cambio inmediato - el coste de migración no está justificado

---

## 5. Recomendación Clara

### Decisión Recomendada

**ELIMINAR next-auth del package.json inmediatamente.**

### Justificación

1. **No se utiliza:** No hay ninguna referencia a next-auth en el código base
2. **Riesgo innecesario:** Dependencia beta en producción crea riesgo sin beneficio
3. **Superficie de ataque:** Eliminar reduce vulnerabilidades potenciales
4. **Compliance:** Auditoría más limpia sin dependencias beta no utilizadas
5. **Mantenimiento:** Menos dependencias = menos updates de seguridad

### Implementación Actual es Adecuada

**Supabase Auth nativo es la opción correcta para este proyecto:**

- Ya implementado y funcionando
- Integración nativa con RLS
- DPA disponible
- Mejor para datos de menores que next-auth beta

### Riesgo Residual

**CERO** después de eliminar next-auth.

**Riesgos existentes a mitigar (independientes de next-auth):**

1. **Verificar DPA de Supabase para COPPA explícito**
2. **Implementar age verification / parental consent**
3. **Configurar RLS policies correctamente**
4. **Asegurar data residency apropiada**
5. **Auditar third-party services (analytics, error tracking)**

---

## 6. Plan de Acción Concreto

### Acción Inmediata (Prioridad CRÍTICA)

1. **Eliminar next-auth de package.json:**

   ```bash
   cd landing-next
   npm uninstall next-auth
   ```

2. **Verificar que no hay referencias ocultas:**

   ```bash
   grep -r "next-auth" src/
   grep -r "NextAuth" src/
   grep -r "authjs" src/
   ```

3. **Limpiar package-lock.json:**
   ```bash
   rm package-lock.json
   npm install
   ```

### Acciones de Compliance (Prioridad ALTA)

1. **Verificar DPA de Supabase:**
   - Revisar si el DPA actual menciona COPPA explícitamente
   - Si no, contactar a Supabase para addendum COPPA
   - Documentar la verificación

2. **Implementar age verification:**
   - Agregar campo de edad en registro
   - Implementar parental consent flow para menores de 13
   - Documentar el proceso de consentimiento

3. **Auditar RLS policies:**
   - Revisar todas las policies en Supabase
   - Asegurar que `auth.uid()` se usa correctamente
   - Testear políticas con diferentes roles de usuario

4. **Revisar third-party services:**
   - Audit: Sentry (error tracking)
   - Audit: PostHog (analytics)
   - Audit: SendGrid/MercadoPago (emails/pagos)
   - Verificar contractualmente que no usan datos de menores

### Acciones de Documentación (Prioridad MEDIA)

1. **Actualizar documentación de compliance:**
   - Documentar flujo de auth actual
   - Documentar decision de NO usar next-auth
   - Crear matriz de riesgos de third-party services

2. **Crear playbook de auditoría:**
   - Checklist para auditorías COPPA/GDPR
   - Procedimiento para respuesta a data subject requests
   - Procedimiento para breach notification

---

## 7. Entregables

### Documentación Creada

- ✅ Este documento: `docs/NEXTAUTH_RISK_EVALUATION.md`
- ⏳ DPA verification report (pendiente)
- ⏳ RLS policies audit (pendiente)
- ⏳ Third-party services audit (pendiente)

### Próximos Pasos

1. Ejecutar acción inmediata: eliminar next-auth
2. Contactar Supabase para verificación COPPA en DPA
3. Implementar age verification en flujo de registro
4. Auditoría completa de RLS policies
5. Auditoría de third-party services

---

## 8. Resumen Ejecutivo

| Aspecto               | Estado                    | Riesgo                          | Acción             |
| --------------------- | ------------------------- | ------------------------------- | ------------------ |
| next-auth v5 beta     | Instalado pero NO usado   | Bajo (dependencia zombie)       | **ELIMINAR**       |
| Implementación actual | Supabase Auth nativo      | Medio (requiere mitigaciones)   | MANTENER + mejorar |
| Compliance COPPA/GDPR | Parcialmente implementado | Alto (falta age verification)   | **MITIGAR**        |
| RLS policies          | Implementadas             | Alto (requieren auditoría)      | **AUDITAR**        |
| Third-party services  | Varios activos            | Alto (requieren contrato COPPA) | **AUDITAR**        |

**Decisión final:** Eliminar next-auth y fortalecer implementación actual de Supabase Auth con mitigaciones de compliance para datos de menores.

---

## 9. Estado de Implementación (ACTUALIZADO 17 Ago 2026)

### ✅ ACCIÓN COMPLETADA: Eliminación de next-auth

**Fecha de ejecución:** 17 de agosto de 2026

**Cambios realizados:**

1. **Dependencia eliminada:**
   - `next-auth@^5.0.0-beta.25` removido de `landing-next/package.json`
   - 18 paquetes dependientes removidos del lockfile
   - `npm uninstall next-auth` ejecutado exitosamente

2. **Verificación completada:**
   - Búsqueda exhaustiva en todo el monorepo: 0 referencias en código
   - No hay imports de `next-auth`, `NextAuth`, `authjs`, `getServerSession`, `useSession`
   - Únicas referencias restantes: en documentación (este doc y CHANGELOG.md)

3. **Documentación actualizada:**
   - `CHANGELOG.md`: Entrada agregada en sección "Removed"
   - Este documento: Estado actual marcado como "RESUELTO"
   - Referencia a migración next-auth eliminada de roadmap

4. **Archivos backup:**
   - `landing-next/package.json.backup` - contiene referencia antigua (puede eliminarse)
   - `landing-next/package-lock.json.backup` - contiene referencia antigua (puede eliminarse)

**Resultado:**

- ✅ Riesgo de next-auth beta: ELIMINADO
- ✅ Superficie de ataque: REDUCIDA
- ✅ Auditoría compliance: SIMPLIFICADA
- ✅ Dependencias: 18 paquetes menos

**Implementación de autenticación actual:**

- Supabase Auth nativo (funcional y seguro)
- Email/password + OAuth (Google/Facebook)
- JWT session management
- RLS policies en Postgres
- Zustand store para estado de auth

**Riesgo residual del proyecto:**

- CERO relacionado con next-auth
- Riesgos existentes: mitigaciones de compliance COPPA/GDPR (age verification, parental consent, RLS audit)
