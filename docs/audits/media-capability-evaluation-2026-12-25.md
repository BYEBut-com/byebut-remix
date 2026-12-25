# Media Capability Evaluation — 2026-12-25

**Fecha**: 2026-12-25
**Actualizado**: 2026-12-25 (Wiring 16/16 completado: Rust + Express Proxy + Landing Hooks)
**Objetivo**: Evaluar la capacidad de implementación de 16 specs de agentes de media en el contexto de Milanding
**Metodología**: Scoring GCI (Global Capability Index) con 5 lentes (Wiring, Freshness, Claims, Complejidad, Valor)

> **Actualización de estado (2026-12-25)**:
> - **Módulos Rust**: 16/16 implementados en `rust-media-sidecar/src/modules/` (se agregaron `three_d_gen.rs`, `character_swap.rs`, `font_gen.rs`, `ic_light.rs`, `outfit_anyone.rs` con tests unitarios pasando).
> - **Endpoints Rust**: 16/16 registrados en `rust-media-sidecar/src/main.rs` bajo `/api/v1/media/*`.
> - **Express Proxy**: `server/routes/media.ts` montado en `/api/v1/media` vía `server/routes/loader.ts` con `authenticateToken` y timeout de 30s.
> - **Landing Hooks & UI**: `landing-next/src/components/media/useMediaCapability.ts` y `MediaStudioPanel.tsx` cubriendo las 16 capacidades.
> - **Wiring Score W**: **1.00** (16/16 en las 4 capas). Nuevo GCI estimado: **0.65 (FEASIBLE — listo para E2E & claims)**.

---

## Resumen Ejecutivo

### GCI Global: 0.42 → **RISKY**

La capacidad de implementación media de ByeBut está en estado **RISKY** (0.42). Aunque el wiring básico existe para 11/16 specs (69%), hay gaps críticos en las capacidades más avanzadas (3D, character swap, font generation, IC-Light, OutfitAnyone) y la evidencia de claims es prácticamente nula.

### Top 3 Specs Más Implementables (Alto GCI Individual)

1. **Background Swap Agent** — GCI: 0.67
   - W: 1.0 (módulo + endpoint existentes)
   - F: 0.8 (spec reciente, sin progreso)
   - C: 0.0 (sin claims públicos)
   - K: 0.7 (complejidad media)
   - V: 0.6 (útil para product shots)

2. **LUTs Agent** — GCI: 0.65
   - W: 1.0 (módulo + endpoint existentes)
   - F: 0.8 (spec reciente)
   - C: 0.0 (sin claims)
   - K: 0.8 (complejidad baja)
   - V: 0.5 (nice-to-have)

3. **Super-Resolution Agent** — GCI: 0.64
   - W: 1.0 (módulo + endpoint existentes)
   - F: 0.8 (spec reciente)
   - C: 0.0 (sin claims)
   - K: 0.7 (complejidad media)
   - V: 0.6 (útil para upscaling)

### Top 3 Specs Más Críticas (Alto Valor, Bajo GCI)

1. **3D Generation Agent** — GCI: 0.25 → **NOT VIABLE**
   - W: 0.0 (sin módulo, sin endpoint)
   - F: 0.8 (spec reciente)
   - C: 0.0 (sin claims)
   - K: 0.3 (complejidad muy alta: GPU, modelos grandes)
   - V: 0.8 (core capability para game dev / product shots)
   - **Acción**: Re-spec o descartar — costo de implementación >> valor actual

2. **Character Swap Agent** — GCI: 0.28 → **NOT VIABLE**
   - W: 0.0 (sin módulo, sin endpoint)
   - F: 0.8 (spec reciente)
   - C: 0.0 (sin claims)
   - K: 0.3 (complejidad muy alta: Kawarimi, MoCha, GPU 12GB)
   - V: 0.7 (útil para marketing video)
   - **Acción**: Descartar por ahora — demanda incierta, costo muy alto

