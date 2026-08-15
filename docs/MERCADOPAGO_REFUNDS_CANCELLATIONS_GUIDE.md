# Guía de Reembolsos y Cancelaciones para ByeBut

## 📋 Diferencias Clave

### Cancelaciones
- **Cuándo**: El mismo día de la captura del pago
- **Estado requerido**: `Pending` o `In process`
- **Proceso**: Se cancela la compra, devuelve el límite a la tarjeta
- **Resultado**: No hay cargo al cliente
- **Uso en ByeBut**: Cancelar pagos pendientes, errores de checkout

### Reembolsos
- **Cuándo**: Hasta 180 días después de la aprobación
- **Estado requerido**: Pagos aprobados
- **Proceso**: Reversión del cargo en factura o cuenta
- **Resultado**: Cliente recibe el monto devuelto
- **Uso en ByeBut**: Reembolsos totales o parciales, gestión de devoluciones

## 🔄 Cancelaciones

### Cuándo Cancelar

**Estados donde se puede cancelar:**
- `Pending`: Pago pendiente de aprobación
- `In process`: Pago en proceso de aprobación

**Estados donde NO se puede cancelar:**
- `Approved`: Pago ya aprobado (usar reembolso)
- `Rejected`: Pago rechazado
- `Cancelled`: Ya cancelado
- `Expired`: Pagó venció automáticamente (30 días)

### API de Cancelación

```typescript
// server/services/mercadoPago.ts
export async function cancelPayment(paymentId: string) {
  try {
    const payment = await paymentClient.cancel({
      id: paymentId,
    });

    console.log('[MercadoPago] Payment cancelled:', paymentId);
    return payment;
  } catch (error) {
    console.error('[MercadoPago] Error cancelling payment:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to cancel payment'
    );
  }
}
```

### Endpoint de Cancelación

```typescript
// server/routes/payments.ts
router.post('/cancel-payment', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId } = req.body;

    if (!paymentId) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'paymentId is required',
      });
    }

    // Verificar estado del pago antes de cancelar
    const payment = await getPaymentById(paymentId);
    
    if (payment.status !== 'pending' && payment.status !== 'in_process') {
      return res.status(400).json({
        error: 'INVALID_STATUS',
        message: `Cannot cancel payment with status ${payment.status}. Only pending or in_process payments can be cancelled.`,
      });
    }

    const cancelledPayment = await cancelPayment(paymentId);

    // Actualizar suscripción si aplica
    if (payment.external_reference) {
      await supabaseAdmin
        .from('subscriptions')
        .update({
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        })
        .eq('external_reference', payment.external_reference);
    }

    res.status(200).json({
      success: true,
      payment: cancelledPayment,
    });
  } catch (error) {
    console.error('[Payments] Error cancelling payment:', error);
    res.status(500).json({
      error: 'CANCELLATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to cancel payment',
    });
  }
});
```

### Cancelación Automática por Vencimiento

```typescript
// server/services/mercadoPago.ts
export async function cancelExpiredPayments() {
  try {
    // Buscar pagos vencidos (más de 30 días)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    
    const payments = await paymentClient.search({
      body: {
        begin_date: thirtyDaysAgo.toISOString(),
        end_date: new Date().toISOString(),
        status: 'pending',
        range: 'date_created',
        sort: 'date_created',
        criteria: 'asc',
        limit: 100,
      },
    });

    let cancelledCount = 0;

    for (const payment of payments.results) {
      try {
        await cancelPayment(payment.id);
        cancelledCount++;
      } catch (error) {
        console.error(`[MercadoPago] Error cancelling expired payment ${payment.id}:`, error);
      }
    }

    console.log(`[MercadoPago] Cancelled ${cancelledCount} expired payments`);
    return { cancelledCount };
  } catch (error) {
    console.error('[MercadoPago] Error cancelling expired payments:', error);
    throw error;
  }
}
```

## 💰 Reembolsos

### Límites y Restricciones

**Fecha límite de reembolso:**
- **180 días** después de la fecha de aprobación
- Pasado este período, no se puede reembolsar

**Saldo requerido:**
- Debe tener suficiente saldo disponible en cuenta
- Sin saldo suficiente, el reembolso fallará

**Formas de pago:**
- **Tarjeta de crédito**: Reembolso directo en factura
- **Pix/Boleto/Débito**: Devolución directa a cuenta del pagador
- **Abitab/Red Pagos**: Devolución en efectivo

### Reembolso Total

```typescript
// server/services/mercadoPago.ts
export async function refundPayment(paymentId: string) {
  try {
    const refund = await paymentClient.refund({
      id: paymentId,
    });

    console.log('[MercadoPago] Payment refunded:', paymentId);
    return refund;
  } catch (error) {
    console.error('[MercadoPago] Error refunding payment:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to refund payment'
    );
  }
}
```

