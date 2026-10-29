# Guía de Configuración de Datadog para ByeBut

## Resumen

Datadog proporciona monitoring avanzado de APM, infraestructura y logs para el proyecto ByeBut.

## Configuración

### 1. Obtener Claves de Datadog

1. Crear cuenta en [https://www.datadoghq.com/](https://www.datadoghq.com/)
2. Navegar a Organization Settings → API Keys
3. Crear nuevo API Key
4. Crear nuevo Application Key (para escritura)

### 2. Configurar Variables de Entorno

````bash
# .env

DD_API_KEY=your_datadog_api_key_here
DD_APP_KEY=your_datadog_app_key_here
DD_SITE=datadoghq.com
DD_ENV=development
DD_SERVICE=byebut-remix
DD_VERSION=1.0.0

```text
### 3. Instalar Dependencias

```bash
npm install dd-trace

```text
### 4. Inicializar en el Servidor

```typescript
import { initializeDatadog } from './services/datadog.js';

// En server/index.ts
if (initializeDatadog()) {
  console.log('Datadog monitoring initialized');
}

```text
## Funcionalidades Monitoreadas

### APM (Application Performance Monitoring)

- Tiempo de respuesta de endpoints
- Rastreo distribuido de requests
- Identificación de cuellos de botella
- Análisis de rendimiento de base de datos

### Métricas Personalizadas

- Operaciones de pagos (Mercado Pago, Stripe)
- Eventos de dispositivos (heartbeat, enforcement)
- Tasa de errores por endpoint
- Tiempos de respuesta de APIs externas

### Monitoreo de Infraestructura

- Métricas de CPU, memoria, disco
- Monitoreo de Redis
- Estado de conexión a base de datos
- Salud de servicios externos

### Logs Centralizados

- Logs de aplicación con contexto
- Logs de errores con stack traces
- Filtros y búsquedas avanzadas
- Alertas basadas en patrones

## Métricas Clave

### API Performance

- `api.request.duration`: Tiempo de respuesta de API
- `api.request.count`: Cantidad de requests
- `api.error.rate`: Tasa de errores

### Database

- `db.query.duration`: Tiempo de queries
- `db.connection.pool`: Estado de pool de conexiones
- `db.query.error_rate`: Tasa de errores de DB

### Payments

- `payment.amount`: Monto de transacciones
- `payment.success_rate`: Tasa de éxito
- `payment.provider`: Por proveedor (Mercado Pago/Stripe)

### Devices

- `device.heartbeat`: Latencia de heartbeat
- `device.enforcement`: Tiempos de enforcement
- `device.offline_rate`: Tasa de dispositivos offline

## Costos

- **Plan Free**: 5 hosts, 1 día de retención de logs
- **Pro**: $15/host/mes, 30 días de retención
- **Enterprise**: Custom pricing

## Integración con GitHub Actions

```yaml

- name: Deploy to Production
  env:
    DD_API_KEY: ${{ secrets.DD_API_KEY }}
    DD_ENV: production
  run: |
    npm run deploy

```text
## Alertas Recomendadas

1. **Error Rate > 5%**: Alerta crítica
2. **API Response Time > 1s**: Alerta de advertencia
3. **Payment Failure Rate > 1%**: Alerta crítica
4. **Device Offline Rate > 10%**: Alerta de advertencia
5. **Database Connection Pool > 80%**: Alerta de advertencia

## Dashboards Sugeridos

1. **API Performance**: Tiempos de respuesta, tasas de error
2. **Business Metrics**: Pagos, suscripciones, dispositivos activos
3. **Infrastructure**: CPU, memoria, disco, red
4. **User Experience**: Tiempos de carga, errores de usuario

## Soporte

- Documentación: [https://docs.datadoghq.com/](https://docs.datadoghq.com/)
- Soporte: [https://www.datadoghq.com/support/](https://www.datadoghq.com/support/)
- Comunidad: [https://community.datadoghq.com/](https://community.datadoghq.com/)
````
