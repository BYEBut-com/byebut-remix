# Service Level Agreement (SLA) - ByeBut

**Version:** 1.0  
**Effective Date:** August 21, 2026  
**Provider:** ByeBut (Christian Andrés Pereira Burgos)  
**Jurisdiction:** Uruguay

---

## 1. Service Overview

ByeBut provides a parental control and digital wellbeing platform designed for families and educational institutions. This SLA defines the service levels, availability guarantees, and support commitments for authorized ByeBut customers.

### 1.1 Covered Services

- **Web Application:** Next.js landing page and dashboard (https://byebut.com)
- **Mobile Applications:** iOS and Android parental control apps
- **Backend Services:** API, authentication, real-time monitoring
- **Database Services:** PostgreSQL with Supabase
- **Infrastructure:** Vercel (frontend), Railway (backend), R2 (storage)
- **Device Agent:** Desktop monitoring software for Windows, macOS, Linux

---

## 2. Service Availability

### 2.1 Uptime Commitments

| Service Tier | Monthly Uptime | Annual Uptime | Downtime Allowance |
|-------------|----------------|---------------|-------------------|
| **Critical Services** (API, Auth, Database) | 99.9% | 99.9% | 43.2 min/month |
| **Web Application** (Landing, Dashboard) | 99.5% | 99.5% | 3.65 hours/month |
| **Mobile Applications** | 99.5% | 99.5% | 3.65 hours/month |
| **Device Agent Updates** | 99.0% | 99.0% | 7.3 hours/month |

### 2.2 Scheduled Maintenance

- **Notification:** 48 hours advance notice via email
- **Window:** Sunday 02:00 - 06:00 UTC (Saturday night Uruguay time)
- **Frequency:** Maximum 4 hours per month
- **Emergency Maintenance:** No advance notice required for critical security patches

### 2.3 Exclusions from SLA

The following are excluded from uptime calculations:
- Scheduled maintenance windows
- Force majeure events (natural disasters, war, government actions)
- Third-party service outages (Supabase, Vercel, Railway, payment processors)
- Customer network issues or device problems
- DDoS attacks exceeding 10 Gbps
- Beta features and pilot programs

---

## 3. Performance Metrics

### 3.1 Response Time Targets

| Operation | Target | Measurement |
|-----------|--------|-------------|
| **API Response Time** | < **200ms** (p95) | Backend API endpoints |
| **Page Load Time** | < **2s** (p95) | Landing page load |
| **Dashboard Load** | < **3s** (p95) | User dashboard initialization |
| **Real-time Updates** | < **500ms** | WebSocket latency |
| **Database Queries** | < **100ms** (p95) | PostgreSQL query execution |

### 3.2 Throughput Targets

- **API Requests:** 1,000+ requests/second sustained
- **Concurrent Users:** 10,000+ simultaneous active users
- **Device Agent Connections:** 50,000+ concurrent device connections

---

## 4. Support Levels

### 4.1 Support Tiers

| Tier | Response Time | Availability | Scope |
|------|---------------|--------------|-------|
| **Critical** | < **1 hour** | 24/7 | System outages, data loss, security incidents |
| **High** | < **4 hours** | 24/7 | Service degradation, authentication failures |
| **Medium** | < **24 hours** | Business hours | Feature bugs, UI issues, performance concerns |
| **Low** | < **48 hours** | Business hours | Documentation, general inquiries, feature requests |

### 4.2 Support Channels

- **Email:** support@byebut.com
- **Emergency:** emergency@byebut.com (Critical issues only)
- **Business Hours:** Monday-Friday 09:00-18:00 UTC-3 (Uruguay time)
- **Language:** Spanish and English

### 4.3 Government/Education Priority

Government and educational institution customers receive:
- **Critical Tier** support for all issues
- Dedicated account manager
- Priority incident response
- Custom onboarding and training

---

## 5. Incident Management

### 5.1 Incident Severity Levels

| Severity | Definition | Response Time | Resolution Target |
|----------|------------|---------------|-------------------|
| **P1 - Critical** | Complete service outage, data breach, safety risk | < **1 hour** | < **4 hours** |
| **P2 - High** | Significant service degradation, major feature failure | < **4 hours** | < **12 hours** |
| **P3 - Medium** | Partial service impact, minor feature failure | < **24 hours** | < **48 hours** |
| **P4 - Low** | Cosmetic issues, documentation errors | < **48 hours** | Next release |

### 5.2 Incident Communication

- **Initial Acknowledgment:** Within response time target
- **Status Updates:** Every 2 hours for P1/P2, every 12 hours for P3/P4
- **Resolution Notification:** Within 1 hour of fix deployment
- **Post-Incident Report:** Within 5 business days for P1/P2 incidents

---

## 6. Data Protection & Security

### 6.1 Security Commitments

- **Encryption:** AES-256 for data at rest, TLS 1.3 for data in transit
- **Compliance:** Uruguay LPDP Law 18.331, GDPR-ready, WCAG AA accessibility
- **Security Monitoring:** 24/7 intrusion detection, automated security scanning
- **Vulnerability Response:** Critical patches within 48 hours of discovery
- **Data Backup:** Daily automated backups with 30-day retention

### 6.2 Data Availability

- **Backup Frequency:** Daily automated backups
- **Retention Period:** 30 days (production), 90 days (archive)
- **Recovery Time Objective (RTO):** < **4 hours** for critical data
- **Recovery Point Objective (RPO):** < **1 hour** data loss maximum
- **Geographic Redundancy:** Multi-region backup storage

---

## 7. Service Credits

### 7.1 Credit Eligibility

Service credits are issued for SLA breaches caused by ByeBut infrastructure failures. Credits are calculated as a percentage of monthly service fees.

### 7.2 Credit Calculation

| Monthly Uptime | Service Credit |
|----------------|----------------|
| < 99.0% | 25% of monthly fee |
| 99.0% - 99.4% | 10% of monthly fee |
| 99.5% - 99.8% | 5% of monthly fee |
| ≥ 99.9% | No credit |

### 7.3 Credit Exclusions

No credits for:
- Scheduled maintenance
- Third-party outages
- Customer-caused issues
- Force majeure events
- Beta features

### 7.4 Credit Request Process

- Submit request within 30 days of incident
- Include incident ID and impact description
- Credits applied to next billing cycle
- Maximum credit: 100% of monthly fee

---

## 8. Service Modifications

### 8.1 Service Changes

ByeBut reserves the right to:
- Add new features and capabilities
- Deprecate features with 90-day notice
- Modify SLA terms with 30-day notice
- Adjust pricing with 60-day notice

### 8.2 Customer Responsibilities

Customers must:
- Maintain compatible devices and browsers
- Keep device agents updated
- Provide accurate contact information
- Report issues promptly
- Comply with acceptable use policy

---

## 9. Legal & Compliance

### 9.1 Governing Law

This SLA is governed by the laws of Uruguay. Any disputes will be resolved in Montevideo, Uruguay courts.

### 9.2 Data Protection

ByeBut complies with:
- Uruguay Law 18.331 (LPDP)
- GDPR (for EU data subjects)
- Children's Online Privacy Protection Act (COPPA) principles
- Uruguay accessibility regulations

### 9.3 Audit Rights

Government and enterprise customers may request:
- Annual security audit report
- Compliance certification documentation
- Data processing agreement (DPA)
- Subprocessor list

---

## 10. Contact Information

**General Support:** support@byebut.com  
**Emergency:** emergency@byebut.com  
**Sales & Licensing:** licensing@byebut.com  
**Security:** security@byebut.com  
**Legal:** legal@byebut.com  

**Address:**  
ByeBut  
Montevideo, Uruguay  
https://byebut.com

---

## 11. SLA Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | August 21, 2026 | Initial SLA for GovTech and enterprise customers |
