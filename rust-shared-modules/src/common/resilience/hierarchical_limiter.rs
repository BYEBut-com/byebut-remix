//! HierarchicalLimiter — alloys D2.4 (límite global + por-cliente)
//! con watermark de histéresis B4.4, FASE 3c.
//!
//! Modelo: **concurrencia in-flight**, no tasa QPS. Cada `acquire`
//! toma un "permit" que se devuelve al hacer `drop` del [`Permit`]
//! (RAII). Tres umbrales sobre `inflight` global:
//!
//! ```text
//! inflight < low                → healthy: cuota por-cliente plena
//! low ≤ inflight < high         → degraded: cuota por-cliente a la mitad
//! inflight ≥ high               → over_high: shed total (deny a todos)
//! ```
//!
//! **Histéresis** (B4.4): una vez que `inflight ≥ high` el flag
//! `over_high` queda prendido y se sheddea TODO — no solo el excedente
//! — hasta que `inflight < low`. Sin histéresis, un sistema oscilando
//! alrededor del umbral flappearía entre admit/deny en cada request.
//! El flag es estado interno bajo Mutex → multi-productor seguro
//! (el snippet original era single-producer y se rompía con varios).
//!
//! Jerarquía (D2.4): el límite global protege el recurso compartido
//! (ej. Ollama, un sidecar upstream) y el por-cliente evita que UN
//! agente/vertical acapare toda la cuota — el gap real detectado:
//! "un agente en loop puede ahogar a los demás".
//!
//! `deny` no espera ni encola: devuelve [`DenyReason`] al instante
//! (fail-fast). Quien llama decide si traduce a error, a retry con
//! backoff o a DLQ — el limiter no impone política de rechazo.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

/// Configuración del limiter. Invariantes (validadas en `new`):
/// `low_watermark < high_watermark ≤ global_max`, `per_client_max ≥ 1`.
#[derive(Clone, Copy, Debug)]
pub struct LimiterConfig {
    /// Techo absoluto de ejecuciones concurrentes globales.
    pub global_max: usize,
    /// Watermark alto: `inflight ≥ high` → over_high (shed total).
    pub high_watermark: usize,
    /// Watermark bajo: salida de over_high cuando `inflight < low`;
    /// también inicio de la banda degraded (cuota por-cliente /2).
    pub low_watermark: usize,
    /// Máximo concurrente por cliente en estado healthy.
    pub per_client_max: usize,
}

/// Por qué se denegó una adquisición.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DenyReason {
    /// `over_high` activo o `inflight ≥ high_watermark`: se rechaza
    /// TODO hasta drenar por debajo de `low_watermark`.
// @debt(id="debt-0a8e1e1f555ca170", rank=19, roi=0.4)
// @debt(id="debt-0a8e1e1f555ca170", rank=19, roi=0.4)
// @debt(id="debt-0a8e1e1f555ca170", rank=19, roi=0.4)
// @debt(id="debt-0a8e1e1f555ca170", rank=19, roi=0.4)
// @debt(id="debt-0a8e1e1f555ca170", rank=19, roi=0.4)
// @debt(id="debt-0a8e1e1f555ca170", rank=18, roi=0.4)
// @debt(id="debt-0a8e1e1f555ca170", rank=18, roi=0.4)
// @debt(id="debt-0a8e1e1f555ca170", rank=27, roi=0.4)
    GlobalSaturated,
    /// El cliente ya tiene `per_client_max` (o la mitad en degraded)
    /// ejecuciones in-flight — los demás clientes no se ven afectados.
    ClientSaturated,
}

/// Resultado de `acquire`. `Permit` es RAII: libera su slot al drop.
pub enum Admission {
    Permit(Permit),
    Denied { reason: DenyReason },
}

impl Admission {
    pub fn is_permit(&self) -> bool {
        matches!(self, Admission::Permit(_))
    }

    /// Consume la admission y devuelve el `Permit` si fue concedido.
    pub fn into_permit(self) -> Option<Permit> {
        match self {
            Admission::Permit(p) => Some(p),
            Admission::Denied { .. } => None,
        }
    }
}

struct Inner {
    inflight: usize,
    per_client: HashMap<String, usize>,
    over_high: bool,
    cfg: LimiterConfig,
}

/// Limitador jerárquico con watermark de histéresis. Estado interno
/// bajo `Mutex` (secciones críticas de nanosegundos — nunca se
/// mantiene a través de `.await`; el [`Permit`] sí puede cruzar
/// awaits porque solo guarda `Arc` + key).
pub struct HierarchicalLimiter {
    inner: Arc<Mutex<Inner>>,
}

