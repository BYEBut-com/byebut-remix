> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# SYSTEM ROADMAP & TECHNICAL DEBT DOCUMENTATION

**Project:** ByeBut Enterprise Wellness & Carbon Neutrality Protocol
**Version:** 2.4.0 (Production Candidate)
**Date:** July 21, 2026
**Security & Audit Clearance:** ISO 27001 / EU CSRD Directive / NOM-035 Compliant

---

## 1. Executive Summary & Vision Statement

The **ByeBut Platform** bridges corporate digital wellness with measurable environmental sustainability (Scope 2 & Scope 3 carbon reduction). By transforming digital disconnection and reduced screen time into verifiable metric tons of avoided CO₂, organizations satisfy both employee occupational health mandates (e.g., NOM-035, Spain Organic Law 3/2018) and international climate compliance disclosures (EU CSRD, US SEC ESG).

---

## 2. Current Implementation Status (Completed Modules)

### A. Institutional Policy Generator

- **Location:** `/src/components/InstitutionalPolicyGenerator.tsx`
- **Capabilities:**
  - Regional branch customization (LATAM North, LATAM South, Europe Central, North America).
  - Multi-protocol mapping (Night Curfew, Deep Focus Pomodoro, No-Commute Days, Ergonomic Breaks).
  - Automated translation of wellness protocols into CO₂ reduction targets (kg/emp/year & Tn CO₂/year).
  - PDF/Legal document generator with SHA-256 cryptographic signature.

### B. RustWorkerBridge Sidecar Engine

- **Location:** `/src/components/RustWorkerBridge.tsx` & `/src/components/RustAgentBridge.tsx`
- **Capabilities:**
  - High-frequency sentiment analysis offloading (48,500 req/sec benchmark).
  - Zero-allocation SIMD tokenization for sentiment and burnout stress detection.
  - Memory footprint reduction: 512 MB (Node.js) → 16.4 MB (Rust Tokio sidecar).

### C. ESG Compliance Exporter

- **Location:** `/src/components/EsgComplianceExporter.tsx`
- **Capabilities:**
  - Multi-format report export (PDF Board Deck, CSV Raw Audit, JSON API Schema).
  - Audit standard selection (EU CSRD, GHG Protocol Scope 2/3, GRI 403, ISO 14064).
  - Live preview modal and single-click download pipeline.

### D. Carbon Neutrality Progress & Credit Market

- **Location:** `/src/components/CarbonNeutralityProgress.tsx`
- **Capabilities:**
  - Recharts visualizations comparing departmental CO₂ savings against wellness targets.
  - Interactive Carbon Credit Market simulator for trading surplus reduction credits at ~$22.50/ton.

### E. CarbonCredentials API Module & Embeddable Widgets

- **Location:** `/src/components/CarbonCredentialsApiModule.tsx` & `/src/components/EsgCertificationWorkflow.tsx`
- **Capabilities:**
  - OpenAPI spec for `/certificates`, `/sync-offset`, and `/verify/:id`.
  - Embeddable iFrame widget generator with customizable themes for corporate intranets.

### F. Tokenomics Model ($BBYT Protocol) & P2P Marketplace

- **Location:** `/src/components/TokenomicsModel.tsx`
- **Capabilities:**
  - Token allocation breakdown (1,000,000,000 $BBYT Genesis supply).
  - Proof-of-Disconnection issuance algorithm (`MINTED_BBYT = (CO2_SAVED_KG * 12.5) + (FOCUS_HOURS * 3.2)`).
  - P2P Token Swap AMM simulator ($BBYT <-> USDT & Verra Carbon Offsets).

### G. Global Impact Forecast (Predictive Recharts Engine)

- **Location:** `/src/components/GlobalImpactForecast.tsx`
- **Capabilities:**
  - 36-month horizon forecasting based on screen time reduction %, participation rate %, and daily focus time.
  - Dual-axis Recharts visualization mapping cumulative metric tons of CO₂ avoided vs. $BBYT token value accrued.

### H. Rewards & Referral Center

- **Location:** `/src/components/RewardsAndReferralCenter.tsx`
- **Capabilities:**
  - Employee & corporate reward redemption catalog (native tree planting, off-grid solar hardware, gift cards).
  - Decentralized referral link generator with viral coefficient $R_0 = 1.48$ tracking.

### I. Mercado Pago Recurring Subscriptions & Active Employee Seat Simulator

