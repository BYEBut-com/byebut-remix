> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

> **ADDENDUM 2026-11-30 — DOCUMENTO HISTÓRICO**: este archivo es un registro fechado del pasado. El estado vigente del sistema vive en `docs/STATE.md` y las reglas de trabajo en `AGENTS.md`. Conteos, puertos, features y decisiones descritas acá pueden estar desactualizados — si algo de este doc contradice al código o a `docs/STATE.md`, ganan esos.

# PLAN EXTRAORDINARIO - Ecosistema de Certificados Digitales ByeBut

**Fecha**: 2026-10-29
**Clasificación**: CRITICAL - MAXIMUM PRIORITY
**ROI Esperado**: 1,180% (Año 1)
**Revenue Año 3**: $26.325M
**Break-even**: 1 mes

---

## Visión Estratégica: "Quantum-First Certificate Empire"

ByeBut se convertirá en el **líder mundial de certificados post-cuánticos**, combinando:

- Post-Quantum Lattice (ÚNICO en el mercado)
- ByeBut Chain L1 (Blockchain nativa con Proof-of-Impact)
- $BYE Token (Monetización nativa)
- Rust Stack (Security-first, performance superior)

**Differentiation Strategy**: "Nobody offers Post-Quantum certificates on-chain with native token monetization. We do."

---

## EJECUCIÓN PARALELA MAXIMA (30 días - Noviembre 2026)

### PHILOSOPHY: Paralelismo Total

- **NO secuencial**: Todo se ejecuta en paralelo
- **4 tracks simultáneos**: Development, Sales, Marketing, Legal
- **24/7 execution**: Equipo rotativo (US + LatAm timezone coverage)

---

## TRACK 1: DESARROLLO (Desarrolladores: 2 Senior + 1 Mid)

### Semana 1 (Nov 1-7): Foundation Setup

#### Día 1-2: Certificate Authority (CA) Infrastructure

- [ ] Setup Root CA propia con `rustls` + `openssl`
- [ ] Implementar X.509 certificate generation en `rust-sidecar-core`
- [ ] Offline HSM simulation (air-gapped Root CA)
- [ ] Certificate revocation list (CRL) endpoint
- **Deliverable**: CA operativa, capaz de emitir 100 certs/segundo

#### Día 3-4: Post-Quantum PKI Integration

- [ ] Integrar Post-Quantum Lattice en certificate signing
- [ ] Implementar `Dilithium` signature scheme (NIST PQ standard)
- [ ] Quantum-resistant key generation (Kyber KEM)
- [ ] Benchmark: <100ms para firmar certificado PQ
- **Deliverable**: Post-Quantum certificates funcionales

#### Día 5-7: ByeBut Chain L1 Integration

- [ ] Certificate metadata on-chain (hash verification)
- [ ] Smart contract para certificate verification
- [ ] NFT minting para transferable certificates
- [ ] Transaction fee collection ($0.01/verification)
- **Deliverable**: On-chain verification live

### Semana 2 (Nov 8-14): Device Identity MVP

#### Día 8-10: Device Certificate Generation

- [ ] Hardware fingerprinting (CPU ID, MAC, TPM)
- [ ] X.509 certificate per device
- [ ] Integration con `devices_unified` (Supabase)
- [ ] Auto-renewal automation (90-day cycles)
- **Deliverable**: 10 dispositivos certificados en dev

#### Día 11-12: Device Agent Integration

- [ ] Device-agent actualizado para solicitar certificado
- [ ] Auto-enrollment workflow (zero-touch)
- [ ] Certificate push from backend to device
- [ ] Verification flow (device proves identity)
- **Deliverable**: Device-agent certificado y verificado

#### Día 13-14: Monitoring & Dashboard

- [ ] Certificate status dashboard (Next.js)
- [ ] Expiration alerts (30 days, 7 days, 1 day)
- [ ] Revocation UI (admin-only)
- [ ] Analytics: certs issued, revoked, expiring
- **Deliverable**: Dashboard live en `/dashboard/certificates`

### Semana 3 (Nov 15-21): Code Signing & TLS

#### Día 15-17: Code Signing Infrastructure

