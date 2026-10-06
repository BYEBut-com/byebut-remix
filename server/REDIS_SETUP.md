# Configuración de Redis para Producción - ByeBut

## 📋 Resumen

El servicio `redisCache` implementa un sistema de caché para optimizar las consultas de métricas empresariales y ESG. Esta guía detalla la configuración necesaria para desplegar Redis en producción.

## 🔧 Configuración Requerida

### Variables de Entorno

```bash
# URL de conexión Redis (requerido en producción)
REDIS_URL=redis://localhost:6379

# Opcional: Configuración de contraseña
REDIS_URL=redis://:password@localhost:6379

# Opcional: Configuración de Redis Cloud
REDIS_URL=rediss://:password@host:port
```

### Validación en Producción

El sistema ahora valida que `REDIS_URL` esté configurado en producción:

- **Development**: Redis es opcional, el sistema degrada elegantemente
- **Production**: Redis es **requerido** para performance óptima
- **Logs**: Se generan warnings específicos cuando Redis no está disponible en producción

## 🚀 Estrategias de Despliegue

### Opción 1: Redis Local (Docker)

```bash
# docker-compose.yml
version: '3.8'
services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes
    restart: unless-stopped

volumes:
  redis_data:
```

### Opción 2: Redis Cloud (Recomendado para Producción)

**Proveedores recomendados:**

- **Redis Cloud** (Redis.com)
- **Upstash** (Serverless Redis)
- **AWS ElastiCache**
- **Google Cloud Memorystore**

**Ejemplo con Upstash:**

```bash
REDIS_URL=redis://default:password@host.upstash.io:6379
```

### Opción 3: Redis Sentinel (High Availability)

```bash
REDIS_URL=redis://sentinel1:26379,sentinel2:26379,sentinel3:26379/mymaster
```

## 📊 Monitoreo y Salud

### Verificar Conexión

```typescript
import { redisCache } from './services/redisCache.js';

// Verificar salud de Redis
const isHealthy = await redisCache.isHealthy();
console.log('Redis healthy:', isHealthy);
```

### Logs de Diagnóstico

El sistema genera logs específicos:

- `[RedisCache] Inicializando conexión Redis...`
- `[RedisCache] ✅ Redis conectado — caché de métricas activo.`
- `[RedisCache] REDIS_URL requerido en producción pero no está configurado`
- `[RedisCache] Verificación de salud falló: Redis no conectado en producción`

## ⚡ Performance y Caché

### TTL Configurado

- **Enterprise Metrics**: 5 minutos (300 segundos)
- **ESG Reports**: 5 minutos (300 segundos)
- **Compliance Data**: 5 minutos (300 segundos)

### Invalidación de Caché

```typescript
// Invalidar todas las claves de una organización
await redisCache.invalidate('enterprise:org123:*');

// Invalidar caché específico
await redisCache.invalidate('wellbeing:org456');
```

## 🔒 Seguridad

### Best Practices

1. **Nunca exponer Redis públicamente** sin autenticación
2. **Usar TLS** para conexiones en producción (`rediss://`)
3. **Rotar credenciales** regularmente
4. **Limitar acceso IP** usando firewall rules
5. **Usar Redis ACLs** para control de acceso granular

### Configuración de ACL (Redis 6+)

```bash
# Crear usuario para ByeBut
ACL SETUSER byebut on >secure_password ~* +@all

# Configurar como usuario default
ACL SETUSER default off
```

## 🐛 Troubleshooting

### Problema: Redis no conecta en producción

**Síntomas:**

- Logs: `REDIS_URL requerido en producción pero no está configurado`
- Performance degradada

**Solución:**

1. Verificar que `REDIS_URL` esté en `.env.production`
2. Verificar conectividad de red
3. Validar credenciales de Redis

### Problema: Caché no funciona

**Síntomas:**

- Queries lentas a DB
- Logs: `[RedisCache] Error de conexión Redis`

**Solución:**

1. Verificar salud con `redisCache.isHealthy()`
2. Revisar logs de Redis
3. Validar que Redis tenga memoria suficiente

### Problema: Out of Memory en Redis

**Síntomas:**

- Redis rechaza escrituras
- Logs: `OOM command not allowed`

**Solución:**

```bash
# Configurar maxmemory policy
redis-cli CONFIG SET maxmemory 256mb
redis-cli CONFIG SET maxmemory-policy allkeys-lru
```

## 📈 Escalabilidad

### Horizontal Scaling

Para múltiples instancias del servidor:

1. **Usar Redis Cluster** para datasets grandes
2. **Configurar connection pooling** en el cliente
3. **Monitorear connection counts**

### Vertical Scaling

Aumentar recursos de Redis:

```bash
# Aumentar límite de memoria
redis-cli CONFIG SET maxmemory 512mb

# Aumentar max clients
redis-cli CONFIG SET maxclients 10000
```

## 🔄 Migration desde No-Redis

Si el sistema estaba funcionando sin Redis:

1. **Desplegar Redis** con la configuración deseada
2. **Setear `REDIS_URL`** en variables de entorno
3. **Reiniciar servidor** para inicializar conexión
4. **Monitorear logs** para verificar conexión exitosa
5. **Validar performance** mejorada en endpoints de métricas

## 🧪 Testing

### Test Local con Docker

```bash
# Iniciar Redis
docker-compose up -d redis

# Setear variable de entorno
export REDIS_URL=redis://localhost:6379

# Iniciar servidor
npm start
```

### Test de Conexión

```typescript
async function testRedisConnection() {
  const redis = await redisCache.isHealthy();
  if (!redis) {
    throw new Error('Redis no está conectado');
  }

  // Test de escritura/lectura
  await redisCache.set('test_key', { data: 'test' }, 60);
  const result = await redisCache.get('test_key');
  console.log('Test de caché:', result);

  // Limpiar
  await redisCache.invalidate('test_key');
}
```

## 📞 Soporte

Para problemas específicos de configuración:

1. Revisar logs del servidor
2. Verificar documentación oficial de Redis
3. Consultar logs de salud del sistema

---

**Última actualización:** Agosto 2026  
**Versión:** 1.0.0  
**Mantenido por:** Equipo de Infraestructura ByeBut
