# Service Level Agreement (SLA) & Production Targets

**Fecha de vigencia**: Septiembre 2026
**Versión**: 1.0
**Ámbito**: ByeBut API Server, Supabase Database, Dashboard & Device Agent Services

---

## 1. Disponibilidad del Servicio (Uptime)

ByeBut garantiza un objetivo de disponibilidad mensual de producción de:

| Nivel de Servicio | Objetivo de Disponibilidad | Ventana de Mantenimiento |
| --- | --- | --- |
| **API Backend (Express)** | **≥ 99.5%** | Domingos 03:00 - 05:00 UTC |
| **Base de Datos (Supabase Postgres)** | **≥ 99.9%** | Gestionado por Supabase (HA) |
| **Dashboard Web (Next.js)** | **≥ 99.9%** | Vercel CDN Global Edge |
| **Rust Realtime Sidecar** | **≥ 99.0%** (Experimental) | Fallback transparente a DB/Express |

---

## 2. Objetivos de Latencia (Latency SLA)

Medido en condiciones normales de carga (p50 y p95):

| Endpoint / Operación | Objetivo p50 | Objetivo p95 | Estado Auditado |
| --- | --- | --- | --- |
| `GET /health` | < 50ms | < 100ms | ✅ **15.26ms** (Auditoría T6) |
| `POST /api/v1/devices/heartbeat` | < 100ms | < 250ms | ✅ **103ms** (Auditoría T6) |
| Consultas Directas DB (`devices_unified`) | < 100ms | < 200ms | ✅ **34.87ms** (Auditoría T7) |
| WebSocket Roundtrip Latency | < 50ms | < 100ms | ✅ **< 1.0ms** (Auditoría T9) |

---

## 3. Recuperación ante Desastres (RTO / RPO)

| Métrica | Definición | Objetivo |
| --- | --- | --- |
| **RTO (Recovery Time Objective)** | Tiempo máximo tolerable para restaurar el servicio | **< 1 hora** |
| **RPO (Recovery Point Objective)** | Pérdida máxima tolerable de datos | **< 15 minutos** (WAL / Point-in-time) |
| **Frecuencia de Backups** | Snapshots automatizados de base de datos | **Diario automatizado + Cron 24h** |

---

## 4. Tiempos de Respuesta ante Incidentes (Incident SLAs)

| Severidad | Definición | Tiempo de Respuesta (SLA) | Tiempo de Mitigación |
| --- | --- | --- | --- |
| **P0 - Crítico** | Caída total de API, brecha de seguridad o pérdida de datos | **< 15 minutos** | **< 2 horas** |
| **P1 - Alto** | Fallo en autenticación JWT, degradación severa de latencia | **< 30 minutos** | **< 4 horas** |
| **P2 - Medio** | Fallo en métricas secundarias, UI glitch sin bloqueo | **< 2 horas** | **< 24 horas** |
| **P3 - Bajo** | Errores cosméticos, mejoras de documentación | **< 8 horas** | Siguiente release sprint |
