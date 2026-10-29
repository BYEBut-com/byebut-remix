// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Memory Sentinel Process Monitor

use sysinfo::System;
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub struct ProcessSample {
    pub pid: u32,
    pub name: String,
    pub memory_rss_bytes: u64,
    pub cpu_usage: f32,
}

pub struct ProcessMonitor {
    system: System,
    monitored_names: Vec<String>,
}

impl ProcessMonitor {
    pub fn new(monitored_names: Vec<String>) -> Self {
        let mut system = System::new_all();
        system.refresh_all();
        Self {
            system,
            monitored_names,
        }
    }

    pub fn scan(&mut self) -> HashMap<String, ProcessSample> {
        self.system.refresh_processes();
        let mut results = HashMap::new();

        for (pid, process) in self.system.processes() {
            let proc_name = process.name().to_string();
            
            for target in &self.monitored_names {
                if proc_name.to_lowercase().contains(&target.to_lowercase()) {
                    let sample = ProcessSample {
                        pid: pid.as_u32(),
                        name: proc_name.clone(),
                        memory_rss_bytes: process.memory(),
                        cpu_usage: process.cpu_usage(),
                    };
                    results.insert(proc_name.clone(), sample);
                    break;
                }
            }
        }

        results
    }

    pub fn total_memory_bytes(&self) -> u64 {
        self.system.total_memory()
    }

    pub fn used_memory_bytes(&self) -> u64 {
        self.system.used_memory()
    }
}
