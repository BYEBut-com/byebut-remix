# Guía de Implementación de Prorrateo en Suscripciones

## 📋 ¿Qué es el Prorrateo?

El prorrateo (monto proporcional) es el cálculo del monto a cobrar cuando un cliente cambia de plan en medio de un período de facturación. Esto asegura que el cliente pague solo por el tiempo que usó cada plan.

### Ejemplo Práctico

**Escenario:**
- Cliente tiene plan básico ($10/mes) con 15 días restantes
- Cambia a plan premium ($20/mes)
- Prorrateo calcula el monto justo del cambio

**Cálculo:**
- Valor diario plan básico: $10 ÷ 30 = $0.33/día
- Valor diario plan premium: $20 ÷ 30 = $0.67/día
- Diferencia diaria: $0.67 - $0.33 = $0.34/día
- Prorrateo total: $0.34 × 15 días = $5.10

**Resultado:** Cliente paga $5.10 por el upgrade de los 15 días restantes.

## 🎯 Casos de Uso para ByeBut

### 1. Upgrade de Plan Familiar
- **Desde:** Plan Familiar Básico (4 dispositivos)
- **Hasta:** Plan Familiar Premium (8 dispositivos)
- **Momento:** Cualquier momento del período de facturación

### 2. Downgrade de Plan Enterprise
- **Desde:** Plan Enterprise Gold (50 usuarios)
- **Hasta:** Plan Enterprise Silver (25 usuarios)
- **Momento:** Fin de período (o prorrateo con crédito)

### 3. Cambio de Ciclo de Facturación
- **Desde:** Mensual
- **Hasta:** Anual
- **Momento:** Cualquier momento (con descuento proporcional)

## 🔧 Implementación Técnica

### 1. Configuración de Prorrateo en Mercado Pago

```typescript
// server/services/mercadoPago.ts
export async function updateSubscriptionWithProrating(params: {
  preapprovalId: string;
  newPlanId: string;
  reason: string;
  autoRecurring?: {
    frequency: number;
    frequencyType: 'months' | 'days';
    transactionAmount: number;
    currencyId: string;
  };
  proration?: boolean; // Activar prorrateo
}) {
  try {
    const { data, error } = await preapprovalPlan.update({
      id: params.preapprovalId,
      updateParams: {
        reason: params.reason,
        auto_recurring: params.autoRecurring,
        proration: params.prorating !== false, // Default true
      },
    });

    if (error) {
      console.error('[MercadoPago] Error updating subscription with prorating:', error);
      throw error;
    }

    return data;
  } catch (error) {
    console.error('[MercadoPago] Error in updateSubscriptionWithProrating:', error);
    throw error;
  }
}
```

### 2. Cálculo de Prorrateo Custom

```typescript
// server/services/proratingService.ts
export interface ProratingCalculation {
  oldPlan: {
    id: string;
    amount: number;
    periodEnd: string;
  };
  newPlan: {
    id: string;
    amount: number;
  };
  calculation: {
    daysRemaining: number;
    oldPlanDailyRate: number;
    newPlanDailyRate: number;
    dailyDifference: number;
    proratedAmount: number;
    creditIfDowngrade: number;
  };
}

export async function calculateProrating(
  subscriptionId: string,
  newPlanId: string
): Promise<ProratingCalculation> {
  // Get current subscription
  const { data: subscription } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('id', subscriptionId)
    .single();

  if (!subscription) {
    throw new Error('Subscription not found');
  }

  // Get plan pricing
  const oldPlanAmount = subscription.amount || 0;
  const newPlanAmount = await getPlanAmount(newPlanId);

  // Calculate days remaining
  const periodEnd = new Date(subscription.current_period_ends_at);
  const now = new Date();
  const daysRemaining = Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  // Calculate daily rates
  const daysInPeriod = 30; // Assuming 30-day billing cycle
  const oldPlanDailyRate = oldPlanAmount / daysInPeriod;
  const newPlanDailyRate = newPlanAmount / daysInPeriod;

  // Calculate prorated amount
  const dailyDifference = newPlanDailyRate - oldPlanDailyRate;
  const proratedAmount = dailyDifference * daysRemaining;

  // If downgrade, calculate credit
  const creditIfDowngrade = dailyDifference < 0 ? Math.abs(proratedAmount) : 0;

  return {
    oldPlan: {
      id: subscription.mp_preapproval_id || '',
      amount: oldPlanAmount,
      periodEnd: subscription.current_period_ends_at,
    },
    newPlan: {
      id: newPlanId,
      amount: newPlanAmount,
    },
    calculation: {
      daysRemaining,
      oldPlanDailyRate,
      newPlanDailyRate,
      dailyDifference,
      proratedAmount,
      creditIfDowngrade,
    },
  };
}
```