/// Guard RAII de un slot de concurrencia. Al `drop` decrementa el
/// contador global y el del cliente. `Send + Sync` (solo `Arc` + `String`).
pub struct Permit {
    inner: Arc<Mutex<Inner>>,
    client: String,
}

impl Permit {
    /// Libera el slot explícitamente (equivale a `drop`, pero permite
    /// soltar antes de que termine el scope).
    pub fn release(self) {
        drop(self);
    }
}

impl Drop for Permit {
    fn drop(&mut self) {
        let mut g = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        g.inflight = g.inflight.saturating_sub(1);
        if let Some(c) = g.per_client.get_mut(&self.client) {
            *c = c.saturating_sub(1);
            if *c == 0 {
                g.per_client.remove(&self.client);
            }
        }
    }
}

impl HierarchicalLimiter {
    /// Crea el limiter. `assert!` en invariantes: `low < high ≤ global`
    /// y `per_client ≥ 1` — una config inválida es bug de wiring, no
    /// caso de runtime.
    pub fn new(cfg: LimiterConfig) -> Self {
        assert!(cfg.per_client_max >= 1, "per_client_max debe ser ≥ 1");
        // low ≥ 1: con low=0 la condición de salida `inflight < low`
        // sería inalcanzable y over_high no se limpiaría nunca.
        assert!(cfg.low_watermark >= 1, "low_watermark debe ser ≥ 1");
        assert!(
            cfg.low_watermark < cfg.high_watermark,
            "low < high requerido"
        );
        assert!(
            cfg.high_watermark <= cfg.global_max,
            "high ≤ global_max requerido"
        );
        Self {
            inner: Arc::new(Mutex::new(Inner {
                inflight: 0,
                per_client: HashMap::new(),
                over_high: false,
                cfg,
            })),
        }
    }

    /// Snapshot de contadores (para métricas/tests).
    pub fn stats(&self) -> (usize, usize, bool) {
        let g = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        (g.inflight, g.per_client.len(), g.over_high)
    }

