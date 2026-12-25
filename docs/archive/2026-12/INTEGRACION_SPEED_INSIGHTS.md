> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Integración Vercel Speed Insights

Este documento describe la integración de **Vercel Speed Insights** en el proyecto ByeBut Remix.

## Visión General

Vercel Speed Insights proporciona métricas de rendimiento reales de usuarios (RUM) para la landing page de ByeBut Remix. Este servicio es opcional y puede desactivarse en cualquier momento desde la configuración del proyecto en Vercel.

### Relación con Otras Herramientas

| Herramienta        | Propósito                        | Ubicación          | Datos                     |
| ------------------ | -------------------------------- | ------------------ | ------------------------- |
| **Speed Insights** | Rendimiento FCP/LCP/CLS/TTFB/INP | Landing (Vercel)   | Métricas de carga         |
| **PostHog**        | Analytics de usuario             | Backend + Frontend | Eventos, funnels, cohorts |
| **Sentry**         | Error tracking                   | Backend + Frontend | Exceptions, logs          |
| **Datadog**        | APM y monitoring                 | Backend (Railway)  | Logs, metrics, traces     |

## Configuración

### Archivos Modificados

| Archivo                           | Cambio                                               |
| --------------------------------- | ---------------------------------------------------- |
| `landing-next/package.json`       | Agregada dependencia `@vercel/speed-insights@^2.0.0` |
| `landing-next/src/app/layout.tsx` | Importación y uso de `<SpeedInsights />`             |

### Código Agregado

````tsx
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
              <SpeedInsights /> {/* Nuevo componente */}
              {children}
            </ReactQueryProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}

```text
## Métricas Recopiladas

Speed Insights recopila automáticamente:

- **FCP (First Contentful Paint)**: Tiempo hasta que el primer contenido se muestra
- **LCP (Largest Contentful Paint)**: Tiempo hasta que el contenido principal se carga
- **CLS (Cumulative Layout Shift)**: Estabilidad visual durante la carga
- **TTFB (Time to First Byte)**: Tiempo de respuesta del servidor
- **INP (Input Next Paint)**: Responsividad a interacciones del usuario

## Privacidad y Compliance

- ✅ GDPR: Los datos se procesan en la UE
- ✅ CCPA: No se recopilan datos personalmente identificables
- ✅ COPPA: No se recopilan datos de menores de 13 años
- ✅ LocalFirst: Los datos se envían directamente a Vercel sin pasar por nuestros servidores

## Desactivación

Para desactivar Speed Insights:

1. Ir a la configuración del proyecto en Vercel
2. Seleccionar "Performance" → "Speed Insights"
3. Desactivar el toggle

Opcionalmente, se puede eliminar la dependencia del `package.json`:

```bash
npm uninstall @vercel/speed-insights

```text
## Referencias

- [Documentación Oficial]([https://vercel.com/docs/features/speed-insights](https://vercel.com/docs/features/speed-insights))
- [GitHub: vercel/speed-insights]([https://github.com/vercel/speed-insights](https://github.com/vercel/speed-insights))

## Historial

- **2026-08-19**: Implementación inicial de Speed Insights en `landing-next`
````
