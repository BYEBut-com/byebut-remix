import { useState, useEffect } from 'react';
import { Cpu, Terminal, Play, Pause, RefreshCw, Zap, CheckCircle2, Copy, Check, ShieldCheck, HardDrive } from 'lucide-react';
import confetti from 'canvas-confetti';

interface AgentLog {
  id: string;
  time: string;
  level: 'INFO' | 'WARN' | 'DEBUG' | 'SUCCESS';
  module: string;
  message: string;
}

export default function RustAgentSimulator() {
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'terminal' | 'rust-code'>('terminal');
  const [copiedRustCode, setCopiedRustCode] = useState<boolean>(false);

  const [logs, setLogs] = useState<AgentLog[]>([
    {
      id: 'log_1',
      time: '10:25:01.004',
      level: 'INFO',
      module: 'byebut_agent::tokio_rt',
      message: 'Tokio async runtime initialized (4 worker threads, lock-free queues)'
    },
    {
      id: 'log_2',
      time: '10:25:01.012',
      level: 'SUCCESS',
      module: 'byebut_agent::hmac_verifier',
      message: 'HMAC-SHA256 signature key loaded from vault in 0.42ms'
    },
    {
      id: 'log_3',
      time: '10:25:01.050',
      level: 'INFO',
      module: 'byebut_agent::sqlite_cache',
      message: 'WAL Mode SQLite local cache synchronized (0 pending offline records)'
    },
    {
      id: 'log_4',
      time: '10:25:02.120',
      level: 'DEBUG',
      module: 'byebut_agent::telemetry_worker',
      message: 'Batch of 1,200 health telemetry frames verified & ingested [p99: 0.8ms]'
    }
  ]);

  // Live log stream simulation
  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(() => {
      const liveLogTemplates: Array<Omit<AgentLog, 'id' | 'time'>> = [
        {
          level: 'DEBUG',
          module: 'byebut_agent::telemetry_worker',
          message: 'Received 84 biometric ergonomics pulses. Deduplication hash OK.'
        },
        {
          level: 'INFO',
          module: 'byebut_agent::burnout_engine',
          message: 'Evaluating late-night messaging curfew rules for organization branch [0.15ms]'
        },
        {
          level: 'SUCCESS',
          module: 'byebut_agent::webhook_dispatcher',
          message: 'Webhook payload dispatched to Slack/Teams with valid HMAC signature'
        },
        {
          level: 'DEBUG',
          module: 'byebut_agent::scim_sync',
          message: 'SCIM v2.0 delta stream checked. Zero user discrepancies.'
        }
      ];

      const pick = liveLogTemplates[Math.floor(Math.random() * liveLogTemplates.length)];
      const nowStr = new Date().toTimeString().split(' ')[0] + '.' + Math.floor(Math.random() * 900 + 100);

      const newLog: AgentLog = {
        ...pick,
        id: `log_${Date.now()}`,
        time: nowStr
      };

      setLogs(prev => [newLog, ...prev.slice(0, 24)]);
    }, 2800);

    return () => clearInterval(interval);
  }, [isRunning]);

  const rustCodeSnippet = `// Rust Native Agent: \`byebut-agent-rs\`
// High-performance, zero-cost abstractions Tokio background worker

use tokio::sync::mpsc;
use serde::{Serialize, Deserialize};
use hmac::{Hmac, Mac};
use sha2::Sha256;

#[derive(Debug, Serialize, Deserialize)]
pub struct TelemetryFrame {
    pub org_id: String,
    pub timestamp_epoch_ms: u64,
    pub burnout_index: f32,
    pub overtime_flag: bool,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("[🦀 Rust Agent] Starting ByeBut Daemon v2.4...");
    let (tx, mut rx) = mpsc::channel::<TelemetryFrame>(10_000);

    // Spawn zero-allocation async worker loop
    tokio::spawn(async move {
        while let Some(frame) = rx.recv().await {
            let latency_us = process_frame_zero_copy(&frame);
            tracing::info!(target: "byebut_agent::worker", "Frame processed in {} µs", latency_us);
        }
    });

    // Run continuous telemetry sync pipeline
    byebut_agent::listen_event_stream(tx).await?;
    Ok(())
}

fn process_frame_zero_copy(frame: &TelemetryFrame) -> u64 {
    // Sub-millisecond HMAC signature check and local SQLite WAL write
    0 // Zero allocation sub-ms execution
}`;

  const handleCopyRustCode = () => {
    navigator.clipboard.writeText(rustCodeSnippet);
    setCopiedRustCode(true);
    setTimeout(() => setCopiedRustCode(false), 2000);
  };

  return (
    <div className="bg-slate-950 text-white p-7 rounded-3xl border border-slate-800 shadow-2xl space-y-6 text-left" id="rust-agent-simulator">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-orange-500/20 border border-orange-500/30 rounded-2xl text-orange-400">
            <Cpu className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-white">
                Agente Nativo en Rust (byebut-agent-rs Daemon)
              </h3>
              <span className="text-[10px] font-mono font-extrabold bg-orange-500/20 text-orange-400 border border-orange-500/30 px-2.5 py-0.5 rounded-full uppercase">
                🦀 Compiled Rust Binary
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans">
              Agente autónomo de alto rendimiento programado en Rust con ejecuciones sub-milisegundo y consumo de memoria &lt; 4MB.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`px-3.5 py-1.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              isRunning ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40' : 'bg-slate-800 text-slate-400'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Agente Activo' : 'Pausado'}
          </button>
        </div>
      </div>

      {/* Rust Agent Specs KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs">
        <div className="p-3.5 bg-slate-900/80 rounded-2xl border border-slate-800 space-y-0.5">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Uso de Memoria (RAM):</span>
          <span className="text-lg font-black text-emerald-400">3.8 MB</span>
        </div>

        <div className="p-3.5 bg-slate-900/80 rounded-2xl border border-slate-800 space-y-0.5">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Latencia de Ingesta:</span>
          <span className="text-lg font-black text-orange-400">&lt; 0.8 ms</span>
        </div>

        <div className="p-3.5 bg-slate-900/80 rounded-2xl border border-slate-800 space-y-0.5">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Tokio Async Hilos:</span>
          <span className="text-lg font-black text-blue-400">4 Workers</span>
        </div>

        <div className="p-3.5 bg-slate-900/80 rounded-2xl border border-slate-800 space-y-0.5">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Seguridad HMAC:</span>
          <span className="text-lg font-black text-purple-400">SHA-256 Validated</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between border-b border-slate-800 text-xs font-mono">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('terminal')}
            className={`px-4 py-2 border-b-2 font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
              activeTab === 'terminal'
                ? 'border-orange-500 text-orange-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Consola Terminal en Vivo
          </button>

          <button
            onClick={() => setActiveTab('rust-code')}
            className={`px-4 py-2 border-b-2 font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
              activeTab === 'rust-code'
                ? 'border-orange-500 text-orange-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Código Fuente main.rs
          </button>
        </div>
      </div>

      {/* Terminal View */}
      {activeTab === 'terminal' && (
        <div className="space-y-2 font-mono text-[11px]">
          <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800/90 max-h-[300px] overflow-y-auto space-y-1.5">
            {logs.map((log) => (
              <div key={log.id} className="flex items-start gap-2.5 leading-snug">
                <span className="text-slate-500 shrink-0">{log.time}</span>
                <span className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold shrink-0 ${
                  log.level === 'SUCCESS' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                  log.level === 'WARN' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                  log.level === 'DEBUG' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                  'bg-orange-500/20 text-orange-400 border border-orange-500/30'
                }`}>
                  {log.level}
                </span>
                <span className="text-slate-400 shrink-0 font-bold">[{log.module}]</span>
                <span className="text-slate-200">{log.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Code View */}
      {activeTab === 'rust-code' && (
        <div className="space-y-2 font-mono text-[11px]">
          <div className="flex justify-between items-center text-slate-400 pb-1">
            <span>byebut-agent-rs/src/main.rs</span>
            <button
              onClick={handleCopyRustCode}
              className="text-orange-400 hover:text-orange-300 flex items-center gap-1 cursor-pointer font-bold"
            >
              {copiedRustCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedRustCode ? 'Copiado' : 'Copiar Rust Code'}
            </button>
          </div>
          <pre className="p-4 bg-slate-900 rounded-2xl border border-slate-800 text-orange-200 overflow-x-auto leading-relaxed">
            {rustCodeSnippet}
          </pre>
        </div>
      )}
    </div>
  );
}
