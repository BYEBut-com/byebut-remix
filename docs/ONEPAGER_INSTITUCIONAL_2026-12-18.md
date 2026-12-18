# One-Pager Institucional — ByeBut para Gobiernos (ES-UY)

**ByeBut** — Plataforma de datos verificables con precisión medida públicamente.

## El problema

Los Estados compran sistemas que **declaran** exactitud pero no la **demuestran**. Cuando un modelo de predicción, una tasación o un reporte ESG falla, no hay forma auditable de saber si el sistema era confiable ni de comparar proveedores con datos objetivos.

## La solución

ByeBut opera verticales de datos (tasaciones, fact-checking, reportes ESG, monitoreo energético, predictions por dominio) con una capa de **transparencia verificable**:

- **Accuracy pública**: cada modelo publica su calibración real — Brier score, Expected Calibration Error (ECE), cobertura conformal — por dominio, en vivo (`/accuracy`).
- **Auditoría criptográfica**: reportes sellados con Merkle root + timestamp verificable; cualquier tercero puede comprobar integridad sin confiar en nosotros.
- **Consentimiento verificable**: registro de consentimientos con hash de documento, IP, user-agent y método de verificación.
- **Calibración continua**: los modelos aprenden de outcomes reales; la métrica pública se actualiza sola.

## Evidencia hoy (verificable)

- 11.670+ outcomes registrados, Brier 0.047, ECE 0.093 en el dominio principal.
- 100+ dominios de predicción trackeados; 10 dominios de producto con métricas públicas.
- Infraestructura propia multi-agente en Rust + Supabase + Express; operación verificable end-to-end.

## Propuesta de piloto

1. **Fase 1 (diagnóstico, 4-6 semanas)**: integración de lectura sobre datos del organismo piloto — sin migración de sistemas.
2. **Fase 2 (piloto acotado)**: una vertical (ej. reporte de sustentabilidad institucional o monitoreo de flota educativa) con accuracy publicada desde el día 1.
3. **Fase 3 (escala)**: expansión a otras verticales según resultados medidos — la métrica es pública, el Estado puede auditarla.

## Propiedad intelectual

67 innovaciones registradas internamente; filing provisional en curso para las claims prioritarias (calibración pública, sellado Merkle TSA, Sentinel educativo). IP #13 — Educational Sovereign Sentinel — diseñada específicamente para flotas de dispositivos educativos soberanos.

## Cumplimiento

- Términos, DPA, política de seguridad, SLA y descargo de riesgo publicados.
- Consent registry verificable implementado (requisito para datos de menores).
- Hoja de ruta "sovereign tier": despliegue dedicado por país para requisitos de residencia de datos (ver `docs/EXPANSION_GOBIERNO_LATAM_2026-12-18.md`).

## Contacto

ByeBut — Montevideo, Uruguay. Plataforma operativa en producción.