### 3. Endpoint de Cambio de Plan

```typescript
// server/routes/subscriptions.ts
router.post('/change-plan', requireAuth, async (req: Request, res: Response) => {
  try {
    const { subscriptionId, newPlanId, enableProrating = true } = req.body;
    const userId = req.user.id;

    // Calculate prorating
    const proratingCalc = await calculateProrating(subscriptionId, newPlanId);

    // Update subscription in Mercado Pago
    const updatedSubscription = await updateSubscriptionWithProrating({
      preapprovalId: proratingCalc.oldPlan.id,
      newPlanId: proratingCalc.newPlan.id,
      reason: `Plan change by user ${userId}`,
      autoRecurring: {
        frequency: 1,
        frequencyType: 'months',
        transactionAmount: proratingCalc.newPlan.amount,
        currencyId: 'UYU',
      },
      proration: enableProrating,
    });

    // Update local subscription
    await supabaseAdmin
      .from('subscriptions')
      .update({
        amount: proratingCalc.newPlan.amount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId);

    // Log the change
    await supabaseAdmin.from('subscription_changes').insert({
      subscription_id: subscriptionId,
      user_id: userId,
      old_plan_id: proratingCalc.oldPlan.id,
      new_plan_id: proratingCalc.newPlan.id,
      prorated_amount: proratingCalc.calculation.proratedAmount,
      credit_amount: proratingCalc.calculation.creditIfDowngrade,
      enabled_prorating: enableProrating,
      created_at: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      subscription: updatedSubscription,
      prorating: proratingCalc,
    });
  } catch (error) {
    console.error('[Subscriptions] Error changing plan:', error);
    res.status(500).json({
      error: 'PLAN_CHANGE_FAILED',
      message: error instanceof Error ? error.message : 'Failed to change plan',
    });
  }
});
```

## 📊 Estrategias de Prorrateo

### 1. Prorrateo Inmediato (Immediate Prorating)

**Características:**
- El cambio se aplica inmediatamente
- El cliente paga la diferencia proporcional
- Ideal para upgrades urgentes

**Ventajas:**
- Acceso inmediato a nuevas features
- Flujo simple y transparente
- Mejor UX para upgrades

**Desventajas:**
- Puede generar pagos adicionales pequeños
- Más complejo para downgrades

**Uso en ByeBut:**
- ✅ Upgrades de plan familiar
- ✅ Adición de dispositivos
- ✅ Cambios urgentes

### 2. Prorrateo al Final del Período (End-of-Period Prorating)

**Características:**
- El cambio se aplica al final del período actual
- No hay cobros adicionales inmediatos
- Crédito para downgrades

**Ventajas:**
- Sin pagos inesperados
- Más simple administrativamente
- Créditos para downgrades

**Desventajas:**
- Retraso en acceso a features
- Confusión de cliente sobre cuándo aplica

**Uso en ByeBut:**
- ✅ Downgrades de plan enterprise
- ✅ Cambios de ciclo de facturación
- ✅ Reducciones de dispositivos

### 3. Sin Prorrateo (No Prorating)

**Características:**
- El cambio se aplica al inicio del próximo período
- Sin cobros o créditos intermedios
- Plan completo por período completo

**Ventajas:**
- Más simple de implementar
- Sin cálculos complejos
- Sin fricción de pago

**Desventajas:**
- Período de espera para cambios
- No ideal para upgrades urgentes

**Uso en ByeBut:**
- Cambios administrativos
- Promociones especiales
- Pruebas de nuevos planes

