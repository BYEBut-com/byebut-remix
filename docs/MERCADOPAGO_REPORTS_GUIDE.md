# Guía de Reportes de Mercado Pago para ByeBut

## 📋 Tipos de Reportes Disponibles

Mercado Pago ofrece 4 tipos de reportes para seguimiento financiero:

| Tipo de Reporte | Descripción | Relevancia para ByeBut |
|----------------|-------------|----------------------|
| **Liberaciones** | Composición del saldo disponible | ⭐⭐⭐ Reconciliación de saldo |
| **Dinero en cuenta** | Transacciones que afectan el saldo | ⭐⭐⭐⭐ Reconciliación de pagos |
| **Facturación** | Detalles financieros (Mercado Libre) | ⭐ Marketplace (no aplica) |
| **Ventas con split** | Transacciones de vendedores vinculados | ⭐⭐ Partners (si aplica) |

## 💰 Reporte de Liberaciones (Released Money)

### ¿Qué es?

Proporciona la composición del saldo disponible en tu cuenta, con detalles sobre los valores involucrados en un período determinado.

### Reporte de Todas las Transacciones

El reporte de **Todas las transacciones** es un reporte descargable que permite conocer las operaciones que afectaron el balance de tu cuenta.

**Contiene:**
- Detalle de pagos
- Ingresos de dinero
- Contracargos
- Devoluciones
- Desglose en bruto y neto

**Composición:**
- Dinero disponible
- Dinero a liquidar
- Dinero embargado o retenido
- **Todo el dinero en la cuenta independientemente del estado**

**IMPORTANTE:**
- Los movimientos de dinero se impactan automáticamente cuando se aprueba la operación
- Operaciones pendientes o rechazadas NO estarán en el reporte
- Solo operaciones aprobadas afectan el balance

### Relevancia para ByeBut

- **Reconciliación de saldo**: Entender cómo se compone el saldo disponible
- **Cash flow**: Proyección de liquidez
- **Retiros**: Planificación de retiros de fondos
- **Auditoría**: Rastro de movimientos de saldo
- **Contracargos**: Evidencia para disputas y contracargos
- **Devoluciones**: Historial de reembolsos
- **Disputas**: Evidencia para casos de disputa

### Cómo Generar el Reporte

**Manual (Panel de Mercado Pago):**
1. Ir a "Informes y facturación"
2. Navegar a "Reportes de ventas y extractos de cuenta"
3. Seleccionar "Todas las transacciones"
4. Crear reporte con rango de fechas
5. Descargar reporte

