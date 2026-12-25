> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Agent Development Guidelines

**Document Version:** 1.0
**Date:** 2026-08-17
**Status:** ACTIVE
**Reference:** docs/AGENT_DECISION.md

---

## Purpose

This document establishes clear governance rules for device agent development in ByeBut Remix to prevent confusion, technical debt, and architectural ambiguity.

---

## Component Definitions

### Device Agent (Endpoint Agent)

**Definition:** Software that runs directly on child devices (Windows, macOS, Linux, Android, iOS) and enforces parental controls.

**Responsibilities:**

- Network blocking and DNS filtering
- Application blocking and process termination
- Screen time tracking and analytics
- System tray icon and local UI
- Anti-tampering protection
- Auto-update system
- Device registration and authentication

**Production Agent:** `device-agent/` (Python)

---

### Backend Sidecar (Microservice)

**Definition:** Backend service that provides computational services to the platform, running on server infrastructure.

**Responsibilities:**

- Blind relay for E2E encrypted device-to-device communication
- Curfew engine calculations
- CO₂ tracking and environmental impact calculations
- Habit tracker validation
- XP calculator for gamification
- Sentiment analysis

**Production Service:** `rust-sidecar/` (Rust)

---

### Experimental Agent (Research)

**Definition:** Research project for future platform migration and architectural exploration.

**Purpose:**

- Security research (Ed25519, AES-256-GCM)
- Performance benchmarking
- Cross-platform readiness evaluation
- Architecture experimentation

**Experimental Project:** `rust-device-agent/` (Rust)

---

## Development Rules

### Rule 1: Production Enforcement Features

**All new endpoint enforcement features MUST be implemented in the Python Device Agent first.**

**Examples of enforcement features:**

- Network blocking rules
- DNS filtering mechanisms
- Application blocking logic
- Screen time tracking
- Anti-tampering protections
- Local UI components
- Auto-update functionality

**Rationale:** Python agent is production-ready with complete feature set, installer infrastructure, and customer deployments.

---

### Rule 2: Backend Computational Features

**Backend computational features belong in rust-sidecar, not in device agents.**

**Examples of backend features:**

- Blind relay E2E encryption
- Curfew engine calculations
- CO₂ tracking algorithms
- Habit validation logic
- XP calculation
- Sentiment analysis

**Rationale:** These are server-side computational services, not endpoint enforcement.

---

### Rule 3: Rust Device Agent Restrictions

**rust-device-agent/ is for research and experimentation ONLY.**

**Allowed Activities:**

- ✅ Security research (Ed25519, AES-256-GCM)
- ✅ Performance benchmarking vs Python
- ✅ Cross-platform architecture exploration
- ✅ Command processing experiments
- ✅ Firewall reconciliation research

**Prohibited Activities:**

- ❌ Production deployments
- ❌ Customer-facing releases
- ❌ Installer development
- ❌ Code signing
- ❌ Backend API changes without coordination
- ❌ Feature development without architectural review

**Rationale:** Rust agent is Alpha (PoC) and lacks critical production features (screen time, UI, anti-tampering, installers).

---

### Rule 4: No Parallel Agents

**Creating new device agent implementations without documented architectural decision is PROHIBITED.**

**Process for New Agent Proposals:**

1. **Create ADR (Architecture Decision Record):**
   - Document rationale for new agent
   - Compare with existing agents
   - Assess migration costs
   - Define timeline and resources

1. **Staff Engineer Review:**
   - Technical feasibility assessment
   - Risk evaluation
   - Impact on existing deployments

1. **Stakeholder Approval:**
   - Engineering team
   - Product team
   - Security team

1. **Documentation Update:**
   - Update AGENT_DECISION.md
   - Update this guidelines document
   - Update all relevant READMEs

**Rationale:** Prevents developer confusion, technical debt, and backend complexity.

---

## Feature Placement Guide

| Feature Type                    | Location             | Rationale              |
| ------------------------------- | -------------------- | ---------------------- |
| Network blocking (Windows)      | `device-agent/`      | Production enforcement |
| DNS filtering                   | `device-agent/`      | Production enforcement |
| Application blocking            | `device-agent/`      | Production enforcement |
| Screen time tracking            | `device-agent/`      | Production enforcement |
| System tray / local UI          | `device-agent/`      | Production enforcement |
| Anti-tampering                  | `device-agent/`      | Production enforcement |
| Auto-update                     | `device-agent/`      | Production enforcement |
| Installer infrastructure        | `device-agent/`      | Production deployment  |
| Ed25519 signatures research     | `rust-device-agent/` | Security research      |
| AES-256-GCM encryption research | `rust-device-agent/` | Security research      |
| Blind relay E2E                 | `rust-sidecar/`      | Backend service        |
| Curfew engine                   | `rust-sidecar/`      | Backend service        |
| CO₂ tracking                    | `rust-sidecar/`      | Backend service        |
| Habit validation                | `rust-sidecar/`      | Backend service        |
| XP calculation                  | `rust-sidecar/`      | Backend service        |
| Sentiment analysis              | `rust-sidecar/`      | Backend service        |

