# Decisión propuesta — Pricing MediaForge (generación imagen/video por API)

**Fecha**: 2026-12-08 · **Estado**: propuesta del swarm/análisis — decisión final del humano
**Alcance**: `server/routes/mediaForge.ts` + `packages/pricing` (DATA_PRICING.apiAccess hoy)

## Contexto

MediaForge ya existe: API key `bb_*` por organización, quota mensual, rate limit 30/min en `/generate`, bridge a `rust-media-sidecar :8083` (BSRE sovereign render). Respuesta síncrona, video clamp 1-15s, hoy **sin storage persistente** en la respuesta (aunque el pipeline `/api/v1/video/generate` de Express ya sube a R2 — MediaForge podría reusarlo).

**Costo marginal nuestro hoy**: ~cero por generación (render procedural local en CPU + R2 gratis hasta 10GB). Si en el futuro enchufamos modelos reales (fal.ai/Replicate), el costo pasa a $0.003-0.03/imagen y $0.05-0.15/seg de video.

## Benchmark de mercado (verificado 2026-12)

| Competidor                  | Imagen     | Video                                     |
| --------------------------- | ---------- | ----------------------------------------- |
| fal.ai FLUX.1 schnell       | $0.003/img | —                                         |
| fal.ai/Replicate FLUX.1 dev | $0.025/img | —                                         |
| Stability SD3.5 Large       | $0.065/img | —                                         |
| Kling 2.1 (720p)            | —          | $0.25-0.90 por clip 5-10s (~$0.05-0.09/s) |
| Runway Gen-4 Turbo          | —          | $0.05/s                                   |
| Luma Ray 2                  | —          | $0.50-1.62 por clip (~$0.10/s)            |
| Runway Gen-4.5              | —          | $0.12/s                                   |

Rango mercado: imagen $0.003-0.10 · video $0.04-0.55/seg.

## Opciones evaluadas

**A) Pay-as-you-go puro** (como Replicate/fal): $0.02/img, $0.08/s video. Simple, pero sin ingreso recurrente predecible y competís de igual a igual con gigantes.

**B) Suscripción flat actual** (`DATA_PRICING.apiAccess` $200/mes, 10k calls, $0.01 overage): predecible pero no diferencia imagen de video (el video cuesta ~15-30× más compute) y no tiene tiers de entrada — frena adopción.

**C) Híbrido recomendado**: suscripción con **créditos de generación** diferenciados por tipo + overage.

## Propuesta C — números concretos

Unidad: **1 crédito imagen** o **1 crédito video-segundo** (un video de 5s = 5 créditos).

| Plan           | Precio/mes | Créditos incluidos                   | Overage                   |
| -------------- | ---------- | ------------------------------------ | ------------------------- |
| **Starter**    | $29        | 300 (ej: 300 imgs ó 60 videos de 5s) | img $0.05 · video $0.04/s |
| **Pro**        | $99        | 1.500                                | img $0.04 · video $0.03/s |
| **Studio**     | $299       | 6.000                                | img $0.03 · video $0.02/s |
| **Enterprise** | custom     | volumen + SLA                        | negociado                 |

**Justificación**:

- Video a $0.02-0.04/s queda **50-70% debajo del mercado** ($0.05-0.12/s en Kling/Runway/Luma) — ventaja real porque nuestro costo es ~0 hoy; cuando enchufemos modelos pagos, el margen sigue siendo positivo a estos precios.
- Imagen a $0.03-0.05 vs mercado $0.003-0.10: no competimos por precio en imagen (es commodity), competimos por **vertical integrada** (la imagen/video ya vive en tu dashboard, tu NFT, tu ESG).
- Starter $29 captura developers/indie hackers que hoy pagarían $200 flat o se van a fal.ai.

**Regla de oro**: no bajar precios hasta que exista medición de costo real por generación (hoy procedural ≈ $0; con modelos pagos hay que re-cotizar).

## Riesgos

- Procedural ≠ calidad FLUX real: clientes que comparen calidad pueden churn → mitigar siendo honesto en el catálogo `/models` (ya existe) y ofreciendo upgrade path a modelos premium como "tier Studio+".
- Quota actual es "calls", no "unidades de cómputo" — hay que migrar el metering de `api_keys` a créditos (trabajo de ~1-2 días).

## Pasos si se aprueba

1. Agregar `credit_balance`/`credit_type` al metering de `api_keys` (o tabla `mediaforge_usage`).
2. Publicar tiers en `packages/pricing` (nueva categoría `MEDIAFORGE_PRICING`) + página `/pricing` o `/developers`.
3. Cablear `/generate` para descontar créditos por tipo (img=1, video=duration_seconds) y devolver 402 con `credits_exhausted` al llegar a 0.
4. Reusar el path R2 de `/api/v1/video/generate` para que MediaForge devuelva `storage_url` persistente (hoy devuelve base64 efímero).
