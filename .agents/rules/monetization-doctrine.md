# Doctrina de Monetización de ByeBut (Monetization Doctrine)

> **Regla permanente para todos los agentes y desarrolladores que trabajen en ByeBut.**  
> Esta doctrina rige cada decisión de diseño de oferta, flujo de onboarding, paywalls y estructura de precios.

---

## 1. Principio Fundamental: Conversión > Acumulación de Features

No construimos más producto para justificar cobros; diseñamos momentos precisos de conversión donde el valor ya fue experimentado y el techo de uso es inevitable.

```
Aha en Sesión 1 → Free con Techo → Paywall Post-Aha + Contextual → Anual Default
```

- **Freemium infinito**: ~2% de conversión (inviable sin volumen masivo).
- **Hard / Smart Paywall después del Aha**: ~10–12% (5–6× más rápido en revenue por install).
- **Plan Anual como Default**: Maximiza flujo de caja inicial, LTV y retención a 60 días.

---

## 2. Los Dos Paywalls Obligatorios

Cualquier flujo de usuario debe pasar por esta secuencia:

### 2.1 Paywall Post-Aha (Fin del Onboarding)

- **Momento**: Inmediatamente después de que el padre/madre configuró la familia, vinculó el primer dispositivo y vio el primer reporte o regla activa (el "Aha!").
- **Ubicación**: `components/onboarding/OnboardingPaywall.tsx` en `FamilyOnboardingWizard.tsx`.
- **Comportamiento**: Presenta 3 planes (Anual destacado como default, Mensual, Lifetime). Permite continuar con el plan Free pero dejando en claro las restricciones que asume.

### 2.2 Paywalls Contextuales (En el Momento del Dolor)

- **Momento**: Cuando el usuario intenta una acción que supera el techo del plan Free.
- **Ubicación**: `components/dashboard/PaywallContextual.tsx` vía hook `usePaywall.ts`.
- **Triggers**:
  - `device_limit`: Intentar vincular un 2º dispositivo.
  - `history_limit`: Intentar consultar actividad más allá de 7 días.
  - `schedule_limit`: Intentar crear más de 1 horario o curfew personalizado.
  - `report_daily`: Intentar acceder a desgloses diarios en lugar de semanales.
  - `advanced_filter`: Intentar activar categorías avanzadas de IA local.

---

## 3. Límites Canónicos del Plan Free (`FREE_LIMITS`)

Definidos estrictamente en `landing-next/src/lib/lib/pricing.ts`:

- **Dispositivos**: Máximo 1 (`maxDevices: 1`).
- **Historial**: Máximo 7 días (`historyDays: 7`).
- **Horarios / Reglas**: Máximo 1 horario activo (`maxSchedules: 1`).
- **Reportes**: Semanales únicamente (`reportFrequency: 'weekly'`).
- **Filtrado**: Básico (`contentFilter: 'basic'`).

> ❌ **PROHIBIDO**: Aumentar los límites de Free en código de producto sin aprobación explícita de negocio. El plan Free es una muestra de valor, no un servicio infinito.

---

## 4. Estructura de Precios y Fuente Única de Verdad

1. **`landing-next/src/lib/lib/pricing.ts`** es la **ÚNICA** fuente de verdad de precios en todo el monorepo.
2. Prohibido hardcodear números como `$9.99`, `$49.99`, etc., en componentes aislados.
3. **Estructura Familiar Canónica**:
   - **Plan Anual**: $49.99/año ($4.16/mes) — **DEFAULT SIEMPRE**.
   - **Plan Mensual**: $5.99/mes.
   - **Plan Lifetime (Para Siempre)**: $99.99 pago único (captura entre un 15% y 25% de usuarios que rechazan suscripciones recurrentes).
   - **Trial**: 7 días sin cargo en suscripciones.

---

## 5. Reglas de Copywriting para Paywalls

- **El copy habla del problema resuelto de inmediato**, NO de "desbloquear Pro" ni "ser miembro Gold".
- ❌ _"Actualizá a Pro para más funciones"_
- ✅ _"El plan Free cubre 1 dispositivo. Protegé todos los dispositivos de tu familia sin límites."_
- ❌ _"Suscribite para ver el historial"_
- ✅ _"Tu historial completo está listo. No pierdas patrones del mes."_
- El botón de descarte debe recordar el costo de oportunidad:
  - ❌ _"No gracias"_ / _"Quizás luego"_
  - ✅ _"Continuar con el plan Free (1 dispositivo)"_