---

## Migration Path

### Hybrid Strategy (Current)

**Approach:** Python agent as orchestrator, Rust components for security/performance.

**Planned Integrations:**

1. Python-Rust FFI interface for crypto operations
2. Rust Ed25519 signatures integrated into Python agent
3. Rust AES-256-GCM for cross-platform state encryption
4. Performance benchmarking to guide migration decisions

**Timeline:** Days 31-90 per AGENT_DECISION.md

---

### Full Rust Migration (Future)

**Decision Point:** 12-18 months from decision date (2026-08-17)

**Prerequisites:**

- Feature parity with Python agent
- Complete installer infrastructure
- Code signing infrastructure
- Multi-platform support
- Comprehensive testing
- Cost-benefit analysis approval

**Process:**

1. Staff Engineer review
2. Stakeholder approval
3. Migration plan with rollback strategy
4. Phased rollout with beta testing

---

## Code Review Requirements

### Python Device Agent Changes

**Required Reviewers:**

- At least one senior engineer
- Security team (for enforcement changes)

**Checklist:**

- [ ] Backward compatibility maintained
- [ ] Security implications assessed
- [ ] Installer impact evaluated
- [ ] Documentation updated
- [ ] Tests added/updated

---

### Rust Device Agent Changes

**Required Reviewers:**

- Staff Engineer
- Security team

**Checklist:**

- [ ] Purpose is research/experimentation
- [ ] No production deployment risk
- [ ] Backend API coordination completed
- [ ] Documentation updated
- [ ] Experimental nature clearly marked

---

### Rust Sidecar Changes

**Required Reviewers:**

- Backend team lead
- At least one senior engineer

**Checklist:**

- [ ] No device enforcement features added
- [ ] Backend service scope maintained
- [ ] API changes documented
- [ ] Integration examples updated
- [ ] Tests added/updated

---

## Deployment Guidelines

### Python Device Agent

**Production Deployment:**

- ✅ Use official MSI installers (Windows)
- ✅ Code sign all releases
- ✅ Test on all supported platforms
- ✅ Follow semantic versioning
- ✅ Maintain backward compatibility

**Staging Deployment:**

- ✅ Test with beta customers
- ✅ Monitor for issues
- ✅ Rollback plan ready

---

### Rust Device Agent

**Deployment:**

- ❌ NO production deployments
- ❌ NO customer-facing releases
- ✅ Local testing only
- ✅ Research environments only

---

### Rust Sidecar

**Production Deployment:**

- ✅ Deploy as backend service (Railway, Fly.io)
- ✅ Containerized deployment
- ✅ Monitoring and observability
- ✅ API versioning

---

## Documentation Requirements

### All Components

**Required Documentation:**

- README with clear status and purpose
- API documentation (for services)
- Integration examples
- Deployment guides
- Troubleshooting guides

### Status Blocks

**Python Device Agent README:**

````**STATUS: PRODUCTION**
Este es el Device Agent oficial de producción para Windows.
Ver docs/AGENT_DECISION.md para la decisión arquitectónica oficial.

```text
**Rust Device Agent README:**

```**STATUS: FUTURE / EXPERIMENTAL**
No es el agente de producción. Ver docs/AGENT_DECISION.md para la decisión arquitectónica oficial.

```text
**Rust Sidecar README:**

```**STATUS: BACKEND SERVICE**
This is a backend microservice for computational services, NOT a device agent.
Ver docs/AGENT_DECISION.md para la decisión arquitectónica oficial.

```text
---

## Violation Consequences

### Intentional Violations

**First Offense:**

- Code review rejection
- Mandatory re-education on guidelines
- Team lead notification

**Second Offense:**

- Formal warning
- Architectural review required for all future changes
- Potential impact on performance review

**Third Offense:**

- Escalation to Staff Engineer
- Potential removal from agent-related projects

### Unintentional Violations

**Process:**

1. Gentle correction during code review
2. Explanation of rationale
3. Guidance to proper location
4. Documentation update if needed

---

## Questions and Clarifications

### Who to Contact

**Technical Questions:**

- Staff Engineer / System Architect

**Process Questions:**

- Engineering Team Lead

**Security Questions:**

- Security Team

### Requesting Exceptions

**Process:**

1. Document rationale for exception
2. Create ADR with impact analysis
3. Staff Engineer review
4. Stakeholder approval
5. Update this document with exception

---

## Document Maintenance

**Review Schedule:** Quarterly
**Owner:** Staff Engineer / System Architect
**Stakeholders:** Engineering Team, Product Team, Security Team

**Update Triggers:**

- New agent implementation proposed
- Migration milestones reached
- Architecture changes
- Security requirements change

---

## References

- **Decision Document:** docs/AGENT_DECISION.md
- **Architecture:** ARCHITECTURE.md
- **Current State:** docs/CURRENT_STATE.md
- **Changelog:** CHANGELOG.md

---

**Last Updated:** 2026-08-17
**Next Review:** 2026-11-17
````