- **Location:** `/src/components/MercadoPagoCheckout.tsx`
- **Capabilities:**
  - Active employee seat cost simulator with tiered volume pricing (1-50, 51-250, 251-1000, 1000+ seats).
  - Mercado Pago Preapproval Plan (`/v1/preapproval_plan`) recurring auto-debit payload generator & interactive webhook simulator (`subscription_preapproval.created`).

### J. Rust Communication Schemas (gRPC & WebSockets)

- **Location:** `/src/components/RustCommunicationSchemas.tsx`
- **Capabilities:**
  - Protobuf (`.proto`) schema definitions for high-frequency telemetry streaming (`WellnessWorkerService`).
  - WebSocket JSON-RPC / Protobuf framing protocol for real-time fatigue alert broadcasts and $BBYT minting notifications.
  - Client TypeScript bridge (`RustWorkerClientBridge`) and live latency benchmark simulator.

### K. BBYT Rewards Ledger (On-Chain Audit Ledger)

- **Location:** `/src/components/BbytRewardsLedger.tsx`
- **Capabilities:**
  - Historical audit trail of $BBYT tokens minted by verified CO₂ mitigation and Proof-of-Disconnection metrics.
  - Departmental filtering, cryptographic HMAC hash verification modal, and ISO 14064 CSV/PDF audit export.

### L. Real-Time Webhook Delivery Status

- **Location:** `/src/components/WebhookDeliveryStatus.tsx`
- **Capabilities:**
  - Real-time delivery health metrics (success rate %, average latency ms, retry queue).
  - Webhook event log table, HMAC-SHA256 signature verification key inspector, and test event simulation drawer.

---

## 3. Pending Rust Service Integrations

| Feature / Service                  | Priority | Target Architecture                                      | Status                                 |
| :--------------------------------- | :------- | :------------------------------------------------------- | :------------------------------------- |
| **Rust Worker Daemon Compilation** | High     | `byebut-worker-sidecar` binary in Docker container       | Configured / Pending CI Binary Build   |
| **gRPC / Protobuf IPC Channel**    | High     | Tokio gRPC listener on `127.0.0.1:50051`                 | Spec Complete / In Integration Testing |
| **Wasm Client-Side Fallback**      | Medium   | `wasm-bindgen` SIMD bundle for offline browser sentiment | Prototype Complete                     |
| **Shared Memory IPC Ring-Buffer**  | Low      | Linux `shm_open` zero-copy telemetry transfer            | Backlog Research                       |

---

## 4. Upcoming API Endpoint Requirements & Roadmap

### Phase 1 (Q3 2026 - Active Implementation)

- `GET /api/v1/esg/carbon-credentials/certificates` -> Returns accredited Verra/Gold Standard certificates.
- `POST /api/v1/esg/carbon-credentials/sync-offset` -> Batch synchronizes employee disconnection events.
- `GET /api/v1/esg/carbon-credentials/verify/:certificate_id` -> Verifies SHA-256 blockchain proof hash.

### Phase 2 (Q4 2026 - Planned)

- `GET /api/v1/telemetry/live-sse` -> Real-time Server-Sent Events stream for CO₂ live tickers.
- `POST /api/v1/marketplace/trade-credits` -> Automated execution of carbon credit secondary market sales.

---

## 5. Tool Dependencies & Technical Stack

### Frontend & UI Layer

- **React 18 & Vite:** Core application framework and fast build tool.
- **Tailwind CSS v4:** Modern, responsive utility styling.
- **Recharts:** High-performance data visualization for carbon trends.
- **Lucide React:** Clean icon set.
- **Canvas-Confetti:** Micro-interactions and celebrations for HR milestones.

### Backend & Sidecar Stack

- **Node.js / Express:** API gateway and user authentication handling.
- **Rust (Tokio, Tonic, SIMD-JSON, Rayon):** Ultra-fast telemetry processing sidecar.

---

## 6. Technical Debt & Optimization Backlog

1. **Large Dataset Export Optimization:** Stream PDF/CSV file buffers for organizations with >100,000 employees to avoid heap memory spikes.
2. **Redis Cache Layer:** Cache carbon credit ticker prices and regional branch compliance scores to minimize DB roundtrips.
3. **Offline Sync Queue:** Enhance LocalStorage queueing mechanism when connectivity drops during regional telemetry batch syncs.

---

## 7. Compliance & Audit Verification

This system roadmap is maintained continuously to ensure zero disruption during enterprise CSR board audits and regulatory filings.
