// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Task Dispatcher Module

use rust_shared_modules::chronos::ChronosEngine;
use rust_shared_modules::nexus::NexusEngine;
use std::sync::Arc;

pub struct TaskDispatcher {
    nexus: Arc<std::sync::Mutex<NexusEngine>>,
    chronos: Arc<ChronosEngine>,
}

impl TaskDispatcher {
    pub fn new() -> Self {
        Self {
            nexus: Arc::new(std::sync::Mutex::new(NexusEngine::new())),
            chronos: Arc::new(ChronosEngine::new("x86_64-pc-windows-msvc")),
        }
    }

    pub fn nexus(&self) -> Arc<std::sync::Mutex<NexusEngine>> {
        self.nexus.clone()
    }

    pub fn chronos(&self) -> Arc<ChronosEngine> {
        self.chronos.clone()
    }
}

impl Default for TaskDispatcher {
    fn default() -> Self {
        Self::new()
    }
}