- [ ] Code signing service (Windows `.exe`, `.dll`)
- [ ] Timestamp service integration (DigiCert)
- [ ] PyInstaller integration (device-agent `.py` → `.exe`)
- [ ] Signature verification (runtime check)
- **Deliverable**: device-agent `.exe` firmado

#### Día 18-19: TLS/SSL Wildcard

- [ ] Let's Encrypt ACME integration
- [ ] Wildcard certificate para `*.byebut.io`
- [ ] Auto-renewal (Let's Encrypt certbot automation)
- [ ] HTTPS enforcement en todos los sidecars
- **Deliverable**: HTTPS en todos los puertos (3000, 3002, 8080-8087, 4040)

#### Día 20-21: mTLS Internal

- [ ] mTLS entre rust-sidecar-core ↔ Express
- [ ] mTLS entre rust-sidecar-core ↔ Next.js
- [ ] Certificate rotation automation (90-day cycles)
- [ ] Mutual authentication enforcement
- **Deliverable**: mTLS live en core mesh

### Semana 4 (Nov 22-30): API Authentication & Go-Live

#### Día 22-24: API Authentication (JWT/OAuth)

- [ ] JWT signing con RS256 (private key)
- [ ] OAuth 2.0 client certificates
- [ ] API key management portal
- [ ] Rate limiting per certificate tier
- **Deliverable**: API authentication live

#### Día 25-27: Document Signing

- [ ] Digital signature service (facturas $BYE)
- [ ] ESG compliance certificates
- [ ] Impact verification certificates
- [ ] NFT issuance per certificate
- **Deliverable**: Document signing functional

#### Día 28-30: Go-Live Preparation

- [ ] Load testing (10K concurrent certificate requests)
- [ ] Security audit (penetration test)
- [ ] Incident response plan (CA compromise scenario)
- [ ] Documentation (API docs, onboarding guide)
- **Deliverable**: **GO-LIVE READY - Diciembre 1, 2026**

---

## TRACK 2: SALES (Sales Team: 1 Enterprise Account Executive)

### Semana 1: Lead Generation

#### Día 1-3: Target List

- [ ] Identificar 100 enterprises target (fintech, government, healthcare)
- [ ] Research compliance needs (NIST PQ readiness, ESG requirements)
- [ ] Build CRM profiles (HubSpot/Salesforce)
- [ ] Prioritize top 20 (high-fit, high-willingness-to-pay)
- **Deliverable**: 100 qualified leads

#### Día 4-5: Outreach Sequence

- [ ] Cold email sequence (personalized, value-driven)
- [ ] LinkedIn outreach (connection + DM)
- [ ] Phone prospecting (top 20 accounts)
- [ ] Meeting booking goal: 10 discovery calls
- **Deliverable**: 10 discovery calls booked

#### Día 6-7: Discovery Calls

- [ ] Execute 10 discovery calls
- [ ] Qualify with BANT (Budget, Authority, Need, Timeline)
- [ ] Demo Post-Quantum PKI (POC environment)
- [ ] Proposal goal: 3 qualified opportunities
- **Deliverable**: 3 qualified opportunities

### Semana 2: Pipeline Building

#### Día 8-10: Proposal Generation

- [ ] Create 3 custom proposals (pricing: $10K-$50K/mes)
- [ ] Include ROI calculator (show 3-6 month payback)
- [ ] Highlight Post-Quantum differentiation
- [ ] ESG compliance add-on (20% premium)
- **Deliverable**: 3 proposals sent

#### Día 11-12: Follow-up & Negotiation

- [ ] Follow-up on proposals (3-5 touchpoints)
- [ ] Address objections (security, compliance, migration)
- [ ] Offer pilot program (30-day free trial)
- [ ] Negotiation goal: 2 pilot commitments
- **Deliverable**: 2 pilot commitments

#### Día 13-14: Pilot Setup

- [ ] Onboard 2 pilot enterprises
- [ ] Deploy Post-Quantum PKI pilot (sandbox)
- [ ] Training (3 sessions per enterprise)
- [ ] Success metrics defined (uptime, verification speed)
- **Deliverable**: 2 pilots live

### Semana 3: Closing

#### Día 15-17: Pilot Success Measurement

- [ ] Measure pilot KPIs (uptime, certificates issued, user satisfaction)
- [ ] Collect testimonials
- [ ] Identify expansion opportunities (additional certificates)
- [ ] Upsell ESG premium (20% premium)
- **Deliverable**: 2 successful pilots, 2 testimonials

#### Día 18-19: Contract Negotiation

- [ ] Draft contracts (legal review)
- [ ] SLA negotiation (99.9% uptime, <24h response)
- [ ] Pricing finalization ($10K-$50K/mes)
- [ ] Contract signing goal: 2 signed
- **Deliverable**: 2 signed contracts

#### Día 20-21: Enterprise Onboarding

- [ ] Full production deployment
- [ ] Migration from legacy PKI
- [ ] 24/7 support setup
- [ ] Quarterly business review (QBR) schedule
- **Deliverable**: 2 enterprises live (revenue: $20K-$100K/mes)

### Semana 4: Expansion

#### Día 22-24: Upsell & Cross-sell

- [ ] Offer Device Identity certificates (add-on)
- [ ] Offer Document Signing (facturas $BYE)
- [ ] Volume discounts (multi-year contracts)
- [ ] Expansion goal: 50% upsell rate
- **Deliverable**: 1 upsell (additional $5K/mes)

#### Día 25-27: Referral Program

- [ ] Launch referral program (10% commission)
- [ ] Ask 2 enterprises for referrals
- [ ] Qualify 5 referral leads
- [ ] Goal: 2 new opportunities
- **Deliverable**: 2 new opportunities

#### Día 28-30: Q1 Revenue Forecast

- [ ] Forecast Q1 2027 revenue (target: $500K)
- [ ] Pipeline analysis (conversion rates, deal velocity)
- [ ] Resource planning (hire additional sales)
- [ ] Q1 strategy refinement
- **Deliverable**: Q1 2027 revenue forecast ($500K)

---

## TRACK 3: MARKETING (Marketing: 1 Content + 1 Growth)

### Semana 1: Brand & Messaging

#### Día 1-2: Brand Positioning

- [ ] Define value proposition: "Post-Quantum Certificates on Blockchain"
- [ ] Create messaging framework (security, compliance, future-proof)
- [ ] Design logo/visual identity (Quantum-inspired)
- [ ] Brand guidelines document
- **Deliverable**: Brand identity finalized

#### Día 3-4: Website/Landing Page

- [ ] Landing page copy (hero, features, pricing, FAQ)
- [ ] Design (modern, tech-forward, trustworthy)
- [ ] Development (Next.js, responsive, SEO-optimized)
- [ ] Lead capture form (demo request)
- **Deliverable**: Landing page live

#### Día 5-7: Content Strategy

- [ ] Blog post calendar (2 posts/week)
- [ ] Whitepaper: "Post-Quantum Cryptography: Why Now?"
- [ ] Case study template (enterprise testimonials)
- [ ] Video script: "Why ByeBut Post-Quantum Certificates?"
- **Deliverable**: Content calendar finalized

### Semana 2: Launch Campaign

#### Día 8-10: Pre-Launch Hype

- [ ] Teaser campaign (social media countdown)
- [ ] Email newsletter (pre-launch exclusive access)
- [ ] PR outreach (tech press: TechCrunch, The Verge, Wired)
- [ ] Hacker News discussion (strategic)
- **Deliverable**: 5K email subscribers, 10K social impressions

#### Día 11-12: Launch Day (Nov 15)

- [ ] Website go-live
- [ ] Product Hunt launch (goal: #1 Product of the Day)
- [ ] Twitter Spaces launch event (live demo)
- [ ] Press release distribution
- **Deliverable**: Launch event executed

#### Día 13-14: Post-Launch Follow-up

- [ ] Thank you email (launch participants)
- [ ] Lead nurturing (drip campaign)
- [ ] Social media engagement (respond to comments)
- [ ] Analyze launch metrics (traffic, signups, demos)
- **Deliverable**: Launch analysis report

### Semana 3: Content Marketing

#### Día 15-17: SEO & Organic Growth

- [ ] Blog post 1: "What Are Post-Quantum Certificates?"
- [ ] Blog post 2: "ByeBut Chain L1: Certificate Verification on Blockchain"
- [ ] Keyword research (post-quantum, PKI, certificate authority)
- [ ] Backlink outreach (security blogs, tech publications)
- **Deliverable**: 2 blog posts published, 10 backlinks

#### Día 18-19: Social Media

- [ ] LinkedIn thought leadership (daily posts)
- [ ] Twitter thread (post-quantum education)
- [ ] YouTube video (demo of Post-Quantum PKI)
- [ ] Reddit AMA (r/cryptography, r/security)
- **Deliverable**: 10K social impressions

#### Día 20-21: Paid Acquisition

- [ ] Google Ads (keywords: "post-quantum PKI", "quantum-resistant certificates")
- [ ] LinkedIn Ads (target: CISO, CTO, enterprise security)
- [ ] Retargeting (website visitors)
- [ ] Goal: 100 demo requests
- **Deliverable**: 100 demo requests

### Semana 4: Community Building

#### Día 22-24: Developer Community

- [ ] GitHub repository (open-source certificate tools)
- [ ] Discord community (security developers)
- [ ] Documentation (API docs, tutorials)
- [ ] Hackathon announcement (Post-Quantum PKI theme)
- **Deliverable**: Community launched

#### Día 25-27: Events & Webinars

- [ ] Webinar: "Post-Quantum Cryptography for Enterprises"
- [ ] Conference CFP (RSA Conference, Black Hat)
- [ ] Partner webinars (with device manufacturers)
- [ ] Goal: 500 webinar registrants
- **Deliverable**: 1 webinar executed

#### Día 28-30: Growth Metrics

- [ ] Analyze growth metrics (traffic, signups, conversion)
- [ ] Optimize funnel (landing page, email sequences)
- [ ] A/B test pricing ($500 vs $1,000/mes)
- [ ] Q1 marketing plan refinement
- **Deliverable**: Growth analysis report

---

## TRACK 4: LEGAL & COMPLIANCE (Legal: 1 Counsel + 1 Paralegal)

### Semana 1: IP Protection

#### Día 1-2: Patent Filing

- [ ] Provisional patent: "Post-Quantum PKI on Blockchain"
- [ ] Claim differentiation (unique integration)
- [ ] Prior art search (ensure novelty)
- [ ] Patent attorney review
- **Deliverable**: Provisional patent filed

#### Día 3-4: Trademark

- [ ] Trademark registration: "ByeBut Post-Quantum Certificates"
- [ ] Logo trademark filing
- [ ] Domain protection (byebut-pq.com, byebut-certificates.com)
- [ ] Social media handles (Twitter, LinkedIn)
- **Deliverable**: Trademark filed

#### Día 5-7: Terms of Service

- [ ] ToS draft (certificate usage, liability, warranties)
- [ ] SLA definitions (uptime, response time)
- [ ] Data processing agreement (GDPR, CCPA)
- [ ] Legal review
- **Deliverable**: ToS finalized

### Semana 2: Compliance

#### Día 8-10: Security Compliance

- [ ] SOC 2 Type II preparation (controls documentation)
- [ ] ISO 27001 certification path
- [ ] NIST PQ compliance review
- [ ] Third-party audit (penetration test)
- **Deliverable**: Compliance roadmap defined

#### Día 11-12: Data Privacy

- [ ] GDPR impact assessment (certificate metadata)
- [ ] CCPA compliance (California residents)
- [ ] Data retention policy (certificate logs)
- [ ] Cookie policy (website)
- **Deliverable**: Privacy policy finalized

#### Día 13-14: International Compliance

- [ ] EU Digital Signature Act (eIDAS)
- [ ] US E-Sign Act compliance
- [ ] Asia-Pacific data sovereignty
- [ ] Cross-border data transfer mechanisms
- **Deliverable**: International compliance matrix

### Semana 3: Contracts

#### Día 15-17: Enterprise Contracts

- [ ] Master Services Agreement (MSA) template
- [ ] Data Processing Addendum (DPA)
- [ ] Order form (pricing, SLA, term)
- [ ] Service Level Agreement (SLA) (99.9% uptime)
- **Deliverable**: Contract templates finalized

#### Día 18-19: Partner Agreements

- [ ] Device manufacturer partnership agreement
- [ ] Revenue share model (CAC = $0 for partners)
- [ ] Certification authority partnership
- [ ] Reseller agreement
- **Deliverable**: Partner agreement templates

#### Día 20-21: Insurance

- [ ] Cyber liability insurance ($5M coverage)
- [ ] Professional liability insurance
- [ ] Errors & omissions insurance
- [ ] Insurance broker selection
- **Deliverable**: Insurance procured

### Semana 4: Go-Live Legal

#### Día 22-24: Final Review

- [ ] Legal review of all contracts
- [ ] Risk assessment (certificate compromise scenarios)
- [ ] Incident response plan (legal notification)
- [ ] Crisis communication plan
- **Deliverable**: Legal readiness confirmed

#### Día 25-27: Training

- [ ] Sales team legal training (contract negotiation)
- [ ] Engineering team legal training (data privacy)
- [ ] Support team legal training (incident response)
- [ ] Compliance documentation (internal)
- **Deliverable**: Team trained

#### Día 28-30: Go-Live Approval

- [ ] Legal sign-off for go-live
- [ ] Compliance audit (pre-launch)
- [ ] Risk mitigation plan approved
- [ ] **GO-LIVE APPROVED**
- **Deliverable**: **LEGAL GO-LIVE APPROVAL**

---

## RECURSOS REQUERIDOS

### Personal (4 semanas, Noviembre 2026)

| Rol                  | Cantidad | Costo    | Justificación                    |
| -------------------- | -------- | -------- | -------------------------------- |
| Senior Dev (Rust)    | 2        | $20K     | CA, Post-Quantum, L1 integration |
| Mid Dev (Full-stack) | 1        | $10K     | Dashboard, API endpoints         |
| Enterprise AE        | 1        | $15K     | Sales, pilot execution           |
| Content Marketer     | 1        | $8K      | Brand, content, launch           |
| Growth Marketer      | 1        | $8K      | Paid acquisition, SEO            |
| Legal Counsel        | 1        | $10K     | IP, compliance, contracts        |
| Paralegal            | 1        | $5K      | Documentation, filings           |
| **TOTAL**            | **8**    | **$76K** | **CAPEX adicional**              |

### Infraestructura

| Item                           | Costo    | Justificación                |
| ------------------------------ | -------- | ---------------------------- |
| HSM (Hardware Security Module) | $15K     | Root CA security (offline)   |
| Load balancer (HAProxy)        | $2K      | Certificate request scaling  |
| Monitoring (Datadog)           | $1K      | Certificate ops monitoring   |
| Backup (offsite)               | $1K      | CA backup, disaster recovery |
| **TOTAL**                      | **$19K** | **OPEX adicional**           |

### TOTAL INVESTMENT (Noviembre 2026)

- CAPEX adicional: $76K (personal)
- OPEX adicional: $19K (infraestructura)
- **TOTAL**: $95K
- **Expected Revenue**: $1.447M (Año 1)
- **ROI**: 1,423% (primer año)

---

## MÉTRICAS DE ÉXITO

### Diciembre 2026 (Go-Live)

| Métrica              | Target     | Actual |
| -------------------- | ---------- | ------ |
| Enterprises signed   | 2          | TBD    |
| Devices certified    | 100        | TBD    |
| Revenue/mes          | $20K-$100K | TBD    |
| Certificates issued  | 1,000      | TBD    |
| Landing page traffic | 50K        | TBD    |
| Demo requests        | 100        | TBD    |
| Blog posts published | 4          | TBD    |
| Patent filed         | 1          | TBD    |

### Q1 2027 (Traction)

| Métrica                   | Target | Actual |
| ------------------------- | ------ | ------ |
| Enterprises signed        | 10     | TBD    |
| Devices certified         | 1,000  | TBD    |
| Revenue/Q1                | $500K  | TBD    |
| Certificates issued       | 10,000 | TBD    |
| Marketing qualified leads | 500    | TBD    |
| Blog posts published      | 24     | TBD    |
| Social impressions        | 100K   | TBD    |

### Año 1 2027 (Scale)

| Métrica                   | Target  | Actual |
| ------------------------- | ------- | ------ |
| Enterprises signed        | 50      | TBD    |
| Devices certified         | 10,000  | TBD    |
| Revenue/Año 1             | $1.447M | TBD    |
| Certificates issued       | 100,000 | TBD    |
| Marketing qualified leads | 2,000   | TBD    |
| Blog posts published      | 100     | TBD    |
| Social impressions        | 1M      | TBD    |

---

## RISK MITIGATION

### Risk 1: Competencia entra en Post-Quantum

- **Probabilidad**: Media (60%)
- **Impacto**: Alto
- **Mitigación**:
  - Patent protection (first-mover advantage)
  - Fast execution (30 días go-live)
  - Brand positioning ("Post-Quantum Pioneer")
  - Customer lock-in (migration cost high)

### Risk 2: Adopción lenta de Device Identity

- **Probabilidad**: Media (50%)
- **Impacto**: Medio
- **Mitigación**:
  - Device-agent integration (zero friction)
  - Pilot program (prove value)
  - Enterprise partnerships (CAC = $0)
  - ESG premium (20% pricing uplift)

### Risk 3: Infraestructura CA compromise

- **Probabilidad**: Baja (10%)
- **Impacto**: Crítico
- **Mitigación**:
  - Offline HSM (air-gapped Root CA)
  - Certificate revocation list (CRL)
  - Incident response plan (tested quarterly)
  - Cyber liability insurance ($5M coverage)

### Risk 4: Cambios regulatorios

- **Probabilidad**: Baja (20%)
- **Impacto**: Alto
- **Mitigación**:
  - Compliance team (proactive monitoring)
  - ISO 27001 certification path
  - NIST PQ compliance review
  - Legal counsel (continuous review)

---

## GO-TO-MARKET STRATEGY

### Positioning Statement

"ByeBut Post-Quantum Certificates: The only quantum-resistant certificate infrastructure powered by blockchain and native token monetization. Future-proof your enterprise PKI today."

### Pricing Strategy

**Post-Quantum Certificates**:

- Starter: $500/mes (1-10 certificates)
- Business: $2,000/mes (11-100 certificates)
- Enterprise: $10,000/mes (unlimited + consulting)
- Government: Custom (on-prem, air-gapped)

**Device Identity**:

- Hobby: $1/device/año or $10BYE
- SMB: $3/device/año or $30BYE
- Enterprise: $5/device/año or $50BYE + SLA

**Volume Discounts**:

- 20% off para 1,000+ devices
- 30% off para multi-year contracts

### Sales Strategy

**Target Segments**:

1. **Fintech** (high security, compliance-driven)
2. **Government** (NIST PQ requirement)
3. **Healthcare** (HIPAA, data privacy)
4. **Enterprise** (ESG compliance, risk mitigation)

**Sales Motion**:

1. Cold outreach → Discovery call → Demo → Pilot → Contract
2. Partner channel (device manufacturers, CISO consultants)
3. Inbound (content marketing, SEO, paid acquisition)

### Marketing Strategy

**Channels**:

- Content marketing (blog, whitepaper, case studies)
- SEO (post-quantum, PKI, certificate authority)
- Paid acquisition (Google Ads, LinkedIn Ads)
- Social media (LinkedIn, Twitter, Reddit)
- Events (webinars, conferences, hackathons)

**Messaging**:

- "Post-Quantum Ready: Future-proof your PKI"
- "Blockchain Verification: Trust, Transparency, Transferability"
- "$BYE Native: Monetize certificates in token"
- "ESG Premium: 20% pricing uplift for compliance"

---

## CONCLUSIÓN

Este plan extraordinario ejecuta en **30 días** lo que tomaría **6 meses** secuencialmente. Con un investment de **$95K**, ByeBut puede generar **$1.447M** en el primer año (ROI 1,423%), alcanzando **$26.325M** en el año 3.

**Key Differentiators**:

1. Post-Quantum Lattice (ÚNICO en el mercado)
2. ByeBut Chain L1 (Blockchain nativa con Proof-of-Impact)
3. $BYE Token (Monetización nativa)
4. Rust Stack (Security-first, performance superior)

**Status**: READY FOR EXECUTION - November 1, 2026