**Vía API:**
```typescript
// server/services/reports.ts
export async function getAllTransactionsReport(params: {
  beginDate: string;
  endDate: string;
}) {
  try {
    // Mercado Pago tiene un endpoint específico para este reporte
    // Nota: Este reporte generalmente se genera vía panel, 
    // pero podemos usar API de liberaciones para obtener datos similares
    const response = await fetch(
      `https://api.mercadopago.com/v1/account/balance_report?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          'Authorization': `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch all transactions report');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching all transactions report:', error);
    throw error;
  }
}
```

### API de Liberaciones

```typescript
// server/services/reports.ts
export async function getReleasedMoneyReport(params: {
  beginDate: string;
  endDate: string;
}) {
  try {
    const response = await fetch(
      `https://api.mercadopago.com/v1/account/balance_report?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          'Authorization': `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch released money report');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching released money report:', error);
    throw error;
  }
}
```

### Endpoint para ByeBut

```typescript
// server/routes/reports.ts
router.get('/reports/released-money', requireAuth, async (req: Request, res: Response) => {
  try {
    const { beginDate, endDate } = req.query;

    if (!beginDate || !endDate) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'beginDate and endDate are required',
      });
    }

    const report = await getReleasedMoneyReport({
      beginDate: beginDate as string,
      endDate: endDate as string,
    });

    res.status(200).json({
      success: true,
      report,
    });
  } catch (error) {
    console.error('[Reports] Error fetching released money report:', error);
    res.status(500).json({
      error: 'REPORT_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch report',
    });
  }
});
```

## 💳 Reporte de Dinero en Cuenta (Account Money)

### ¿Qué es?

Informa sobre las transacciones/movimientos que afectaron tu saldo en cuenta. Es el más relevante para reconciliación de pagos.

**Contiene:**
- Pagos recibidos
- Contracargos
- Devoluciones
- Retiros
- Depósitos
- Ajustes de saldo

### Relevancia para ByeBut

- **Reconciliación de pagos**: Conciliar pagos con transacciones
- **Auditoría financiera**: Rastro completo de movimientos
- **Disputa de pagos**: Evidencia para disputas
- **Reportes fiscales**: Base para reportes contables
- **Contracargos**: Evidencia para casos de contracargo
- **Devoluciones**: Historial de reembolsos para auditoría

### API de Dinero en Cuenta

```typescript
// server/services/reports.ts
export async function getAccountMoneyReport(params: {
  beginDate: string;
  endDate: string;
}) {
  try {
    const response = await fetch(
      `https://api.mercadopago.com/v1/account/money_report?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          'Authorization': `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch account money report');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching account money report:', error);
    throw error;
  }
}
```

### Reconciliación Automática

```typescript
// server/services/reconciliation.ts
export async function reconcilePaymentsWithAccountMoney(
  beginDate: string,
  endDate: string
) {
  try {
    // Obtener reporte de dinero en cuenta
    const accountReport = await getAccountMoneyReport({
      beginDate,
      endDate,
    });

    // Obtener pagos de ByeBut en el mismo período
    const payments = await searchPayments({
      beginDate,
      endDate,
      status: 'approved',
      limit: 10000,
    });

    // Conciliar pagos con movimientos de cuenta
    const reconciliation = accountReport.results.filter(movement => {
      return payments.results.some(payment => 
        payment.transaction_amount === movement.gross_amount
      );
    });

    return {
      totalMovements: accountReport.results.length,
      totalPayments: payments.paging.total,
      reconciled: reconciliation.length,
      unreconciled: accountReport.results.length - reconciliation.length,
    };
  } catch (error) {
    console.error('[Reconciliation] Error reconciling payments:', error);
    throw error;
  }
}
```

### Endpoint de Reconciliación

```typescript
// server/routes/reconciliation.ts
router.post('/reconcile', requireAuth, async (req: Request, res: Response) => {
  try {
    const { beginDate, endDate } = req.body;

    if (!beginDate || !endDate) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'beginDate and endDate are required',
      });
    }

    const reconciliation = await reconcilePaymentsWithAccountMoney(
      beginDate,
      endDate
    );

    res.status(200).json({
      success: true,
      reconciliation,
    });
  } catch (error) {
    console.error('[Reconciliation] Error reconciling payments:', error);
    res.status(500).json({
      error: 'RECONCILIATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to reconcile payments',
    });
  }
});
```

## 🧾 Reporte de Facturación (Billing)

### ¿Qué es?

Proporciona detalles financieros de transacciones, principalmente diseñado para vendedores en Mercado Libre.

### Relevancia para ByeBut

- **Baja relevancia**: ByeBut no vende en Mercado Libre
- **Útil si**: Si en el futuro se integra con Mercado Libre Marketplace
- **Alternativa**: Usar Reporte de Dinero en Cuenta para reportes fiscales

### Consideración

Para ByeBut actualmente, el Reporte de Facturación tiene **baja prioridad** a menos que se planee integración con Mercado Libre Marketplace. Recomendamos usar el Reporte de Dinero en Cuenta para fines fiscales.

## 🤝 Reporte de Ventas con Split de Pagos (Split Payments)

### ¿Qué es?

Ofrece una visión completa de las transacciones de vendedores vinculados, disponible en formatos CSV y JSON.

### Relevancia para ByeBut

- **Modelo de negocio**: Si ByeBut tiene partners o vendedores
- **Revenue sharing**: Si se comparte revenue con terceros
- **Affiliates**: Si se tiene programa de afiliados
- **B2B partnerships**: Si se integra con otras empresas

### Cuándo Aplica para ByeBut

**Si ByeBye tiene:**
- Partners que venden ByeBut
- Programa de referidos con comisiones
- Integración con empresas que distribuyen ByeBut
- Modelo de agencia o distribuidor

### API de Split Payments

```typescript
// server/services/reports.ts
export async function getSplitPaymentsReport(params: {
  beginDate: string;
  endDate: string;
}) {
  try {
    const response = await fetch(
      `https://api.mercadopago.com/v1/split_payments/search?begin_date=${params.beginDate}&end_date=${params.endDate}`,
      {
        headers: {
          'Authorization': `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch split payments report');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('[Reports] Error fetching split payments report:', error);
    throw error;
  }
}
```

## 📊 Dashboard de Reportes

### Endpoint Consolidado

```typescript
// server/routes/reports.ts
router.get('/reports/financial', requireAuth, async (req: Request, res: Response) => {
  try {
    const { beginDate, endDate } = req.query;

    if (!beginDate || !endDate) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'beginDate and endDate are required',
      });
    }

    const [
      releasedMoney,
      accountMoney,
      reconciliation,
    ] = await Promise.all([
      getReleasedMoneyReport({
        beginDate: beginDate as string,
        endDate: endDate as string,
      }),
      getAccountMoneyReport({
        beginDate: beginDate as string,
        endDate: endDate as string,
      }),
      reconcilePaymentsWithAccountMoney(
        beginDate as string,
        endDate as string
      ),
    ]);

    res.status(200).json({
      success: true,
      reports: {
        releasedMoney,
        accountMoney,
        reconciliation,
      },
    });
  } catch (error) {
    console.error('[Reports] Error fetching financial reports:', error);
    res.status(500).json({
      error: 'REPORTS_FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch reports',
    });
  }
});
```

## 🗓️ Automatización de Reportes

### Cron Job Diario

```typescript
// server/cron/reports.ts
export async function generateDailyReports() {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const beginDate = yesterday.toISOString().split('T')[0];
  const endDate = now.toISOString().split('T')[0];

  try {
    // Generar reporte de dinero en cuenta
    const accountReport = await getAccountMoneyReport({
      beginDate,
      endDate,
    });

    // Guardar en base de datos
    await supabaseAdmin.from('daily_reports').insert({
      report_type: 'account_money',
      begin_date: beginDate,
      end_date: endDate,
      data: accountReport,
      generated_at: now.toISOString(),
    });

    console.log('[Reports] Daily report generated successfully');
  } catch (error) {
    console.error('[Reports] Error generating daily report:', error);
  }
}
```

### Programación con node-cron

```javascript
// server/cron/scheduler.ts
import cron from 'node-cron';

// Ejecutar diariamente a las 3 AM
cron.schedule('0 3 * * *', async () => {
  console.log('[Cron] Generating daily reports...');
  await generateDailyReports();
});
```

## 📝 Exportación de Reportes

### Exportar a CSV

```typescript
// server/services/reports.ts
export async function exportReportToCSV(reportData: any[], filename: string) {
  const { Parser } = await import('json2csv');
  const parser = new Parser();
  const csv = parser.parse(reportData);

  return {
    filename,
    csv,
  };
}

### Endpoint de Exportación

```typescript
// server/routes/reports.ts
router.get('/reports/export/csv', requireAuth, async (req: Request, res: Response) => {
  try {
    const { beginDate, endDate, reportType } = req.query;

    let reportData;

    switch (reportType) {
      case 'account_money':
        reportData = await getAccountMoneyReport({
          beginDate: beginDate as string,
          endDate: endDate as string,
        });
        break;
      case 'released_money':
        reportData = await getReleasedMoneyReport({
          beginDate: beginDate as string,
          endDate: endDate as string,
        });
        break;
      default:
        return res.status(400).json({
          error: 'INVALID_REPORT_TYPE',
          message: 'Invalid report type',
        });
    }

    const { csv, filename } = await exportReportToCSV(
      reportData.results,
      `${reportType}_${beginDate}_${endDate}.csv`
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
    res.send(csv);
  } catch (error) {
    console.error('[Reports] Error exporting report:', error);
    res.status(500).json({
      error: 'EXPORT_FAILED',
      message: error instanceof Error ? error.message : 'Failed to export report',
    });
  }
});
```

## 🧪 Testing de Reportes

### Tests de Reportes

```typescript
// tests/reports.test.ts
describe('Reports', () => {
  test('get released money report', async () => {
    const beginDate = '2026-08-01';
    const endDate = '2026-08-15';

    const report = await getReleasedMoneyReport({
      beginDate,
      endDate,
    });

    expect(report).toBeDefined();
    expect(report.results).toBeInstanceOf(Array);
  });

  test('get account money report', async () => {
    const beginDate = '2026-08-01';
    const endDate = '2026-08-15';

    const report = await getAccountMoneyReport({
      beginDate,
      endDate,
    });

    expect(report).toBeDefined();
    expect(report.results).toBeInstanceOf(Array);
  });

  test('reconcile payments with account money', async () => {
    const beginDate = '2026-08-01';
    const endDate = '2026-08-15';

    const reconciliation = await reconcilePaymentsWithAccountMoney(
      beginDate,
      endDate
    );

    expect(reconciliation).toBeDefined();
    expect(reconciliation.reconciled).toBeGreaterThanOrEqual(0);
  });
});
```

## 📈 Métricas de Reportes

### KPIs Financieros

```typescript
// server/services/analytics.ts
export async function getFinancialMetrics(startDate: Date, endDate: Date) {
  const accountReport = await getAccountMoneyReport({
    beginDate: startDate.toISOString().split('T')[0],
    endDate: endDate.toISOString().split('T')[0],
  });

  const totalIncome = accountReport.results.reduce((sum, movement) => {
    return sum + (movement.gross_amount || 0);
  }, 0);

  const totalFees = accountReport.results.reduce((sum, movement) => {
    return sum + (movement.mercado_pago_fee || 0);
  }, 0);

  const netIncome = totalIncome - totalFees;

  return {
    totalIncome,
    totalFees,
    netIncome,
    feeRate: totalFees / totalIncome,
    totalTransactions: accountReport.results.length,
  };
}
```

## ✅ Checklist de Implementación

### Backend
- [ ] Implementar getReleasedMoneyReport
- [ ] Implementar getAccountMoneyReport
- [ ] Implementar getSplitPaymentsReport (si aplica)
- [ ] Implementar reconciliación automática
- [ ] Crear endpoint de dashboard financiero
- [ ] Implementar exportación a CSV
- [ ] Programar cron job diario
- [ ] Implementar caching de reportes

### Frontend
- [ ] Crear dashboard de reportes financieros
- [ ] Implementar selector de fechas
- [ ] Visualizar reconciliación
- [ ] Implementar exportación de CSV
- [ ] Crear gráficos de métricas
- [ ] Mostrar histórico de reportes

### Base de Datos
- [ ] Crear tabla de daily_reports
- [ ] Crear tabla de reportes históricos
- [ ] Implementar índices de performance
- [ ] Configurar retención de datos

### Testing
- [ ] Tests de generación de reportes
- [ ] Tests de reconciliación
- [ ] Tests de exportación
- [ ] Tests de cron jobs
- [ ] Tests de performance

### Documentation
- [ ] Documentar tipos de reportes
- [ ] Documentar API de reportes
- [ ] Crear guía de reconciliación
- [ ] Documentar métricas financieras

## 🎯 Prioridades para ByeBut

### Alta Prioridad (Implementar Primero)

1. **Reporte de Dinero en Cuenta**
   - Reconciliación de pagos
   - Auditoría financiera
   - Reportes fiscales

2. **Reporte de Liberaciones**
   - Composición de saldo
   - Cash flow
   - Planificación de retiros

### Media Prioridad (Implementar Después)

3. **Reporte de Ventas con Split**
   - Solo si ByeBut tiene partners
   - Solo si hay revenue sharing
   - Solo si hay programa de afiliados

### Baja Prioridad (Opcional)

4. **Reporte de Facturación**
   - Solo si integra con Mercado Libre
   - Usar alternativas actuales

## 📞 Soporte y Recursos

### Documentación Oficial

- [Reporte de Liberaciones](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/reports/released-money)
- [Reporte de Dinero en Cuenta](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/reports/account-money)
- [Reporte de Facturación](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/reports/billing)
- [Reporte de Ventas con Split](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/reports/split-payments)

### Soporte Mercado Pago

- **Email**: developers@mercadopago.com
- **Slack**: #mercadopago-developers
- **Discord**: Comunidad de desarrolladores

## 🎯 Resumen de Beneficios

**Para ByeBut:**
- Reconciliación automática de pagos
- Auditoría financiera completa
- Reportes fiscales simplificados
- Cash flow transparente
- Dashboard financiero robusto

**Para Clientes:**
- Transparencia en transacciones
- Facturación clara
- Soporte más rápido
- Confianza en el sistema

La implementación de los reportes de Mercado Pago proporciona a ByeBut capacidades avanzadas de reconciliación financiera, auditoría y reporting, fundamentales para una plataforma enterprise de bienestar digital.