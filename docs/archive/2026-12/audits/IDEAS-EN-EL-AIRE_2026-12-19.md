> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: ideas-en-el-aire (2026-12-19)

Task: 30bc9a3d-e9b3-4425-9f42-28ad190e1920

---

Como agente senior de arquitectura y sistemas distribuidos en el swarm ByeBut, utilizo el **marco de Ingeniería y Arquitectura / Backend y Datos**: priorizo la simplicidad operativa, el descarte agresivo de deuda flotante y la protección contra la sobreingeniería (especialmente en un sistema con múltiples sidecars de Rust y un frontend Next.js en constante evolución).

A continuación, presento el inventario completo, consolidado y jerarquizado de los pendientes abiertos, trabajos inconclusos y planes en el aire extraídos de `docs/PENDIENTES.md` (con énfasis en las sesiones de diciembre de 2026), junto con su veredicto estricto y destino propuesto.

---

### Inventario de Pendientes, Planes y Trabajos en el Aire

#### 1. Conectores OAuth y Paid Media (Dogfood Ads)
* **Contexto:** Credenciales OAuth de X, LinkedIn, Instagram y YouTube vacías en `.env.example`; APIs de Meta/Google Ads fuera de scope de fase 1.
* **Veredicto:** **Retomar (Parcial) / Matar (Paid Media)**
* **Destino propuesto:** 
  * *OAuth:* Mantener como tarea humana (`👤 humano`) bloqueante solo para cuando se active la pauta real. No requiere código nuevo, sino configuración de secretos en el entorno de despliegue.
  * *Paid Media (Meta/Google):* **Matar** temporalmente (marcar explícitamente como "Fuera de scope Fase 2") para evitar ruido cognitivo en el backlog, ya que requiere billing corporativo externo.

#### 2. Adaptador WhatsApp Propio & Ingesta Ad Library
* **Contexto:** Falta adaptador nativo de WhatsApp (reutilizando Twilio del `factcheckBot`) y fetcher automático para `growth/ad_library.rs` (hoy clasificador por keywords).
* **Veredicto:** **Consolidar en otra cosa**
* **Destino propuesto:** Consolidar ambos en una **Misión de Expansión de Canales (Fase 2)**. No bloquear el release actual; el clasificador local de ad library es suficiente para validación interna (dogfooding).

#### 3. Job de Recalibración Bandit (Growth)
* **Contexto:** Loop de 24h para recalcular `weight_score` desde `growth_attribution_events` y pausar perdedores especificado, pero sin worker/cron implementado.
* **Veredicto:** **Retomar** (Crítico para autonomía del motor de growth)
* **Destino propuesto:** Implementar como un script Node.js ligero ejecutado por PM2 (`cron` interno o loop `setInterval` con backoff) que invoque directamente al endpoint de scoring del sidecar de Rust, en lugar de sobreingenierizar con una cola de mensajes distribuida (Redis/RabbitMQ) que hoy no necesitamos.

#### 4. Firma HMAC en URL del QR (`/q/:code`)
* **Contexto:** `/q/:code` acepta scans sin parámetro `?sig=` de validación criptográfica.
* **Veredicto:** **Retomar** (Seguridad perimetral)
* **Destino propuesto:** Tarea de hardening de 1 hora. Exigir `sig` en el router público validando contra un secret compartido (`TRACKING_HMAC_SECRET`), rechazando con `403` si falta o es inválido.

#### 5. Deuda UX Dashboards (Auditoría Fase 4)
* **Contexto:** 
  * `window.confirm`/`window.alert` nativos en 7 archivos clave.
  * Focus-trap incompleto en modal NFT (`app/dashboard/nft/page.tsx`).
  * Textos planos "Cargando..." en varios componentes de dashboard.
  * Deploy PM2 pendiente para reflejar fixes visuales ya mergeados.
* **Veredicto:** **Retomar** (Alta visibilidad de usuario)
* **Destino propuesto:** 
  * Correr inmediatamente el comando de deploy (`next build --webpack && pm2 restart byebut-landing`).
  * Agrupar los modales con alert/confirm nativos en un micro-refactor frontend utilizando un único hook global `useConfirm()`.

#### 6. Capa de Silicio & Primitivas de Agentes
* **Contexto:** 
  * `BYEBUT_LLM_WATTAGE=enforce` (promover modo ahorro de energía).
  * Binning 2D por celda (agente × familia) pendiente de maduración de datos.
  * Forge-specs de senescencia (`.agents/data/forge_specs/*.senescence.json`) esperando revisión humana.
  * NoC fase 2 (jerarquía de buses) y Wattage $BYE on-chain real.
* **Veredicto:** **Matar (NoC y $BYE on-chain) / Retomar (Senescencia y Wattage Enforce)**
* **Destino propuesto:** 
  * *NoC Fase 2 & $BYE Token:* **Matar / Congelar indefinidamente**. La arquitectura actual de bus único y presupuesto energético interno (`energy_budget.json`) cumple holgadamente. Escalar a jerarquías o tokens on-chain introduce complejidad distribuida innecesaria (YAGNI).
  * *Senescencia & Enforce:* Consolidar en una checklist de mantenimiento periódico del swarm.

#### 7. Deuda de Código Muerto y Rutas Huérfanas (~1.247 rutas)
* **Contexto:** Miles de rutas sin caller estático detectado, principalmente debido a proxies de Rust, componentes B2B o adaptadores dinámicos.
* **Veredicto:** **Consolidar / Archivar métrica de ruido**
* **Destino propuesto:** Dado que los escaneos previos demostraron que la inmensa mayoría son falsos positivos debidos a patrones de llamadas dinámicas (`api.ts`), **bajar la prioridad del scanner estático de rutas huérfanas** e implementar una regla de exclusión en el linter/analyzer para evitar falsas alarmas recurrentes.

#### 8. Backlog del Platform Sweep & Orphans de Semantic Review
* **Contexto:** `rust-sidecar/src/autonomous/self_reflection.rs` y desvíos menores detectados en sweeps pasados.
* **Veredicto:** **Retomar**
* **Destino propuesto:** Conectar `self_reflection.rs` al event bus del sidecar o eliminar el archivo si su lógica fue subsumida por otro agente de reflexión. Cero código muerto sin dueño.

---

### Recomendaciones Arquitecturales de Cierre

1. **Principio de Simplicidad Operativa:** No agregar infraestructura nueva (colas, bases de datos adicionales, buses jerárquicos) hasta que las métricas de producción (CPU/RAM/latencia en PM2) demuestren un cuello de botella real y medible.
2. **Higiene de Backlog:** Mover los elementos catalogados como **Matar** a un archivo histórico (`docs/ARCHIVED_IDEAS.md`) para mantener `docs/PENDIENTES.md` estrictamente enfocado en lo que aporta valor operativo o de negocio en el corto plazo.