## 🎨 UI/UX para Cambio de Plan

### Pantalla de Cambio de Plan

```tsx
// landing-next/src/components/PlanChangeModal.tsx
interface PlanChangeModalProps {
  currentPlan: Plan;
  targetPlan: Plan;
  subscriptionId: string;
}

export function PlanChangeModal({ currentPlan, targetPlan, subscriptionId }: PlanChangeModalProps) {
  const [proratingCalc, setProratingCalc] = useState<ProratingCalculation | null>(null);
  const [enableProrating, setEnableProrating] = useState(true);

  useEffect(() => {
    calculateProrating(subscriptionId, targetPlan.id).then(setProratingCalc);
  }, [subscriptionId, targetPlan.id]);

  if (!proratingCalc) return <LoadingSpinner />;

  const isUpgrade = targetPlan.amount > currentPlan.amount;
  const additionalCost = proratingCalc.calculation.proratedAmount;
  const credit = proratingCalc.calculation.creditIfDowngrade;

  return (
    <Modal>
      <ModalHeader>
        Cambiar a {targetPlan.name}
      </ModalHeader>
      <ModalBody>
        <PlanComparison 
          currentPlan={currentPlan} 
          targetPlan={targetPlan} 
        />
        
        <ProratingSection>
          <h3>Prorrateo</h3>
          <Switch 
            checked={enableProrating}
            onChange={setEnableProrating}
            label="Aplicar prorrateo inmediato"
          />
          
          {enableProrating && (
            <ProratingDetails>
              {isUpgrade ? (
                <CostBreakdown>
                  <div>Días restantes: {proratingCalc.calculation.daysRemaining}</div>
                  <div>Costo adicional: ${additionalCost.toFixed(2)}</div>
                  <div>Se cobrará hoy: ${additionalCost.toFixed(2)}</div>
                </CostBreakdown>
              ) : (
                <CreditBreakdown>
                  <div>Días restantes: {proratingCalc.calculation.daysRemaining}</div>
                  <div>Crédito aplicado: ${credit.toFixed(2)}</div>
                  <div>Se aplicará al próximo pago</div>
                </CreditBreakdown>
              )}
            </ProratingDetails>
          )}
          
          {!enableProrating && (
            <NoProratingInfo>
              El cambio se aplicará al inicio del próximo período
              ({formatDate(proratingCalc.oldPlan.periodEnd)})
            </NoProratingInfo>
          )}
        </ProratingSection>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button onClick={() => handlePlanChange(enableProrating)}>
          {isUpgrade ? 'Actualizar Plan' : 'Cambiar Plan'}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
```

## 💾 Base de Datos

### Tabla de Cambios de Suscripción

```sql
-- supabase/migrations/YYYYMMDD_add_subscription_changes.sql
CREATE TABLE subscription_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  old_plan_id TEXT NOT NULL,
  new_plan_id TEXT NOT NULL,
  old_amount DECIMAL(10,2) NOT NULL,
  new_amount DECIMAL(10,2) NOT NULL,
  prorated_amount DECIMAL(10,2) DEFAULT 0,
  credit_amount DECIMAL(10,2) DEFAULT 0,
  enabled_prorating BOOLEAN DEFAULT true,
  change_type TEXT NOT NULL, -- 'upgrade', 'downgrade', 'same_tier'
  change_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  processed_at TIMESTAMP WITH TIME ZONE,
  
  CONSTRAINT check_positive_amounts CHECK (
    old_amount >= 0 AND new_amount >= 0
  )
);

CREATE INDEX idx_subscription_changes_subscription ON subscription_changes(subscription_id);
CREATE INDEX idx_subscription_changes_user ON subscription_changes(user_id);
CREATE INDEX idx_subscription_changes_created ON subscription_changes(created_at DESC);
```

## 📈 Métricas y Monitoreo

### KPIs de Prorrateo

**Tasa de Cambios con Prorrateo:**
- Objetivo: 70% de cambios usan prorrateo
- Métrica: `(cambios_con_prorrateo / total_cambios) * 100`

**Valor Promedio de Prorrateo:**
- Objetivo: < $5 por cambio
- Métrica: `sum(prorated_amount) / count(*)`

