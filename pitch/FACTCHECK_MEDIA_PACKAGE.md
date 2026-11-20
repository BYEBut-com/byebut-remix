# Paquete Comercial: FactCheck API + Auditoría de Desinformación para Medios

> Oferta empaquetada (producto + servicio) — 2026-11-19.
> Wedge #1 del modelo de monetización: ciclo de cierre de semanas, ticket $500–5K.

---

## 1. El producto (lo que ya existe y funciona)

**FactCheck API soberana** — verificación factual multi-país:

- `POST /api/v1/factcheck` — extrae claims de un texto → veredicto por claim
  (`supported | partially_supported | contradicted | insufficient_evidence`)
- ~110 países con fuentes oficiales nacionales frescas (INE UY, BCRA, BCB, FRED,
  Eurostat, World Bank) — **sin depender de Google**
- Salida `claim_review[]` JSON-LD schema.org — listo para SEO/embebido
- Webhooks, API keys por plan, rate limits, usage tracking
- Planes: **free 10/día · pro $49/mes (1.000/día) · business $299/mes**
- Self-serve: `POST /api/v1/factcheck-keys` (free instantáneo)
- Checkout: `POST /api/v1/factcheck/billing/checkout` → Mercado Pago

**Diferenciador vs competencia** (DeepInquiry $59–719, Wauldo $0.008/req,
Webz.io $0.15/check): fuentes oficiales nacionales soberanas + ClaimReview
nativo + precio de entrada 3–10× menor.

## 2. La consultoría (lo que vendemos encima)

**"Auditoría de Desinformación"** — usamos la API en lote sobre el archivo del
medio y entregamos:

| Entregable               | Descripción                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| Reporte de veracidad     | % de claims verificados/contradichos por sección, autor y período                                |
| Mapa de riesgo           | Temas y fuentes con mayor tasa de contradicción                                                  |
| ClaimReview pack         | Marcup JSON-LD listo para publicar en sus artículos                                              |
| Recomendación de proceso | Dónde integrar verificación pre-publicación (nuestro factcheck_gate ya existe para 5 conectores) |

**Precios**:

| Tier                 | Precio                | Incluye                                                   |
| -------------------- | --------------------- | --------------------------------------------------------- |
| Auditoría puntual    | **$1.500**            | 500 claims del archivo + reporte + 1 sesión de resultados |
| Retainer mensual     | **$800/mes**          | 2.000 claims/mes + monitoreo + actualizaciones            |
| API Business         | **$299/mes**          | self-serve, 10K verificaciones/día                        |
| Bundle auditoría+API | **$1.200 primer mes** | auditoría completa + 3 meses Business                     |

## 3. Script de outreach (copiar/pegar, adaptar)

> Asunto: Verificamos X claims de vuestros archivos — les muestro el resultado
>
> Hola [nombre], trabajo con ByeBut, una API de verificación factual que cruza
> cada afirmación contra fuentes oficiales nacionales (~110 países). Analizamos
> [N] notas de [sección] publicadas en [período] y encontramos que el [X]% de
> los claims verificables resultaron soportados, [Y]% parcialmente y [Z]%
> sin evidencia suficiente.
>
> Les comparto el informe resumen sin cargo. Si les sirve, el servicio continuo
> cuesta $800/mes e incluye el marcado ClaimReview para SEO.
>
> ¿Les interesa una llamada de 20 minutos?

## 4. Pipeline de cierre

1. **Lead**: lista de medios locales/regionales (diarios, portales, agencias).
2. **Gancho**: correr la auditoría gratuita sobre 100 claims públicos → mandar
   el resultado (eso ES el producto demo, no un mockup).
3. **Cierre**: retainer $800/mes o bundle $1.200.
4. **Upsell natural**: la API self-serve para su equipo de verificación.

## 5. Estado técnico para vender

- [x] API funcionando con 110 países y fuentes oficiales
- [x] Self-serve de keys free (`/api/v1/factcheck-keys`)
- [x] Checkout Mercado Pago para pro/business
- [x] ClaimReview JSON-LD para SEO del cliente
- [x] Gate pre-publicación para 5 conectores de marketing
- [ ] **Auto-activación post-pago**: webhook MP → emitir key pro/business
      (hoy la activación es manual — 30 min de trabajo en el webhook handler)
- [ ] Landing `/factcheck` con CTA de checkout funcionando (requiere deploy)

## 6. Métricas de éxito del wedge

| Hito                            | Target           |
| ------------------------------- | ---------------- |
| Auditorías gratuitas entregadas | 10               |
| Conversión a retainer           | 20% (2 clientes) |
| MRR al mes 3                    | $1.600–3.200     |
| Clientes API Business           | 2–3              |
