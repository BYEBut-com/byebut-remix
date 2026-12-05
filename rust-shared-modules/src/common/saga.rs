//! Saga con compensaciones — orquestación de pasos forward/backward.
//!
//! Patrón saga: cada [`Step`] tiene `forward` (ejecuta) y `backward`
//! (compensa). Si un paso falla, los completados se compensan en ORDEN
//! INVERSO. Variantes:
//! - [`Orchestrator`]: falla rápida, sin retries.
//! - [`RetrySaga`]: cada step reintenta hasta `max_retries` antes de
//!   declarar falla y gatillar la compensación.
//!
//! Uso natural: pipelines multi-paso con side-effects (provisioning,
//! writes a DB/servicios) donde un fallo a mitad de camino requiere
//! rollback ordenado. Hoy `execute_pipeline` del orchestrator continúa
//! tras errores — este módulo cubre el caso donde NO se puede seguir.
//!
//! Origen: familia K1 del batch de snippets verificados (2026-11-28).
//! Genérico sobre el contexto `I` y error `E` (String por default en
//! los orchestrators; fn pointers = composición estática, std-only).

/// Un paso de saga: forward ejecuta y devuelve `Result<(), E>`;
/// backward compensa (no puede fallar — best-effort por contrato).
pub struct Step<I, E = String> {
    pub name: &'static str,
    pub forward: fn(&mut I) -> Result<(), E>,
    pub backward: fn(&mut I),
}

/// Orchestrator: corre steps en orden; al primer fallo compensa en
/// reversa los completados. Devuelve `Err((índice, error))`.
pub struct Orchestrator<I, E = String> {
    steps: Vec<Step<I, E>>,
}

impl<I, E> Orchestrator<I, E> {
    pub fn new(steps: Vec<Step<I, E>>) -> Self {
        Self { steps }
    }
    pub fn run(&self, ctx: &mut I) -> Result<(), (usize, E)> {
        let mut done: Vec<usize> = Vec::new();
        for (i, s) in self.steps.iter().enumerate() {
            if let Err(e) = (s.forward)(ctx) {
                for &j in done.iter().rev() {
                    (self.steps[j].backward)(ctx);
                }
                return Err((i, e));
            }
            done.push(i);
        }
        Ok(())
    }
}

/// RetrySaga: cada step reintenta hasta `max_retries` veces antes de
/// declarar falla; la compensación corre igual que en Orchestrator.
pub struct RetrySaga<I, E = String> {
    steps: Vec<Step<I, E>>,
    max_retries: u32,
}

impl<I, E> RetrySaga<I, E> {
    pub fn new(steps: Vec<Step<I, E>>, max_retries: u32) -> Self {
        Self { steps, max_retries }
    }
    pub fn run(&self, ctx: &mut I) -> Result<(), (usize, E)> {
        let mut done: Vec<usize> = Vec::new();
        for (i, s) in self.steps.iter().enumerate() {
            let mut attempts = 0u32;
            let result = loop {
                match (s.forward)(ctx) {
                    Ok(()) => break Ok(()),
                    Err(e) => {
                        attempts += 1;
                        if attempts > self.max_retries {
                            break Err(e);
                        }
                    }
                }
            };
            if let Err(e) = result {
                for &j in done.iter().rev() {
                    (self.steps[j].backward)(ctx);
                }
                return Err((i, e));
            }
            done.push(i);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct C {
        attempt: u32,
        log: Vec<&'static str>,
    }
    fn ok(c: &mut C) -> Result<(), String> {
        c.log.push("f");
        Ok(())
    }
    fn ok_b(c: &mut C) {
        c.log.push("b");
    }
    fn fail(c: &mut C) -> Result<(), String> {
        c.log.push("F");
        Err("boom".into())
    }
    fn fail_b(c: &mut C) {
        c.log.push("B");
    }
    fn flaky(c: &mut C) -> Result<(), String> {
        c.attempt += 1;
        if c.attempt >= 2 {
            Ok(())
        } else {
            c.log.push("x");
            Err("retry".into())
        }
    }

    #[test]
    fn orchestrator_success_path() {
        let orch = Orchestrator::new(vec![
            Step {
                name: "a",
                forward: ok,
                backward: ok_b,
            },
            Step {
                name: "b",
                forward: ok,
                backward: ok_b,
            },
        ]);
        let mut c = C {
            attempt: 0,
            log: vec![],
        };
        assert!(orch.run(&mut c).is_ok());
        assert_eq!(c.log, vec!["f", "f"]);
    }

    #[test]
    fn orchestrator_compensates_in_reverse() {
        let orch = Orchestrator::new(vec![
            Step {
                name: "a",
                forward: ok,
                backward: ok_b,
            },
            Step {
                name: "b",
                forward: ok,
                backward: ok_b,
            },
            Step {
                name: "c",
                forward: fail,
                backward: fail_b,
            },
        ]);
        let mut c = C {
            attempt: 0,
            log: vec![],
        };
        let r = orch.run(&mut c);
        assert!(r.is_err());
        // f,f,F luego compensación reversa de a y b (no de c: nunca completó)
        assert_eq!(c.log, vec!["f", "f", "F", "b", "b"]);
    }

    #[test]
    fn retry_saga_retries_until_success() {
        let s = RetrySaga::new(
            vec![Step {
                name: "flaky",
                forward: flaky,
                backward: fail_b,
            }],
            3,
        );
        let mut c = C {
            attempt: 0,
            log: vec![],
        };
        assert!(s.run(&mut c).is_ok());
        assert_eq!(c.attempt, 2);
    }

    #[test]
    fn retry_saga_exhausts_then_compensates() {
        fn always_fail(_c: &mut C) -> Result<(), String> {
            Err("x".into())
        }
        let s = RetrySaga::new(
            vec![
                Step {
                    name: "ok",
                    forward: ok,
                    backward: ok_b,
                },
                Step {
                    name: "bad",
                    forward: always_fail,
                    backward: fail_b,
                },
            ],
            2,
        );
        let mut c = C {
            attempt: 0,
            log: vec![],
        };
        assert!(s.run(&mut c).is_err());
        // ok corrió, bad falló tras 3 intentos, se compensó ok
        assert_eq!(c.log, vec!["f", "b"]);
    }

    #[test]
    fn generic_error_type() {
        #[derive(Debug, PartialEq)]
        struct MyErr;
        struct C2;
        fn f(_c: &mut C2) -> Result<(), MyErr> {
            Err(MyErr)
        }
        let s = Orchestrator::new(vec![Step::<C2, MyErr> {
            name: "x",
            forward: f,
            backward: |_| {},
        }]);
        let mut c = C2;
        assert_eq!(s.run(&mut c), Err((0, MyErr)));
    }
}
