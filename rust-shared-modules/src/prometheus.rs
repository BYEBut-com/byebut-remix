//! Helper mínimo para exponer métricas en formato Prometheus
//! (text exposition format 0.0.4). Compartido por todos los sidecars
//! para que `/metrics` sea scrapeable de forma uniforme por el mesh.
//!
//! Uso:
//! ```ignore
//! let body = prometheus::render(&[
//!     ("byebut_uptime_seconds", "Uptime del sidecar", uptime as f64),
//!     ("byebut_requests_total", "Requests totales", total as f64),
//! ]);
//! HttpResponse::Ok()
//!     .content_type("text/plain; version=0.0.4; charset=utf-8")
//!     .body(body)
//! ```

/// Renderiza métricas como texto Prometheus. `name` debe ser `[a-zA-Z_:][a-zA-Z0-9_:]*`,
/// `help` una línea sin saltos, `value` numérico finito.
pub fn render(metrics: &[(&str, &str, f64)]) -> String {
    let mut out = String::with_capacity(metrics.len() * 96);
    for (name, help, value) in metrics {
        if !value.is_finite() {
            continue;
        }
        out.push_str("# HELP ");
        out.push_str(name);
        out.push(' ');
        out.push_str(help);
        out.push('\n');
        out.push_str("# TYPE ");
        out.push_str(name);
        out.push_str(" gauge\n");
        out.push_str(name);
        out.push(' ');
        out.push_str(&format!("{}", value));
        out.push('\n');
    }
    out
}

/// Métrica con labels (owned — los labels pueden venir de strings dinámicos).
/// Los nombres de label deben ser `[a-zA-Z_][a-zA-Z0-9_]*`; los valores se
/// escapan (`\`, `"`, `\n`).
pub struct LabeledMetric {
    pub name: &'static str,
    pub help: &'static str,
    pub labels: Vec<(String, String)>,
    pub value: f64,
}

fn escape_label_value(v: &str) -> String {
    v.replace('\\', "\\\\").replace('"', "\\\"").replace('\n', "\\n")
}

/// Renderiza gauges con labels en formato Prometheus.
/// HELP/TYPE se emiten UNA sola vez por nombre de métrica (requisito del
/// exposition format — Prometheus rechaza TYPE/HELP duplicados).
pub fn render_labeled(metrics: &[LabeledMetric]) -> String {
    let mut out = String::with_capacity(metrics.len() * 128);
    let mut declared: std::collections::BTreeSet<&str> = std::collections::BTreeSet::new();
    for m in metrics {
        if !m.value.is_finite() {
            continue;
        }
        if declared.insert(m.name) {
            out.push_str("# HELP ");
            out.push_str(m.name);
            out.push(' ');
            out.push_str(m.help);
            out.push('\n');
            out.push_str("# TYPE ");
            out.push_str(m.name);
            out.push_str(" gauge\n");
        }
        out.push_str(m.name);
        if !m.labels.is_empty() {
            out.push('{');
            for (i, (k, v)) in m.labels.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                out.push_str(k);
                out.push_str("=\"");
                out.push_str(&escape_label_value(v));
                out.push('"');
            }
            out.push('}');
        }
        out.push(' ');
        out.push_str(&format!("{}", m.value));
        out.push('\n');
    }
    out
}

/// Atajo para counters (TYPE counter).
pub fn render_counter(metrics: &[(&str, &str, f64)]) -> String {
    let mut out = String::with_capacity(metrics.len() * 96);
    for (name, help, value) in metrics {
        if !value.is_finite() {
            continue;
        }
        out.push_str("# HELP ");
        out.push_str(name);
        out.push(' ');
        out.push_str(help);
        out.push('\n');
        out.push_str("# TYPE ");
        out.push_str(name);
        out.push_str(" counter\n");
        out.push_str(name);
        out.push(' ');
        out.push_str(&format!("{}", value));
        out.push('\n');
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn render_produces_prometheus_format() {
        let body = render(&[("byebut_uptime_seconds", "Uptime", 42.0)]);
        assert!(body.contains("# HELP byebut_uptime_seconds Uptime"));
        assert!(body.contains("# TYPE byebut_uptime_seconds gauge"));
        assert!(body.contains("byebut_uptime_seconds 42"));
    }

    #[test]
    fn render_labeled_emits_labels_and_escapes() {
        let m = LabeledMetric {
            name: "byebut_battery_records",
            help: "Records por dominio",
            labels: vec![("domain".to_string(), "selfplay:timing \"x\"".to_string())],
            value: 10.0,
        };
        let body = render_labeled(&[m]);
        assert!(body.contains("byebut_battery_records{domain=\"selfplay:timing \\\"x\\\"\"} 10"));
    }

    #[test]
    fn render_skips_non_finite() {
        let body = render(&[("x", "h", f64::NAN), ("y", "h", 1.0)]);
        assert!(!body.contains("x "));
        assert!(body.contains("y 1"));
    }
}