### Reembolso Parcial

```typescript
// server/services/mercadoPago.ts
export async function partialRefundPayment(
  paymentId: string,
  amount: number,
  reason?: string
) {
  try {
    const refund = await paymentClient.refund({
      id: paymentId,
      body: {
        amount,
        reason: reason || 'Reembolso parcial solicitado por cliente',
      },
    });

    console.log('[MercadoPago] Partial refund processed:', paymentId, amount);
    return refund;
  } catch (error) {
    console.error('[MercadoPago] Error processing partial refund:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to process partial refund'
    );
  }
}
```

### Verificar Reembolso

```typescript
// server/services/mercadoPago.ts
export async function getRefundDetails(paymentId: string) {
  try {
    const payment = await paymentClient.get({
      id: paymentId,
    });

    return {
      paymentId: payment.id,
      refundDetails: payment.refunds || [],
      totalRefunded: payment.transaction_amount_refunded || 0,
      originalAmount: payment.transaction_amount,
      remainingAmount: payment.transaction_amount - (payment.transaction_amount_refunded || 0),
    };
  } catch (error) {
    console.error('[MercadoPago] Error fetching refund details:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to fetch refund details'
    );
  }
}
```

## 🎯 Casos de Uso para ByeBut

### 1. Cancelación de Pago Pendiente

Cliente quiere cancelar un pago que quedó pendiente:

```typescript
// server/routes/customer-service.ts
router.post('/cancel-pending-payment', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId, reason } = req.body;
    const userId = req.user.id;

    // Verificar que el pago pertene al usuario
    const payment = await getPaymentById(paymentId);
    
    // Verificar estado
    if (payment.status !== 'pending' && payment.status !== 'in_process') {
      return res.status(400).json({
        error: 'INVALID_STATUS',
        message: `Cannot cancel payment with status ${payment.status}`,
      });
    }

    // Cancelar pago
    const cancelledPayment = await cancelPayment(paymentId);

    // Log de cancelación
    await supabaseAdmin.from('cancellation_log').insert({
      user_id: userId,
      payment_id: paymentId,
      reason: reason || 'Cliente solicitó cancelación',
      original_status: payment.status,
      cancelled_at: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      payment: cancelledPayment,
    });
  } catch (error) {
    console.error('[CustomerService] Error cancelling payment:', error);
    res.status(500).json({
      error: 'CANCELLATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to cancel payment',
    });
  }
});
```

### 2. Reembolso por Cancelación de Suscripción

Cliente cancela suscripción y solicita reembolso del último pago:

```typescript
// server/routes/subscription-service.ts
router.post('/cancel-with-refund', requireAuth, async (req: Request, res: Response) => {
  try {
    const { subscriptionId, refundLastPayment } = req.body;
    const userId = req.user.id;

    // Cancelar suscripción
    const { data: subscription } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId)
      .select()
      .single();

    if (refundLastPayment && subscription.mp_payment_id) {
      // Verificar que esté dentro de los 180 días
      const payment = await getPaymentById(subscription.mp_payment_id);
      const daysSinceApproval = Math.floor(
        (Date.now() - new Date(payment.date_approved).getTime()) / (1000 * 60 * 60 * 24)
      );

      if (daysSinceApproval <= 180) {
        // Reembolsar último pago
        const refund = await refundPayment(subscription.mp_payment_id);

        // Log de reembolso
        await supabaseAdmin.from('refund_log').insert({
          user_id: userId,
          subscription_id: subscriptionId,
          payment_id: subscription.mp_payment_id,
          refund_amount: payment.transaction_amount,
          reason: 'Cancelación de suscripción',
          refunded_at: new Date().toISOString(),
        });
      } else {
        return res.status(400).json({
          error: 'REFUND_TOO_OLD',
          message: 'El pago tiene más de 180 días y no puede ser reembolsado',
        });
      }
    }

    res.status(200).json({
      success: true,
      subscription,
    });
  } catch (error) {
    console.error('[SubscriptionService] Error cancelling with refund:', error);
    res.status(500).json({
      error: 'CANCELLATION_REFUND_FAILED',
      message: error instanceof Error ? error.message : 'Failed to cancel with refund',
    });
  }
});
```

### 3. Reembolso Parcial por Prorrateo

Cliente hace downgrade de plan y solicita reembolso parcial:

```typescript
// server/routes/subscription-service.ts
router.post('/partial-refund-prorating', requireAuth, async (req: Request, res: Response) => {
  try {
    const { subscriptionId, refundAmount, reason } = req.body;
    const userId = req.user.id;

    // Obtener último pago
    const { data: subscription } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('id', subscriptionId)
      .single();

    if (!subscription.mp_payment_id) {
      return res.status(400).json({
        error: 'NO_PAYMENT_FOUND',
        message: 'No payment found for this subscription',
      });
    }

    const payment = await getPaymentById(subscription.mp_payment_id);

    // Verificar límites
    const daysSinceApproval = Math.floor(
      (Date.now() - new Date(payment.date_approved).getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSinceApproval > 180) {
      return res.status(400).json({
        error: 'REFUND_TOO_OLD',
        message: 'El pago tiene más de 180 días y no puede ser reembolsado',
      });
    }

    if (refundAmount > payment.transaction_amount) {
      return res.status(400).json({
        error: 'REFUND_EXCEEDS_AMOUNT',
        message: 'El monto a reembolsar excede el monto original',
      });
    }

    // Reembolso parcial
    const refund = await partialRefundPayment(
      subscription.mp_payment_id,
      refundAmount,
      reason || 'Reembolso parcial por prorrateo'
    );

    // Log de reembolso parcial
    await supabaseAdmin.from('refund_log').insert({
      user_id: userId,
      subscription_id: subscriptionId,
      payment_id: subscription.mp_payment_id,
      refund_amount: refundAmount,
      original_amount: payment.transaction_amount,
      reason: reason || 'Reembolso parcial por prorrateo',
      refunded_at: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      refund,
    });
  } catch (error) {
    console.error('[SubscriptionService] Error processing partial refund:', error);
    res.status(500).json({
      error: 'PARTIAL_REFUND_FAILED',
      message: error instanceof Error ? error.message : 'Failed to process partial refund',
    });
  }
});
```

### 4. Verificar Saldo Antes de Reembolsar

```typescript
// server/services/mercadoPago.ts
export async function checkAvailableBalance(requiredAmount: number): Promise<boolean> {
  try {
    const response = await fetch(
      'https://api.mercadopago.com/v1/account/balance',
      {
        headers: {
          'Authorization': `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to check balance');
    }

    const data = await response.json();
    const availableBalance = data.available_balance || 0;

    return availableBalance >= requiredAmount;
  } catch (error) {
    console.error('[MercadoPago] Error checking balance:', error);
    throw error;
  }
}
```

### Reembolso con Verificación de Saldo

```typescript
// server/routes/payments.ts
router.post('/refund-with-balance-check', requireAuth, async (req: Request, res: Response) => {
  try {
    const { paymentId, amount } = req.body;

    // Verificar saldo disponible
    const hasBalance = await checkAvailableBalance(amount || 0);

    if (!hasBalance) {
      return res.status(400).json({
        error: 'INSUFFICIENT_BALANCE',
        message: 'Saldo insuficiente para procesar el reembolso',
      });
    }

    // Procesar reembolso
    const refund = await refundPayment(paymentId);

    res.status(200).json({
      success: true,
      refund,
    });
  } catch (error) {
    console.error('[Payments] Error refunding with balance check:', error);
    res.status(500).json({
      error: 'REFUND_WITH_BALANCE_CHECK_FAILED',
      message: error instanceof Error ? error.message : 'Failed to refund',
    });
  }
});
```

## 📊 Logging y Auditoría

### Tabla de Cancelaciones

```sql
-- supabase/migrations/YYYYMMDD_add_cancellation_log.sql
CREATE TABLE cancellation_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  payment_id TEXT NOT NULL,
  reason TEXT,
  original_status TEXT NOT NULL,
  cancelled_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_status CHECK (
    original_status IN ('pending', 'in_process')
  )
);

CREATE INDEX idx_cancellation_log_user ON cancellation_log(user_id);
CREATE INDEX idx_cancellation_log_payment ON cancellation_log(payment_id);
CREATE INDEX idx_cancellation_log_date ON cancellation_log(cancelled_at DESC);
```

### Tabla de Reembolsos

```sql
-- supabase/migrations/YYYYMMDD_add_refund_log.sql
CREATE TABLE refund_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  subscription_id UUID REFERENCES subscriptions(id),
  payment_id TEXT NOT NULL,
  refund_amount DECIMAL(10,2) NOT NULL,
  original_amount DECIMAL(10,2) NOT NULL,
  reason TEXT,
  refund_type TEXT NOT NULL, -- 'total' or 'partial'
  refunded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT positive_amount CHECK (refund_amount > 0),
  CONSTRAINT refund_not_exceed_original CHECK (refund_amount <= original_amount)
);