**Tasa de Upgrades vs Downgrades:**
- Objetivo: 80% upgrades, 20% downgrades
- Métrica: `upgrades / downgrades`

**Satisfacción del Cliente:**
- Objetivo: > 4.5/5 en cambios de plan
- Métrica: Encuestas post-cambio

### Dashboard de Prorrateo

```typescript
// server/services/analytics.ts
export async function getProratingMetrics(startDate: Date, endDate: Date) {
  const { data } = await supabaseAdmin
    .from('subscription_changes')
    .select('*')
    .gte('created_at', startDate.toISOString())
    .lte('created_at', endDate.toISOString());

  const totalChanges = data.length;
  const proratingEnabled = data.filter(c => c.enabled_prorating).length;
  const upgrades = data.filter(c => c.new_amount > c.old_amount).length;
  const downgrades = data.filter(c => c.new_amount < c.old_amount).length;
  const avgProratedAmount = data.reduce((sum, c) => sum + (c.prorated_amount || 0), 0) / totalChanges;

  return {
    totalChanges,
    proratingRate: (proratingEnabled / totalChanges) * 100,
    upgradeRate: (upgrades / totalChanges) * 100,
    downgradeRate: (downgrades / totalChanges) * 100,
    avgProratedAmount,
  };
}
```

## ⚠️ Consideraciones Importantes

### 1. Edge Cases

**Cambio en último día del período:**
- Prorrateo sería mínimo ($0.01 - $0.10)
- Configurar umbral mínimo para evitar micro-pagos
- Opción: aplicar cambio sin prorrateo

**Cambio a plan gratuito:**
- Prorrateo negativo (crédito completo)
- Crédito aplicado a futuros pagos
- Considerar política de reembolso

**Múltiples cambios en un período:**
- Calcular prorrateo acumulado
- Evitar doble cobro
- Documentar cada cambio

### 2. Compliance y Fiscal

**Facturación:**
- Emitir factura por prorrateo
- Incluir en reporte fiscal
- Mantener rastro de auditoría

**Reembolsos:**
- Política clara para reembolsos de prorrateo
- Proceso de aprobación
- Tiempos de procesamiento

### 3. Soporte al Cliente

**Explicación clara:**
- Visualizar cálculo de prorrateo
- Mostrar fechas exactas
- Explicar impacto en facturación

**Escalaciones:**
- Disputas de prorrateo
- Ajustes manuales
- Créditos de cortesía

## 📝 Checklist de Implementación

### Backend
- [ ] Implementar función de cálculo de prorrateo
- [ ] Crear endpoint de cambio de plan
- [ ] Integrar con Mercado Pago prorating API
- [ ] Crear tabla de cambios de suscripción
- [ ] Implementar logging de cambios

### Frontend
- [ ] Crear modal de cambio de plan
- [ ] Implementar visualización de prorrateo
- [ ] Agregar toggle de prorrateo
- [ ] Mostrar fechas de aplicación
- [ ] Implementar confirmación de cambio

### Base de Datos
- [ ] Crear tabla subscription_changes
- [ ] Agregar índices de performance
- [ ] Implementar migración
- [ ] Configurar constraints

### Testing
- [ ] Probar upgrade con prorrateo
- [ ] Probar downgrade con crédito
- [ ] Probar cambio sin prorrateo
- [ ] Probar edge cases (último día, múltiples cambios)
- [ ] Probar integración con Mercado Pago

### Documentación
- [ ] Documentar políticas de prorrateo
- [ ] Crear guía para soporte
- [ ] Documentar casos edge
- [ ] Crear FAQ para clientes

## 🎯 Resumen de Beneficios

**Para ByeBut:**
- Flexibilidad en gestión de planes
- Mejor experiencia de cliente
- Incremento en upgrades (más revenue)
- Transparencia en cambios

**Para Clientes:**
- Pagos justos y proporcionales
- Flexibilidad en ajuste de plan
- Claridad en costos
- Sin sorpresas en facturación

La implementación de prorrateo en ByeBut proporciona una experiencia flexible y justa para cambios de plan, mejorando la satisfacción del cliente y aumentando la conversión de upgrades.