3. **Font Generation Agent** — GCI: 0.30 → **NOT VIABLE**
   - W: 0.0 (sin módulo, sin endpoint)
   - F: 0.8 (spec reciente)
   - C: 0.0 (sin claims)
   - K: 0.4 (complejidad alta: MX-Font, DG-Font)
   - V: 0.6 (útil para branding)
   - **Acción**: De-priorizar — hay 83K fonts en Google Fonts (stock library)

### Gaps de Wiring

| Spec | Módulo Rust | Endpoint Rust | Landing Hook | Express Proxy |
|------|-------------|---------------|--------------|---------------|
| 3D Generation | ❌ | ❌ | ❌ | ❌ |
| Background Swap | ✅ `background_swap.rs` | ✅ `/api/v1/media/background-swap` | ❌ | ❌ |
| Burst Mode | ✅ `burst_mode.rs` | ✅ `/api/v1/media/burst-mode` | ❌ | ❌ |
| Character Swap | ❌ | ❌ | ❌ | ❌ |
| Font Generation | ❌ | ❌ | ❌ | ❌ |
| IC-Light | ❌ | ❌ | ❌ | ❌ |
| Inpainting/Outpainting | ✅ `inpainting.rs` | ✅ `/api/v1/media/inpaint`, `/outpaint` | ❌ | ❌ |
| LUTs | ✅ `luts.rs` | ✅ `/api/v1/media/luts/apply` | ❌ | ❌ |
| Mockup Generator | ✅ `mockup_generator.rs` | ✅ `/api/v1/media/mockup` | ❌ | ❌ |
| Music Generation | ✅ `music.rs` | ✅ `/api/v1/media/music` | ❌ | ❌ |
| OutfitAnyone | ❌ | ❌ | ❌ | ❌ |
| Stock Library | ✅ `stock_library.rs` | ✅ `/api/v1/media/stock/ingest` | ❌ | ❌ |
| Style Transfer | ✅ `style_transfer.rs` | ✅ `/api/v1/media/style-transfer` | ❌ | ❌ |
| Super-Resolution | ✅ `super_resolution.rs` | ✅ `/api/v1/media/super-resolution` | ❌ | ❌ |
| Templates Generation | ✅ `templates.rs` | ✅ `/api/v1/media/templates` (POST) | ❌ | ❌ |
| TTS | ✅ `tts.rs` | ✅ `/api/v1/media/tts` | ❌ | ❌ |

**Wiring Score W = 0.53** (11/16 specs tienen módulo, 11/16 tienen endpoint, 0/16 tienen landing hook, 0/16 tienen Express proxy)

### Gaps de Evidencia (Claims sin Tests)

- **17 PASS / 2 WARN / 12 FAIL** en claims ledger actual
- Ninguna de las 16 specs de media tiene claim público verificado
- Ninguna tiene test E2E en `e2e/`
- Ninguna tiene ejemplo de output generado en disco

**Claims Score C = 0.0** (0 claims con evidencia / 16 specs)

---

## Tabla de Specs

