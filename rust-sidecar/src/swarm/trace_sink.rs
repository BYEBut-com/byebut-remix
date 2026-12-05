use std::env;
use std::fs::{create_dir_all, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use swarm_harness::{DecisionTrace, Deviation, TraceSink};
use tracing::warn;

/// Append-only JSONL trace sink persisted per tenant — the swarm's
/// `.kiro/trace/` equivalent. One line per gate decision/deviation at
/// `SWARM_DATA_DIR/tenants/<tenant>/swarm_traces.jsonl`.
pub struct JsonlTraceSink {
    path: PathBuf,
}

impl JsonlTraceSink {
    pub fn for_tenant(tenant_id: &str) -> Self {
        let dir = env::var("SWARM_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("./data"));
        let sanitized = tenant_id.replace(['/', '\\', '.', ' '], "_");
        Self {
            path: dir
                .join("tenants")
                .join(sanitized)
                .join("swarm_traces.jsonl"),
        }
    }

    fn append_line(&self, kind: &str, data: &impl serde::Serialize) {
        if let Some(parent) = self.path.parent() {
            if let Err(e) = create_dir_all(parent) {
                warn!("JsonlTraceSink: create_dir_all failed: {e}");
                return;
            }
        }
        let record = serde_json::json!({ "kind": kind, "data": data });
        let Ok(line) = serde_json::to_string(&record) else {
            return;
        };
        match OpenOptions::new()
            .append(true)
            .create(true)
            .open(&self.path)
        {
            Ok(mut file) => {
                if let Err(e) = writeln!(file, "{line}") {
                    warn!("JsonlTraceSink: write failed: {e}");
                }
            }
            Err(e) => warn!("JsonlTraceSink: open failed: {e}"),
        }
    }
}

impl TraceSink for JsonlTraceSink {
    fn record_decision(&mut self, t: DecisionTrace) {
        self.append_line("decision", &t);
    }

    fn record_deviation(&mut self, d: Deviation) {
        self.append_line("deviation", &d);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use swarm_harness::{AutonomyLevel, Correction, Deviation, DeviationKind, SwarmAgent};

    #[test]
    fn persists_decision_and_deviation_as_jsonl() {
        let base =
            std::env::temp_dir().join(format!("byebut_trace_sink_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::env::set_var("SWARM_DATA_DIR", &base);
        let mut sink = JsonlTraceSink::for_tenant("tenant/test.trace");
        let path = base
            .join("tenants")
            .join("tenant_test_trace")
            .join("swarm_traces.jsonl");

        sink.record_decision(DecisionTrace {
            ts_unix_ms: 1,
            tenant_id: "tenant/test.trace".to_string(),
            correlation_id: "corr-1".to_string(),
            agent: SwarmAgent::Security,
            action: "raise_alert".to_string(),
            autonomy: AutonomyLevel::Shadow,
            gate: "Execute".to_string(),
            was_executed: false,
            pending_approval: false,
            hits: vec![],
            deviation_id: None,
            why: "test decision".to_string(),
        });
        sink.record_deviation(Deviation {
            id: "dev-1".to_string(),
            tenant_id: "tenant/test.trace".to_string(),
            correlation_id: "corr-1".to_string(),
            agent: SwarmAgent::Security,
            action: "raise_alert".to_string(),
            kind: DeviationKind::Pii,
            when_unix_ms: 1,
            where_detail: "meta".to_string(),
            why: "pii hit".to_string(),
            loop_n: 0,
            correction: Correction::Drop,
            sensor_hits: vec![],
        });

        let content = std::fs::read_to_string(&path).expect("trace file must exist");
        let lines: Vec<&str> = content.lines().collect();
        assert_eq!(lines.len(), 2);
        let first: serde_json::Value = serde_json::from_str(lines[0]).unwrap();
        assert_eq!(first["kind"], "decision");
        assert_eq!(first["data"]["action"], "raise_alert");
        assert_eq!(first["data"]["autonomy"], "Shadow");
        let second: serde_json::Value = serde_json::from_str(lines[1]).unwrap();
        assert_eq!(second["kind"], "deviation");
        assert_eq!(second["data"]["kind"], "Pii");
        assert_eq!(second["data"]["correction"], "Drop");
        let _ = std::fs::remove_dir_all(&base);
    }
}
