// BYEBUT PROPRIETARY - TRADE SECRET
// NEXUS Performance Benchmark

use rust_shared_modules::nexus::{AgentStatus, NexusEngine, SubagentNode};
use std::time::Instant;

fn main() {
    println!("🚀 NEXUS Performance Benchmark");
    println!("==============================\n");

    benchmark_routing_latency();
    benchmark_task_throughput();
    benchmark_load_balancing();
    benchmark_scalability();

    println!("\n✅ Benchmark complete");
}

fn benchmark_routing_latency() {
    println!("📊 Benchmark: Routing Latency");

    let nexus = NexusEngine::new();
    let iterations = 1000;

    let start = Instant::now();
    for i in 0..iterations {
        let task_id = format!("task_{}", i);
        nexus.route_task(&task_id, "debt_scan");
    }
    let duration = start.elapsed();

    let avg_latency_ns = duration.as_nanos() / iterations as u128;
    let avg_latency_us = avg_latency_ns as f64 / 1000.0;

    println!("   Total time: {:?}", duration);
    println!("   Iterations: {}", iterations);
    println!("   Average latency: {:.2} μs", avg_latency_us);
    println!(
        "   Throughput: {:.0} tasks/sec",
        iterations as f64 / duration.as_secs_f64()
    );
    println!();
}

fn benchmark_task_throughput() {
    println!("📊 Benchmark: Task Throughput");

    let nexus = NexusEngine::new();
    let tasks = vec![
        "debt_scan",
        "remediation",
        "test_gen",
        "impact_testing",
        "co2_audit",
        "merkle_cert",
        "zk_proof",
        "security_sentry",
        "relay",
        "mesh_sync",
        "prediction",
        "ml_tuning",
        "perf_profile",
        "oom_prevention",
        "curfew",
        "screentime",
    ];

    let iterations = 10000;
    let start = Instant::now();

    for i in 0..iterations {
        let task_id = format!("task_{}", i);
        let capability = tasks[i % tasks.len()];
        nexus.route_task(&task_id, capability);
    }

    let duration = start.elapsed();
    let throughput = iterations as f64 / duration.as_secs_f64();

    println!("   Total tasks: {}", iterations);
    println!("   Total time: {:?}", duration);
    println!("   Throughput: {:.0} tasks/sec", throughput);
    println!(
        "   Avg time per task: {:.2} μs",
        duration.as_micros() as f64 / iterations as f64
    );
    println!();
}

fn benchmark_load_balancing() {
    println!("📊 Benchmark: Load Balancing");

    let mut nexus = NexusEngine::new();

    // Add multiple agents with same capability
    for i in 0..10 {
        let node = SubagentNode {
            agent_id: format!("load_agent_{}", i),
            name: format!("Load Agent {}", i),
            capabilities: vec!["test_capability".to_string()],
            status: AgentStatus::Healthy,
            current_load_pct: (i as f64) * 10.0,
            avg_latency_ms: i as u64 * 5,
            last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
        };
        nexus.mesh_mut().register_node(node);
    }

    let iterations = 1000;
    let mut assignment_counts = std::collections::HashMap::new();

    let start = Instant::now();
    for i in 0..iterations {
        let task_id = format!("task_{}", i);
        if let Some(routing) = nexus.route_task(&task_id, "test_capability") {
            *assignment_counts
                .entry(routing.assigned_agent_id)
                .or_insert(0) += 1;
        }
    }
    let duration = start.elapsed();

    println!("   Total tasks: {}", iterations);
    println!("   Total time: {:?}", duration);
    println!("   Distribution:");
    for (agent_id, count) in assignment_counts {
        let percentage = (count as f64 / iterations as f64) * 100.0;
        println!("     {}: {} ({:.1}%)", agent_id, count, percentage);
    }
    println!();
}

fn benchmark_scalability() {
    println!("📊 Benchmark: Scalability");

    let agent_counts = vec![1, 2, 4, 8, 16, 32];

    for agent_count in agent_counts {
        let mut nexus = NexusEngine::new();

        // Clear default agents
        nexus = NexusEngine::new();

        // Add custom agents
        for i in 0..agent_count {
            let node = SubagentNode {
                agent_id: format!("scale_agent_{}", i),
                name: format!("Scale Agent {}", i),
                capabilities: vec!["test_capability".to_string()],
                status: AgentStatus::Healthy,
                current_load_pct: 0.0,
                avg_latency_ms: 0,
                last_heartbeat_epoch_ms: chrono::Utc::now().timestamp_millis() as u64,
            };
            nexus.mesh_mut().register_node(node);
        }

        let iterations = 1000;
        let start = Instant::now();

        for i in 0..iterations {
            let task_id = format!("task_{}", i);
            nexus.route_task(&task_id, "test_capability");
        }

        let duration = start.elapsed();
        let throughput = iterations as f64 / duration.as_secs_f64();

        println!(
            "   Agents: {:2} | Throughput: {:.0} tasks/sec | Avg latency: {:.2} μs",
            agent_count,
            throughput,
            duration.as_micros() as f64 / iterations as f64
        );
    }
    println!();
}