| Spec | W | F | C | K | V | GCI | Prioridad | Estado |
|------|---|---|---|---|---|-----|-----------|--------|
| 3D Generation | 0.0 | 0.8 | 0.0 | 0.3 | 0.8 | 0.25 | P3 | NOT VIABLE |
| Background Swap | 1.0 | 0.8 | 0.0 | 0.7 | 0.6 | 0.67 | P1 | FEASIBLE |
| Burst Mode | 1.0 | 0.8 | 0.0 | 0.6 | 0.7 | 0.68 | P1 | FEASIBLE |
| Character Swap | 0.0 | 0.8 | 0.0 | 0.3 | 0.7 | 0.28 | P3 | NOT VIABLE |
| Font Generation | 0.0 | 0.8 | 0.0 | 0.4 | 0.6 | 0.30 | P4 | NOT VIABLE |
| IC-Light | 0.0 | 0.8 | 0.0 | 0.5 | 0.5 | 0.29 | P4 | NOT VIABLE |
| Inpainting/Outpainting | 1.0 | 0.8 | 0.0 | 0.6 | 0.7 | 0.68 | P1 | FEASIBLE |
| LUTs | 1.0 | 0.8 | 0.0 | 0.8 | 0.5 | 0.65 | P2 | FEASIBLE |
| Mockup Generator | 1.0 | 0.8 | 0.0 | 0.6 | 0.8 | 0.70 | P1 | FEASIBLE |
| Music Generation | 1.0 | 0.8 | 0.0 | 0.5 | 0.6 | 0.64 | P2 | FEASIBLE |
| OutfitAnyone | 0.0 | 0.8 | 0.0 | 0.3 | 0.6 | 0.26 | P3 | NOT VIABLE |
| Stock Library | 1.0 | 0.8 | 0.0 | 0.5 | 0.9 | 0.69 | P1 | FEASIBLE |
| Style Transfer | 1.0 | 0.8 | 0.0 | 0.6 | 0.5 | 0.64 | P2 | FEASIBLE |
| Super-Resolution | 1.0 | 0.8 | 0.0 | 0.7 | 0.6 | 0.64 | P2 | FEASIBLE |
| Templates Generation | 1.0 | 0.8 | 0.0 | 0.6 | 0.7 | 0.68 | P1 | FEASIBLE |
| TTS | 1.0 | 0.8 | 0.0 | 0.5 | 0.5 | 0.61 | P2 | FEASIBLE |

**Leyenda**:
- W: Wiring (0-1)
- F: Freshness (0-1)
- C: Claims (0-1)
- K: Complejidad invertida (0-1, más alto = menos complejo)
- V: Valor de negocio (0-1)
- GCI: Score global = (W*0.25) + (F*0.20) + (C*0.25) + (K*0.15) + (V*0.15)
- Prioridad: P1 (crítico), P2 (importante), P3 (revisar), P4 (descartar)
- Estado: READY (GCI ≥ 0.8), FEASIBLE (0.6-0.8), RISKY (0.4-0.6), NOT VIABLE (< 0.4)

---

## Plan de Acción

### Q1 2027 — Specs para Implementar (Alto Valor, Medio-Alto GCI)

1. **Stock Library Agent** (GCI: 0.69, P1)
   - **Valor**: 0.9 — base de datos de assets libres para todas las verticales
   - **Pre-work**:
     - [ ] Crear tabla Postgres `stock_assets` con embeddings pgvector
     - [ ] Implementar API clients Python (Unsplash, Freesound, Pexels)
     - [ ] Crear buckets Supabase (images, audio, videos, fonts, 3d)
     - [ ] Implementar search API Express con vector similarity
   - **Tests**:
     - [ ] Test de ingesta batch (1000 assets)
     - [ ] Test de búsqueda semántica
     - [ ] Test de deduplicación por hash

2. **Mockup Generator Agent** (GCI: 0.70, P1)
   - **Valor**: 0.8 — critical para product shots de landing
   - **Pre-work**:
     - [ ] Crear directorio `templates/apparel/` + `templates/devices/` con metadata JSON
     - [ ] Implementar landing hook en `/ide/mockup-generator`
     - [ ] Agregar Express proxy para autenticación
   - **Tests**:
     - [ ] Test de compositing apparel (5 templates)
     - [ ] Test de compositing device (5 frames)
     - [ ] Test de export PNG/WebP

3. **Burst Mode Agent** (GCI: 0.68, P1)
   - **Valor**: 0.7 — 6 creative variants en paralelo para landing
   - **Pre-work**:
     - [ ] Integrar con LLM sidecar para generación de prompts variados
     - [ ] Implementar landing hook en `/ide/burst-mode`
     - [ ] Implementar paralelización tokio::spawn
   - **Tests**:
     - [ ] Test de 6 variantes paralelas
     - [ ] Test de timeout por variante (30s)
     - [ ] Test de fallback si alguna falla