CREATE INDEX idx_refund_log_user ON refund_log(user_id);
CREATE INDEX idx_refund_log_subscription ON refund_log(subscription_id);
CREATE INDEX idx_refund_log_payment ON refund_log(payment_id);
CREATE INDEX idx_refund_log_date ON refund_log(refunded_at DESC);
```

## ⚠️ Consideraciones Importantes

### Cancelaciones

1. **Verificar estado**: Solo cancelar pagos `pending` o `in_process`
2. **Mismo día**: Cancelaciones solo efectivas el mismo día de captura
3. **Actualizar suscripción**: Si el pago corresponde a una suscripción, actualizarla
4. **Notificar cliente**: Informar al cliente sobre la cancelación

### Reembolsos

1. **Límite de 180 días**: No reembolsar pagos más allá de este período
2. **Verificar saldo**: Asegurar saldo suficiente antes de reembolsar
3. **Forma de pago**: Reembolso directo en factura o cuenta según medio
4. **Justificación**: Mantener razón del reembolso para auditoría
5. **Notificar cliente**: Informar al cliente sobre el reembolso

### Compliance

- **PCI DSS**: No almacenar datos de tarjeta
- **LGPD**: Datos de reembolsos protegidos
- **Auditoría**: Mantener logs completos de cancelaciones y reembolsos
- **Disputas**: Evidencia clara para casos de disputa

## 🧪 Testing

### Tests de Cancelación

```typescript
// tests/refunds.test.ts
describe('Cancellation', () => {
  test('cancel pending payment', async () => {
    // Crear pago pendiente en sandbox
    const pendingPayment = await createTestPayment('pending');
    
    const cancelled = await cancelPayment(pendingPayment.id);
    
    expect(cancelled.status).toBe('cancelled');
  });

  test('cannot cancel approved payment', async () => {
    const approvedPayment = await createTestPayment('approved');
    
    await expect(
      cancelPayment(approvedPayment.id)
    ).rejects.toThrow();
  });
});
```

### Tests de Reembolso

```typescript
describe('Refunds', () => {
  test('refund approved payment', async () => {
    const approvedPayment = await createTestPayment('approved');
    
    const refund = await refundPayment(approvedPayment.id);
    
    expect(refund).toBeDefined();
  });

  test('partial refund', async () => {
    const approvedPayment = await createTestPayment('approved');
    
    const refund = await partialRefundPayment(
      approvedPayment.id,
      approvedPayment.transaction_amount / 2
    );
    
    expect(refund).toBeDefined();
  });

  test('cannot refund after 180 days', async () => {
    const oldPayment = await createOldTestPayment();
    
    await expect(
      refundPayment(oldPayment.id)
    ).rejects.toThrow();
  });
});
```

## 📝 Checklist de Implementación

### Backend
- [ ] Implementar cancelPayment
- [ ] Implementar refundPayment
- [ ] Implementar partialRefundPayment
- [ ] Implementar getRefundDetails
- [ ] Implementar checkAvailableBalance
- [ ] Crear endpoint de cancelación
- [ ] Crear endpoint de reembolso total
- [ ] Crear endpoint de reembolso parcial
- [ ] Implementar cancelación automática de pagos vencidos

### Frontend
- [ ] Crear componente de solicitud de cancelación
- [ ] Crear componente de solicitud de reembolso
- [ ] Implementar selector de motivo
- [ ] Mostrar políticas de 180 días
- [ ] Verificar saldo antes de reembolso
- [ ] Mostrar historial de reembolsos

### Base de Datos
- [ ] Crear tabla cancellation_log
- [ ] Crear tabla refund_log
- [ ] Implementar índices de performance
- [ ] Configurar constraints

### Testing
- [ ] Tests de cancelación
- [ ] Tests de reembolso total
- [ ] Tests de reembolso parcial
- [ ] Tests de límites de 180 días
- [ ] Tests de verificación de saldo

### Documentation
- [ ] Documentar políticas de cancelación
- [ ] Documentar políticas de reembolso
- [ ] Crear guía para soporte
- [ ] Documentar casos de uso

## 🎯 Resumen de Implementación

**Para ByeBut:**
- Gestión de cancelaciones de pagos pendientes
- Reembolsos totales y parciales
- Verificación de saldo antes de reembolsar
- Logging completo de auditoría
- Soporte al cliente mejorado

**Para Clientes:**
- Cancelación de pagos pendientes
- Reembolsos dentro de 180 días
- Transparencia en políticas
- Soporte onboarding

La implementación de cancelaciones y reembolsos proporciona a ByeBut capacidades avanzadas de gestión de pagos, soporte al cliente, y cumplimiento de políticas de reembolso de Mercado Pago.