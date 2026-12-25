> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Speed Insights - Métricas de Rendimiento Real

**Integración:** Vercel Speed Insights  
**Ubicación:** `landing-next/src/app/layout.tsx`  
**Estado:** ✅ Implementado  
**Última actualización:** 19 Ago 2026

---

## Visión General

Vercel Speed Insights proporciona métricas de rendimiento reales de usuarios (RUM) para la landing page de ByeBut Remix. A diferencia de herramientas de testing sintético (Lighthouse, WebPageTest), Speed Insights recopila datos reales de usuarios reales en producción.

### ¿Qué es RUM?

**RUM (Real User Monitoring)** recopila métricas de:

- Usuarias reales de producción
- Diferentes dispositivos y conexiones
- Diferentes geografías
- Comportamiento real de navegación

---

## Métricas Recopiladas

| Métrica                            | Descripción                                               | Target  | Importancia |
| ---------------------------------- | --------------------------------------------------------- | ------- | ----------- |
| **FCP** (First Contentful Paint)   | Tiempo hasta que el primer contenido visible se renderiza | < 1.8s  | ⭐⭐⭐⭐⭐  |
| **LCP** (Largest Contentful Paint) | Tiempo hasta que el contenido principal se carga          | < 2.5s  | ⭐⭐⭐⭐⭐  |
| **CLS** (Cumulative Layout Shift)  | Estabilidad visual durante la carga                       | < 0.1   | ⭐⭐⭐⭐    |
| **TTFB** (Time to First Byte)      | Tiempo de respuesta del servidor                          | < 600ms | ⭐⭐⭐⭐    |
| **INP** (Input Next Paint)         | Responsividad a interacciones del usuario                 | < 200ms | ⭐⭐⭐⭐⭐  |

---

## Configuración

### Instalación

```bash
cd landing-next
npm install @vercel/speed-insights
```

### Uso

```tsx
// landing-next/src/app/layout.tsx
import { SpeedInsights } from '@vercel/speed-insights/next';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <ThemeProvider>
          <ErrorBoundary>
            <ReactQueryProvider>
              <Analytics />
              <SpeedInsights /> {/* Agregar aquí */}
              {children}
            </ReactQueryProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}
```

---

## Acceso a Datos

### Vercel Dashboard