    /// Intenta adquirir un slot para `client`. Nunca bloquea.
    ///
    /// Orden de evaluación:
    /// 1. Si `over_high` y `inflight < low` → sale de over_high (histeresis).
    /// 2. Si `over_high` o `inflight ≥ high` → marca over_high y deny.
    /// 3. Cuota por-cliente: `per_client_max` healthy, mitad (mín 1)
    ///    cuando `inflight ≥ low` (banda degraded — degradación gradual:
    ///    no se corta de golpe, se achica la cuota por actor).
    pub fn acquire(&self, client: &str) -> Admission {
        let mut g = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let cfg = g.cfg;

        // Histeresis: solo se sale de over_high por debajo del watermark bajo.
        if g.over_high && g.inflight < cfg.low_watermark {
            g.over_high = false;
        }
        if g.over_high || g.inflight >= cfg.high_watermark {
            g.over_high = true;
            return Admission::Denied {
                reason: DenyReason::GlobalSaturated,
            };
        }

        // Banda degraded: entre low y high la cuota por-cliente se reduce
        // a la mitad (mínimo 1) — presión sostenida achica el fan-out
        // por actor antes de cortar todo.
        let client_cap = if g.inflight >= cfg.low_watermark {
            (cfg.per_client_max / 2).max(1)
        } else {
            cfg.per_client_max
        };
        let count = g.per_client.entry(client.to_string()).or_insert(0);
        if *count >= client_cap {
            return Admission::Denied {
                reason: DenyReason::ClientSaturated,
            };
        }
        *count += 1;
        g.inflight += 1;
        Admission::Permit(Permit {
            inner: Arc::clone(&self.inner),
            client: client.to_string(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg() -> LimiterConfig {
        // global 4, high 3, low 1, por-cliente 2 → banda degraded en
        // inflight ∈ {1,2}: cuota por-cliente baja a 1.
        LimiterConfig {
            global_max: 4,
            high_watermark: 3,
            low_watermark: 1,
            per_client_max: 2,
        }
    }

    #[test]
    fn per_client_cap_enforced_healthy() {
        // low=1 → con inflight=0 (healthy) el cap por-cliente es pleno.
        let lim = HierarchicalLimiter::new(LimiterConfig {
            global_max: 10,
            high_watermark: 8,
            low_watermark: 1,
            per_client_max: 2,
        });
        let _p1 = lim.acquire("a").into_permit().unwrap(); // inflight 0→1
                                                           // inflight=1 ≥ low → banda degraded → cap "a" = max(2/2,1)=1, ya tiene 1 → deny
        assert!(matches!(
            lim.acquire("a"),
            Admission::Denied {
                reason: DenyReason::ClientSaturated
            }
        ));
        // "b" no tiene slots → en degraded cap=1 → permite 1
        assert!(lim.acquire("b").is_permit());
        // "c" igual → permite 1 (inflight=3 < high=8)
        assert!(lim.acquire("c").is_permit());
    }

    #[test]
    fn degraded_band_halves_client_cap() {
        // cfg(): low=1 → con 1 in-flight ya estamos en banda degraded.
        let lim = HierarchicalLimiter::new(cfg());
        let p = lim.acquire("a").into_permit().unwrap(); // inflight 0→1
                                                         // Ahora inflight=1 ≥ low → degraded: cap por-cliente = max(2/2,1)=1.
                                                         // "a" ya tiene 1 → deny; "b" tiene 0 < 1 → permit.
        assert!(matches!(
            lim.acquire("a"),
            Admission::Denied {
                reason: DenyReason::ClientSaturated
            }
        ));
        assert!(lim.acquire("b").is_permit());
        drop(p);
    }

    #[test]
    fn high_watermark_sheds_all_with_hysteresis() {
        let lim = HierarchicalLimiter::new(cfg()); // high=3, low=1
        let mut held = Vec::new();
        // Llenar hasta high=3: acquires de clientes distintos.
        held.push(lim.acquire("a").into_permit().unwrap()); // inflight 1 (banda degraded)
        held.push(lim.acquire("b").into_permit().unwrap()); // inflight 2
        held.push(lim.acquire("c").into_permit().unwrap()); // inflight 3 → NO: acquire evalúa ANTES de incrementar.
                                                            // acquire "c": inflight=2 < high=3 → pasa; queda inflight=3, over_high aún false.
                                                            // Siguiente acquire: inflight=3 ≥ high → over_high + deny total.
        assert!(matches!(
            lim.acquire("d"),
            Admission::Denied {
                reason: DenyReason::GlobalSaturated
            }
        ));
        assert!(matches!(
            lim.acquire("a"),
            Admission::Denied {
                reason: DenyReason::GlobalSaturated
            }
        ));
        // Histeresis: liberar hasta inflight < low=1 → solo cuando quede 0.
        drop(held.pop()); // inflight 2 — sigue over_high
        assert!(matches!(
            lim.acquire("x"),
            Admission::Denied {
                reason: DenyReason::GlobalSaturated
            }
        ));
        drop(held.pop()); // inflight 1 — sigue over_high (1 < low=1 es falso)
        assert!(matches!(
            lim.acquire("x"),
            Admission::Denied {
                reason: DenyReason::GlobalSaturated
            }
        ));
        drop(held.pop()); // inflight 0 < low → próxima acquire limpia over_high y permite
        assert!(lim.acquire("x").is_permit());
    }

    #[test]
    fn permit_release_frees_slots() {
        let lim = HierarchicalLimiter::new(cfg());
        {
            let _p = lim.acquire("a").into_permit().unwrap();
            assert_eq!(lim.stats().0, 1);
        }
        assert_eq!(lim.stats().0, 0);
        // per_client quedó vacío tras release
        assert_eq!(lim.stats().1, 0);
    }

    #[test]
    fn multi_client_share_global() {
        let lim = HierarchicalLimiter::new(LimiterConfig {
            global_max: 4,
            high_watermark: 2,
            low_watermark: 1,
            per_client_max: 5,
        });
        let p1 = lim.acquire("a").into_permit().unwrap(); // inflight 1
        let p2 = lim.acquire("b").into_permit().unwrap(); // inflight 2
                                                          // inflight=2 ≥ high=2 → over_high + shed total
        assert!(matches!(
            lim.acquire("c"),
            Admission::Denied {
                reason: DenyReason::GlobalSaturated
            }
        ));
        drop(p2); // inflight 1 — over_high persiste (1 < low=1 falso)
        assert!(matches!(
            lim.acquire("c"),
            Admission::Denied {
                reason: DenyReason::GlobalSaturated
            }
        ));
        drop(p1); // inflight 0 < low=1 → se limpia over_high
        assert!(lim.acquire("c").is_permit());
    }
}