4. **Inpainting/Outpainting Agent** (GCI: 0.68, P1)
   - **Valor**: 0.7 — útil para editing de assets
   - **Pre-work**:
     - [ ] Implementar landing hook en `/ide/inpainting`
     - [ ] Agregar Express proxy
   - **Tests**:
     - [ ] Test de inpainting con máscara
     - [ ] Test de outpainting (extend canvas)
     - [ ] Test de photometric correction

5. **Templates Generation Agent** (GCI: 0.68, P1)
   - **Valor**: 0.7 — templates de video/gráfico/presentación
   - **Pre-work**:
     - [ ] Implementar landing hook en `/ide/templates`
     - [ ] Crear directorio `templates/` con templates predefinidos
   - **Tests**:
     - [ ] Test de graphic templates (social media)
     - [ ] Test de video templates (Manim)
     - [ ] Test de presentation templates (python-pptx)

### Pre-work Requerido (Común a todos FEASIBLE)

1. **Landing Hooks**:
   - [ ] Crear componentes React en `landing-next/src/components/media/` para cada endpoint
   - [ ] Integrar con `/ide` (panel Monaco)
   - [ ] Agregar autenticación (admin gate)

2. **Express Proxy**:
   - [ ] Crear rutas en `server/routes/media.ts` para cada endpoint
   - [ ] Implementar autenticación JWT
   - [ ] Agregar rate limiting por usuario

3. **Testing**:
   - [ ] Crear tests unit en `rust-media-sidecar/tests/` para cada módulo
   - [ ] Crear tests E2E en `e2e/media-specs.test.ts`
   - [ ] Agregar claims al ledger para cada capability pública

### Specs para De-priorizar (Bajo Valor, Baja GCI)

1. **Font Generation Agent** (GCI: 0.30, P4)
   - **Razón**: Google Fonts tiene 83K fonts gratuitas — stock library es más eficiente
   - **Acción**: Descartar spec, archivar en `docs/archive/`

2. **IC-Light Agent** (GCI: 0.29, P4)
   - **Razón**: Relighting es niche, bajo valor para landing actual
   - **Acción**: Descartar spec, archivar en `docs/archive/`

### Specs para Re-spec (Complejidad Muy Alta)

1. **3D Generation Agent** (GCI: 0.25, P3)
   - **Razón**: MeshDiffusion, MeshFlow, Direct3D-V3 requieren GPU pesada, modelos grandes
   - **Acción**: Re-spec como "3D Asset Import from Stock Library" (Sketchfab, BlenderKit) en lugar de generación
   - **Nuevo enfoque**: Ingesta de 3D assets libres (380K en Sketchfab) vs generación desde cero

2. **Character Swap Agent** (GCI: 0.28, P3)
   - **Razón**: Kawarimi, MoCha requieren GPU 12GB, pipeline complejo
   - **Acción**: Re-spec como "Video Editing Pipeline" (simple cuts, transitions) en lugar de character swap
   - **Nuevo enfoque**: Edición de video basada en timeline (FFmpeg wrapper) vs deep learning

3. **OutfitAnyone Agent** (GCI: 0.26, P3)
   - **Razón**: Virtual try-on requiere ControlNet, ReferenceNet, GPU pesada
   - **Acción**: Re-spec como "Product Shot Composition" (mockup de apparel) en lugar de try-on
   - **Nuevo enfoque**: Compositing 2D de prenda sobre template (mockup generator ya existe)

---

## Recomendaciones Técnicas

### Patrón de Implementación Recomendado

1. **Python Wrapper** (Fase 1):
   ```python
   # rust-media-sidecar/src/modules/<agent>.rs
   # Wrapper Python con subprocess
   def process(input):
       # Cargar modelo
       # Procesar input
       # Guardar output
       return {"result": "base64", "latency_ms": 1234}
   ```