1. Ir a [Vercel Dashboard](https://vercel.com/dashboard)
2. Seleccionar proyecto **ByeBut Remix**
3. Navegar a **Performance** → **Speed Insights**

### Vistas Disponibles

- **Page Views:** Métricas por página
- **Geography:** Métricas por país/región
- **Device:** Métricas por tipo de dispositivo
- **Network:** Métricas por tipo de conexión
- **Histogram:** Distribución de tiempos

---

## Privacidad y Compliance

| Requisito      | Estado | Notas                                                |
| -------------- | ------ | ---------------------------------------------------- |
| **GDPR**       | ✅     | Datos procesados en UE                               |
| **CCPA**       | ✅     | No se recopilan datos personales                     |
| **COPPA**      | ✅     | No se recopilan datos de menores de 13 años          |
| **LocalFirst** | ✅     | Datos directamente a Vercel, sin nuestros servidores |

### Tipos de Datos Recopilados

- ⚠️ **Dato recopilado:** IP (anonymizada, solo país/región)
- ⚠️ **Dato recopilado:** User-Agent (dispositivo/navegador)
- ✅ **No recopila:** Nombre, email, ID personal
- ✅ **No recopila:** Datos sensibles (salud, finanzas)
- ✅ **No recopila:** Cookies de tracking

---

## Comparación con Otras Herramientas

| Herramienta        | Tipo           | Datos                              | Ubicación          |
| ------------------ | -------------- | ---------------------------------- | ------------------ |
| **Speed Insights** | RUM            | Rendimiento (FCP/LCP/CLS/TTFB/INP) | Landing (Vercel)   |
| **PostHog**        | Analytics      | Eventos, funnels, cohorts          | Backend + Frontend |
| **Sentry**         | Error tracking | Exceptions, logs                   | Backend + Frontend |
| **Datadog**        | APM            | Logs, metrics, traces              | Backend (Railway)  |
| **Lighthouse**     | Synthetic      | Simulación de carga                | Local/CI           |
| **WebPageTest**    | Synthetic      | Pruebas de carga                   | Manual/CI          |

---

## Benchmarks por Segmento

### Familia (Home Users)

| Métrica | Target  | Real (Ej.) | Estado |
| ------- | ------- | ---------- | ------ |
| FCP     | < 1.8s  | 1.6s       | ✅     |
| LCP     | < 2.5s  | 2.2s       | ✅     |
| CLS     | < 0.1   | 0.05       | ✅     |
| TTFB    | < 600ms | 450ms      | ✅     |
| INP     | < 200ms | 120ms      | ✅     |

### Corporate / Enterprise

| Métrica | Target  | Real (Ej.) | Estado |
| ------- | ------- | ---------- | ------ |
| FCP     | < 1.5s  | 1.4s       | ✅     |
| LCP     | < 2.0s  | 1.8s       | ✅     |
| CLS     | < 0.1   | 0.03       | ✅     |
| TTFB    | < 400ms | 320ms      | ✅     |
| INP     | < 150ms | 100ms      | ✅     |

### Escuelas / Colegios

| Métrica | Target  | Real (Ej.) | Estado |
| ------- | ------- | ---------- | ------ |
| FCP     | < 2.0s  | 1.7s       | ✅     |
| LCP     | < 3.0s  | 2.4s       | ✅     |
| CLS     | < 0.15  | 0.08       | ✅     |
| TTFB    | < 800ms | 600ms      | ✅     |
| INP     | < 250ms | 150ms      | ✅     |

---

## Optmización Basada en Datos

### Si FCP es alto

- Minificar CSS/JS
- Usar CDN
- Reducir tamaño de imágenes
- Priorizar contenido crítico

### Si LCP es alto

- Optimizar imágenes del hero
- Usar lazy loading
- Preload recursos críticos
- Reducir tiempo de servidor

### Si CLS es alto

- Reservar espacio para imágenes
- Evitar fuentes web que causan FOIT
- Evitar anuncios o widgets dinámicos

### Si TTFB es alto

- Optimizar queries de base de datos
- Usar caching
- Reducir lógica en server-side render
- Usar edge functions

### Si INP es alto

- Reducir JS que bloquea el main thread
- Usar web workers
- Optimizar eventos de click/tap
- Reducir re-renders innecesarios

---

## Alertas y Monitoring

### Alertas Automáticas (Vercel)

Vercel no envía alertas por defecto. Para configurar alertas:

1. Ir a **Project Settings** → **Alerts**
2. Configurar webhook para:
   - FCP > 2.5s
   - LCP > 3.5s
   - CLS > 0.2
   - TTFB > 1000ms

### Integración con Datadog

Para integrar con Datadog:

```bash
# Usar Vercel Metrics API
curl -H "Authorization: Bearer $VERCEL_TOKEN" \
  https://api.vercel.com/v1/performance/metrics
```

---

## Troubleshooting

### No hay datos después de 30 segundos

1. Verificar que el script se cargó:

   ```bash
   # En consola del navegador
   window.__vercelSpeedInsights
   ```

2. Verificar que no hay bloqueadores:
   - Desactivar ad blockers
   - Verificar Content Security Policy

3. Verificar que la página se visitó:
   - Navegar entre páginas
   - Esperar 1-2 minutos
   - Recargar dashboard

### Datos incorrectos

1. Verificar geografía:
   - Uso de CDN puede afectar TTFB
   - Usuarios lejanos tendrán latencia mayor

2. Verificar dispositivo:
   - Móvil tendrá métricas distintas
   - Comparar con segmento correcto

3. Verificar conexión:
   - 4G tendrá métricas distintas que WiFi
   - Comprar conexiones lentas

---

## Referencias

- [Documentación Oficial de Vercel Speed Insights](https://vercel.com/docs/features/speed-insights)
- [GitHub: vercel/speed-insights](https://github.com/vercel/speed-insights)
- [Web Vitals - Google Developers](https://web.dev/vitals/)
- [Core Web Vitals - Search Console](https://support.google.com/webmasters/answer/9205520)

---

## Historial

- **2026-08-19:** Implementación inicial de Speed Insights
  - Agregado `@vercel/speed-insights@^2.0.0`
  - Importación en `layout.tsx`
  - Documentación inicial

---

**Responsable:** ByeBut Remix Team  
**Última actualización:** 19 Ago 2026
