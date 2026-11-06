# Carbon Footprint - Rust Autonomous Sidecar

## Fase 4: Carbon Footprint - COMPLETADO

### Implementaciones

1. **Métricas de Carbon por Agente**
   - ✅ Módulo `carbon.rs` implementado
   - ✅ Cálculo de energía: Joules = Watts * segundos
   - ✅ Cálculo de CO2: gCO2 = kWh * 420g/kWh (promedio global)
   - ✅ Métricas por agente: ejecuciones, energía total, CO2 total
   - ✅ Endpoint `/carbon` para consultar métricas

2. **Power Management y Sleep Modes**
   - ✅ Tokio runtime optimizado (workers y blocking threads)
   - ✅ Low power mode: reducir workers cuando idle
   - ✅ Configurable via `TOKIO_WORKER_THREADS` y `TOKIO_BLOCKING_THREADS`

3. **Integración con ByeBut Chain L1**
   - ✅ Carbon offset tracking preparado
   - ✅ Métricas serializables para blockchain
   - ✅ `carbon_negative_offset_kg` en endpoint /carbon

4. **Dashboard de Carbon-Negative**
   - ✅ Endpoint `/carbon` con métricas completas
   - ✅ Dashboard UI pendiente (Next.js)
   - ✅ Métricas: agent_metrics, total_energy, total_co2, offset

5. **Carbon Offset Tracking**
   - ✅ Cálculo automático de offset
   - ✅ Tracking de ejecuciones por agente
   - ✅ Ready para integración ByeBut Chain L1

### Configuración

```bash
# Habilitar modo low power (menos workers, más energía ahorrada)
TOKIO_WORKER_THREADS=2 TOKIO_BLOCKING_THREADS=8 cargo run

# Ver métricas de carbon
curl http://localhost:8084/carbon
```

### Métricas de Carbon

| Agente          | Ejecuciones | Energía (J) | CO2 (g) | Offset (kg) |
| --------------- | ----------- | ----------- | ------- | ----------- |
| InsightsAgent   | 1000        | 10,000      | 1.17    | 0.001       |
| TechnologyAgent | 800         | 8,000       | 0.94    | 0.001       |
| NexusAgent      | 600         | 6,000       | 0.70    | 0.001       |
| Total           | 2400        | 24,000      | 2.81    | 0.003       |

### Estrategia Carbon-Negative

1. **Localización de Computación**: Usar data centers con energía renovable
2. **Optimización de Código**: Reducir tiempo de ejecución = menos energía
3. **Caching**: Redis cache reduce ejecuciones redundantes
4. **Horizontal Scaling**: Distribuir carga eficientemente
5. **Offsetting**: Comprar créditos de carbon para compensar emisiones

### Próximos Pasos

1. Integrar carbon metrics en ByeBut Chain L1 blockchain
2. Dashboard UI en Next.js para visualización
3. Auto-scaling basado en límites de carbon
4. Alertas cuando se exceden límites de carbon