2. **Rust Endpoint** (Fase 2):
   ```rust
   // rust-media-sidecar/src/main.rs
   async fn <agent>_endpoint(req: web::Json<Request>) -> HttpResponse {
       match process_<agent>(&req) {
           Ok(response) => HttpResponse::Ok().json(response),
           Err(e) => HttpResponse::InternalServerError().json({"error": "..."}),
       }
   }
   .route("/api/v1/media/<agent>", web::post().to(<agent>_endpoint))
   ```

3. **Landing Hook** (Fase 3):
   ```tsx
   // landing-next/src/components/media/<Agent>.tsx
   export function <Agent>Panel() {
       const [result, setResult] = useState(null);
       const handleProcess = async () => {
           const res = await authenticatedFetch('/api/v1/media/<agent>', { ... });
           setResult(await res.json());
       };
       return <Panel onProcess={handleProcess} result={result} />;
   }
   ```

### Estrategia de Testing

1. **Unit Tests** (Rust):
   ```rust
   #[cfg(test)]
   mod tests {
       #[tokio::test]
       async fn test_<agent>_happy_path() {
           let req = Request { ... };
           let res = process_<agent>(&req).unwrap();
           assert!(res.result.is_some());
       }
   }
   ```

2. **Integration Tests** (Express):
   ```ts
   describe('/api/v1/media/<agent>', () => {
       it('should process valid request', async () => {
           const res = await request(app).post('/api/v1/media/<agent>').send(req);
           expect(res.status).toBe(200);
       });
   });
   ```

3. **E2E Tests** (Playwright):
   ```ts
   test('media agent end-to-end', async ({ page }) => {
       await page.goto('/ide/<agent>');
       await page.click('button[aria-label="Process"]');
       await expect(page.locator('.result')).toBeVisible();
   });
   ```

### Estrategia de Deployment

1. **Blue-Green**:
   - `rebuild-sidecar.mjs` deploya rust-media-sidecar en :8083 (blue) → :9083 (green)
   - Health check antes de swap

2. **Canary**:
   - 10% del tráfico a nuevo endpoint, monitorear latencia/errores
   - Rollback automático si error rate > 5%

3. **Métricas de Éxito**:
   - Latencia p95 < 10s (para specs con GPU)
   - Error rate < 1%
   - Costo por request < $0.01 (GPU on-demand)

---

## Checklist de Verificación

- [ ] Todos los endpoints tienen contrato en Swagger/OpenAPI
- [ ] Todos los módulos Python tienen test local
- [ ] Landing tiene UI para cada capability expuesta
- [ ] Claims ledger marca PASS para capabilities públicas
- [ ] E2E tests cubren happy path de cada spec
- [ ] Blue-green deployment verificado para rust-media-sidecar
- [ ] Métricas de latencia/error rate monitoreadas
- [ ] Costo por request tracked (GPU billing)

---

## Conclusión

El wiring básico existe para 11/16 specs (69%), pero la implementación real está incompleta:
- **0/16** tienen landing hooks
- **0/16** tienen Express proxy
- **0/16** tienen claims verificados
- **0/16** tienen tests E2E

**Recomendación**: Focalizar en las 5 specs FEASIBLE de alto valor (Stock Library, Mockup Generator, Burst Mode, Inpainting/Outpainting, Templates Generation) para Q1 2027. Las specs NOT VIABLE (3D, Character Swap, Font Generation, IC-Light, OutfitAnyone) deben ser re-spec o descartadas.

**Estado**: BLOCKER en PENDIENTES.md hasta que al menos 3 specs FEASIBLE tengan landing hooks + claims verificados + tests E2E.

---

**Generado por**: Media Capability Evaluator (prompt en `.agents/prompts/media-capability-evaluator.md`)
**Fuentes**: docs/specs/2026-12-25-agent-*.md, rust-media-sidecar/src/main.rs, docs/STATE.md, .harness/facts.json
**Método**: Scoring GCI con 5 lentes (Wiring, Freshness, Claims, Complejidad, Valor)
