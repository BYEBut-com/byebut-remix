// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Security Auditor Module

pub mod transit_scanner;

use std::sync::Arc;
use rust_shared_modules::guardian::GuardianEngine;
use transit_scanner::{TransitScanner, TransitSecurityFinding};

pub struct SecurityAuditor {
    guardian: Arc<GuardianEngine>,
}

impl SecurityAuditor {
    pub fn new() -> Self {
        Self {
            guardian: Arc::new(GuardianEngine::new()),
        }
    }

    pub fn guardian(&self) -> Arc<GuardianEngine> {
        self.guardian.clone()
    }

    pub fn inspect_transit(&self, path: &str, body: &[u8]) -> Vec<TransitSecurityFinding> {
        TransitScanner::scan_payload(path, body)
    }
}

impl Default for SecurityAuditor {
    fn default() -> Self {
        Self::new()
    }
}
