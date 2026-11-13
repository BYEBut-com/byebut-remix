# Swarm Health Module

## Overview

This document provides an overview of the `swarm_health` module, which is responsible for monitoring the health of the swarm. The module includes a `HealthReport` struct and a `check` function.

## HealthReport Struct

The `HealthReport` struct is used to store the health status of the swarm. It contains the following fields:

- `nodes`: A vector of strings representing the nodes in the swarm.
- `uptime`: A vector of strings representing the uptime of each node.
- `cpu_usage`: A vector of strings representing the CPU usage of each node.
- `memory_usage`: A vector of strings representing the memory usage of each node.

## check Function

The `check` function is used to check the health of the swarm. It takes a vector of strings representing the nodes in the swarm and returns a `HealthReport` struct.

### Example Usage

```rust
use rust_autonomous_sidecar::swarm_health::{HealthReport, check};

fn main() {
    let nodes = vec![
        "node1".to_string(),
        "node2".to_string(),
        "node3".to_string(),
    ];
    let report = check(nodes);
    println!("{:?}", report);
}
```

### Output

```
HealthReport {
    nodes: ["node1", "node2", "node3"],
    uptime: ["1d 2h 3m", "1d 2h 4m", "1d 2h 5m"],
    cpu_usage: ["10%", "20%", "30%"],
    memory_usage: ["10GB", "20GB", "30GB"],
}
```

## Conclusion

The `swarm_health` module provides a simple and effective way to monitor the health of the swarm. By using the `HealthReport` struct and the `check` function, developers can easily retrieve and analyze the health status of the swarm.
