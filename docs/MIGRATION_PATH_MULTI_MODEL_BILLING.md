# Migration Path: Legacy Pricing → Multi-Model Billing

**Fecha:** 2026-10-10
**Objetivo:** Definir la estrategia de migración del pricing actual (legacy) al nuevo sistema multi-model sin interrumpir operaciones existentes

---

## Executive Summary

La migración se realizará en **4 fases** over 10 semanas, con enfoque en:

1. **Zero downtime** para clientes existentes
2. **Backward compatibility** con contratos legacy
3. **Gradual rollout** por segmento y modelo
4. **Data-driven optimization** basado en métricas reales

**Riesgo crítico:** No romper billing existente. Los clientes en pricing legacy deben continuar funcionando sin cambios hasta que decidan migrar voluntariamente.

---

## Current State (Legacy Pricing)

### Pricing Legacy Actual

| Segment    | Current Pricing                                                          | Billing Model         | Customers | Status |
| ---------- | ------------------------------------------------------------------------ | --------------------- | --------- | ------ |
| Families   | Free ($0), Basic ($6.99/mes), Premium ($9.99/mes), Lifetime ($149.99)    | Flat subscription     | ~TBD      | Active |
| Enterprise | Starter ($10/seat/mes), Growth ($8/seat/mes), Scale ($6/seat/mes)        | Per-seat subscription | ~TBD      | Active |
| Schools    | Pilot ($1,000), Basic ($25/student/año), Institutional ($35/student/año) | Per-student/year      | ~TBD      | Active |

### Limitaciones del Modelo Actual

1. **No performance-based pricing:** Casino/Gov/Retail no pueden ser cobrados por resultados
2. **No revenue share:** ESG certifications no generan recurring revenue
3. **No data monetization:** Landing Intelligence data no tiene valor comercial
4. **No consulting billing:** Professional services tracked manualmente
5. **Single invoice per customer:** No soporta múltiples streams de revenue

---

## Target State (Multi-Model Pricing)

### Nuevos Modelos Disponibles

| Stream         | Model                            | Pricing Range                  | Target Segment                  |
| -------------- | -------------------------------- | ------------------------------ | ------------------------------- |
| Families       | Freemium + Tiered Subscription   | $0-75/mes                      | B2C families                    |
| Performance    | Pay-per-Savings                  | $0.015-0.03/kWh or $50/ton CO2 | Casino, Gov, Retail             |
| Hybrid         | Subscription + Performance Share | Base + % of savings            | Enterprise, Schools, Healthcare |
| ESG            | Revenue Share                    | $1,000 fee + 25% of savings    | ESG certifications              |
| Data Analytics | Subscription                     | $50-500/mes                    | DaaS customers                  |
| Consulting     | Project-based                    | $2,000-10,000/project          | Professional services           |

---

## Migration Strategy

### Principle: **Opt-in Migration**

Clientes legacy NO serán migrados automáticamente. Mantendrán su pricing actual hasta que:

1. Contract renewal date
2. Voluntary opt-in
3. Business requirement (e.g., new features only available in new model)

### Migration Triggers

| Trigger           | Applicability       | Process                                |
| ----------------- | ------------------- | -------------------------------------- |
| Contract renewal  | Enterprise, Schools | Offer new pricing options at renewal   |
| Feature request   | All segments        | New features require new pricing model |
| Voluntary upgrade | All segments        | Self-service upgrade in dashboard      |
| Sunset date       | Legacy features     | 12-month notice before sunsetting      |

---

## Phase 1: Foundation (Week 5)

### Objective

Deploy nueva infraestructura sin impactar operaciones existentes

### Tasks

#### 1.1 Database Migrations

**Migrations to apply:**

````sql
-- Order matters - apply in sequence

1. 20261009_performance_based_contracts.sql
2. 20261009_performance_measurements.sql
3. 20261009_esg_certifications.sql
4. 20261009_data_analytics_subscriptions.sql
5. 20261009_consulting_projects.sql
6. 20261009_invoices.sql

```text
**Validation:**

- [ ] Verify all tables created in Supabase
- [ ] Verify RLS policies correct
- [ ] Verify indexes created
- [ ] Run `supabase db diff` to confirm schema state

**Risk mitigation:**

- Migrations are **additive only** - no schema changes to existing tables
- Rollback script prepared (DROP TABLE for new tables if needed)

#### 1.2 Service Deployment

**Services to deploy:**

- `performanceBillingService.ts`
- `esgCertificationService.ts`
- `dataAnalyticsService.ts`
- `consultingService.ts`
- `multiModelRevenueService.ts`
- `invoiceGenerationService.ts`

**Validation:**

- [ ] TypeScript type-check passes
- [ ] Services import correctly in `server/index.ts`
- [ ] No conflicts with existing services

#### 1.3 Route Mounting

**Routes to mount:**

- `/api/v1/performance-billing`
- `/api/v1/esg-certifications`
- `/api/v1/data-analytics`
- `/api/v1/consulting`

**Validation:**

- [ ] Routes respond to `GET /health` (if implemented)
- [ ] Authentication middleware applied correctly
- [ ] Rate limiting configured
- [ ] Routes documented in API docs

#### 1.4 Revenue Service Compatibility

**Changes to `revenueService.ts`:**

- New revenue sources added (already done)
- Legacy revenue sources preserved
- MRR/ARR calculations remain backward compatible

**Validation:**

- [ ] Existing MRR calculations unchanged
- [ ] New revenue sources tracked separately
- [ ] No breaking changes to existing reports

### Success Criteria

- ✅ All migrations applied to Supabase
- ✅ All services deployed without errors
- ✅ All routes accessible and authenticated
- ✅ Legacy billing unaffected
- ✅ Type-check passes

### Timeline

- **Days 1-2:** Database migrations
- **Days 3-4:** Service deployment
- **Days 5-7:** Route mounting and validation

---

## Phase 2: Pilot (Week 6)


Test new pricing models with beta customers before broad rollout

### Pilot Selection Criteria

**Target beta customers:**

- 10 Families (various tiers)
- 2 Casino/Enterprise customers (performance model)
- 1 ESG customer (revenue share model)

**Selection criteria:**

- High engagement with existing features
- Open to new pricing models
- Technical sophistication (willing to provide feedback)
- Representative of target segment

### Pilot Onboarding Process

#### 2.1 Families Pilot

**Offer:**

- Upgrade from legacy pricing to new tiered pricing
- 30-day free trial of Premium tier
- Energy savings estimate demo
- Incentive: 20% discount for first 3 months

**Migration process:**

1. Email offer with ROI calculator
2. User opts in via dashboard
3. New subscription created (legacy kept active as backup)
4. 30-day trial period
5. Post-trial survey

**Success metrics:**

- Conversion rate to new pricing: ≥ 30%
- Churn during trial: < 5%
- Satisfaction score: ≥ 4/5

#### 2.2 Casino/Enterprise Pilot

**Offer:**

- Performance-based pricing trial
- 90-day measurement period
- No setup fee for pilot
- Guaranteed minimum savings or refund

**Migration process:**

1. Sales outreach with performance proposal
2. Baseline measurement setup (current energy consumption)
3. Contract signing (performance-based)
4. Installation of measurement sensors
5. 90-day measurement period
6. Performance bill calculation
7. Feedback session

**Success metrics:**

- Energy savings realized: ≥ 15%
- Customer ROI: ≥ 2x investment
- Customer satisfaction: ≥ 4/5
- Performance billing accuracy: ≥ 95%

#### 2.3 ESG Pilot

**Offer:**

- Revenue share model trial
- Certification fee waived for pilot
- 25% revenue share of verified savings
- Annual renewal after 12 months

**Migration process:**

1. Outreach to sustainability teams
2. Carbon baseline measurement
3. Certification issuance
4. Annual savings tracking
5. Revenue share calculation
6. Certification renewal

**Success metrics:**

- Certification issued successfully
- Carbon savings verified: ≥ 100 tons
- Revenue share calculated correctly
- Customer satisfaction: ≥ 4/5

### Pilot Monitoring

**Daily checks:**

- [ ] Billing calculations correct
- [ ] No errors in service logs
- [ ] API response times < 500ms
- [ ] Customer tickets addressed < 24h

**Weekly reviews:**

- [ ] Pilot customer feedback collected
- [ ] Performance metrics reviewed
- [ ] Pricing adjustments if needed
- [ ] Risk assessment updated


- ✅ 10/10 families pilot onboarded
- ✅ 2/2 casino/enterprise pilots onboarded
- ✅ 1/1 ESG pilot onboarded
- ✅ All performance bills calculated correctly
- ✅ Customer satisfaction ≥ 4/5 across all pilots
- ✅ No critical bugs or billing errors


- **Days 1-3:** Customer outreach and onboarding
- **Days 4-7:** Pilot execution and monitoring
- **Day 7:** Review and decision on rollout

---

## Phase 3: Rollout (Week 7-8)


Gradual rollout to broader customer base

### Rollout Strategy

#### 3.1 Families Rollout (Week 7)

**Target:** All existing family customers

**Approach:**

- Email campaign announcing new pricing
- Dashboard notification with upgrade offer
- Incentive: 15% discount for first 6 months if upgrade within 30 days
- Legacy pricing grandfathered for 12 months

**Communication message:**

```Subject: New features + energy savings - upgrade today and save 15%

Dear [Name],

We're excited to announce new features for ByeBut Families:

- ESG tracking and carbon footprint
- Energy savings estimation
- Advanced parental controls

Upgrade to our new tiered pricing within 30 days and get 15% off for 6 months.

Your current plan will remain unchanged if you choose not to upgrade.

[Button: View New Pricing]
[Button: Keep Current Plan]

```text
**Migration process:**

1. Email campaign (segmented by current tier)
2. Dashboard in-app upgrade flow
3. New subscription created on opt-in
4. Legacy subscription marked for cancellation (effective end of current billing cycle)
5. Confirmation email with new plan details

**Success metrics:**

- Email open rate: ≥ 40%
- Click-through rate: ≥ 10%
- Conversion rate: ≥ 20%
- Churn post-upgrade: < 5%

#### 3.2 Enterprise/Schools Rollout (Week 7-8)

**Target:** Existing enterprise and school customers at contract renewal

**Approach:**

- Proactive outreach 60 days before renewal
- Offer hybrid pricing (subscription + performance share)
- Incentive: 10% discount on base subscription for 12 months
- Performance share optional (customer can choose)

**Communication message:**

```Subject: Renewal offer: Enhanced features + energy savings share

Dear [Contact],

Your [Product Name] subscription is up for renewal on [Date].

We're introducing new options:

- Keep your current pricing (per-seat/per-student)
- Upgrade to hybrid pricing: base subscription + 1% energy savings share
- Get 10% discount on base subscription for 12 months if you upgrade

Let's schedule a call to discuss your options.

[Button: Schedule Call]

```text
**Migration process:**

1. Outreach 60 days before renewal
2. Discovery call to assess interest
3. Proposal with pricing options
4. Contract negotiation and signing
5. New subscription activated at renewal date
6. Legacy subscription cancelled

**Success metrics:**

- Response rate: ≥ 30%
- Meeting booking rate: ≥ 15%
- Conversion to hybrid pricing: ≥ 25%
- Renewal rate: ≥ 80%

#### 3.3 Casino/Government/Retail Rollout (Week 8)

**Target:** New customers in performance-based segments

**Approach:**

- Sales outreach with performance-based proposals
- ROI calculator demo
- Pilot-to-production conversion from Phase 2
- Case studies from pilot customers

**Migration process:**

1. Lead generation via outbound sales
2. Qualification based on energy spend
3. ROI calculator meeting
4. Performance contract proposal
5. Baseline measurement
6. Contract signing
7. Implementation and measurement

**Success metrics:**

- Lead-to-opportunity rate: ≥ 20%
- Opportunity-to-close rate: ≥ 25%
- Average deal size: ≥ $10,000 ARR
- Customer satisfaction: ≥ 4/5

#### 3.4 ESG Certification Rollout (Week 8)

**Target:** New ESG customers

**Approach:**

- Outreach to sustainability teams
- Partnership with ESG consultants
- Webinar on revenue share model
- Case studies from pilot

**Migration process:**

1. Lead generation via partnerships
2. Qualification based on carbon footprint
3. Consultation on certification process
4. Revenue share proposal
5. Contract signing
6. Certification issuance

**Success metrics:**

- Lead-to-opportunity rate: ≥ 15%
- Opportunity-to-close rate: ≥ 30%
- Average deal size: ≥ $5,000 ARR
- Certification accuracy: ≥ 95%

### Rollout Monitoring

**Daily checks:**

- [ ] Billing errors: 0
- [ ] API errors: < 0.1%
- [ ] Customer tickets: addressed < 24h
- [ ] Revenue tracking: accurate

**Weekly reviews:**

- [ ] Migration progress vs plan
- [ ] Customer feedback aggregated
- [ ] Pricing adjustments if needed
- [ ] Risk assessment updated


- ✅ 50% of family customers migrated to new pricing
- ✅ 30% of enterprise/school customers upgraded to hybrid
- ✅ 5 new casino/government customers onboarded
- ✅ 3 new ESG customers onboarded
- ✅ Billing accuracy: ≥ 99%
- ✅ Customer satisfaction: ≥ 4/5


- **Week 7:** Families + Enterprise/Schools rollout
- **Week 8:** Casino/Government + ESG rollout
- **End of Week 8:** Review and decision on optimization

---

## Phase 4: Optimization (Week 9-10)


Ajustar pricing y optimizar funnels basado en data real

### Data Analysis

#### 4.1 Pricing Analysis

**Metrics to analyze:**

- Conversion rate by pricing tier
- Churn rate by pricing tier
- ARPC (Average Revenue Per Customer) by segment
- LTV (Lifetime Value) by segment
- CAC (Customer Acquisition Cost) by segment

**Analysis questions:**

- Which pricing tiers have highest conversion?
- Which segments have highest churn?
- Is premium pricing justified by features?
- Are performance-based models profitable?

**Adjustment triggers:**

- If conversion < 15%: Reduce pricing or improve features
- If churn > 10%: Improve onboarding or reduce pricing
- If ARPC plateau: Introduce premium tier or upsell
- If CAC > LTV/3: Improve funnel efficiency

#### 4.2 Funnel Optimization

**Funnels to optimize:**

- Family: Free → Starter → Premium
- Enterprise: Demo → Trial → Paid
- Casino: Lead → ROI Calculator → Contract
- ESG: Lead → Consultation → Certification

**A/B tests to run:**

- Pricing page layout
- CTA button copy
- Trial length (7 vs 14 vs 30 days)
- Discount offers (10% vs 15% vs 20%)

**Success metrics:**

- Conversion rate improvement: ≥ 20%
- Trial-to-paid improvement: ≥ 15%
- Lead-to-close improvement: ≥ 10%

#### 4.3 Feature Prioritization

**Features to evaluate:**

- ESG dashboard popularity
- Energy savings calculator usage
- Benchmarking report engagement
- API adoption rate

**Prioritization framework:**

- High usage + high revenue: Invest more
- High usage + low revenue: Monetize
- Low usage + high revenue: Improve UX
- Low usage + low revenue: Deprecate

### Pricing Adjustments

#### 4.1 Families Pricing

**Current pricing:**

- Free: $0
- Starter: $19/mes
- Premium: $35/mes
- Enterprise Family: $75/mes

**Potential adjustments:**

- If Starter conversion < 10%: Reduce to $15/mes
- If Premium churn > 15%: Reduce to $29/mes
- If Enterprise demand > 20%: Add $50/mes tier

**Implementation:**

- Update `server/config/pricingMultiModel.ts`
- Deploy config change
- Email affected customers
- Grandfather existing customers (optional)

#### 4.2 Performance Pricing

**Current pricing:**

- Casino: $0.03/kWh saved
- Government: $50/ton CO2 avoided
- Retail: $0.015/kWh saved

**Potential adjustments:**

- If win rate < 20%: Reduce per-unit pricing
- If margins < 40%: Increase per-unit pricing
- If customers request: Add tiered pricing

**Implementation:**

- Update contract templates
- Update `PERFORMANCE_PRICING` config
- Communicate to sales team
- Apply to new contracts only

#### 4.3 ESG Revenue Share

**Current pricing:**

- Certification fee: $1,000
- Revenue share: 25%

**Potential adjustments:**

- If conversion < 15%: Reduce fee to $500
- If margins < 50%: Increase share to 30%
- If customers request: Add tiered share (20% for small, 30% for large)

**Implementation:**

- Update contract templates
- Update `ESG_PRICING` config
- Communicate to sales team
- Apply to new contracts only

### Automation

#### 4.1 Billing Automation

**Goals:**

- Automated invoice generation for all models
- Automated revenue share calculations
- Automated performance bill calculations
- Automated dunning for failed payments

**Implementation:**

- Cron jobs for:
  - Daily: Performance measurement aggregation
  - Weekly: Revenue share calculation
  - Monthly: Invoice generation
- Webhook handlers for:
  - Payment success/failure
  - Subscription changes
  - Contract renewals

#### 4.2 Reporting Automation

**Goals:**

- Daily revenue dashboard
- Weekly churn report
- Monthly ARPC report
- Quarterly LTV report

**Implementation:**

- Scheduled queries in Supabase
- Dashboard in internal admin panel
- Automated email reports to stakeholders


- ✅ Pricing adjustments based on data analysis
- ✅ Funnel optimization improves conversion by ≥ 20%
- ✅ Billing automation reduces manual work by ≥ 80%
- ✅ Reporting automation provides daily visibility
- ✅ Customer satisfaction ≥ 4.5/5


- **Week 9:** Data analysis and pricing adjustments
- **Week 10:** Funnel optimization and automation

---

## Rollback Plan

### Triggers for Rollback

**Critical issues requiring rollback:**

- Billing errors affecting > 5% of customers
- Data loss or corruption
- Security vulnerability
- Customer churn spike > 20%

### Rollback Procedures

#### 1. Database Rollback

**If migration causes issues:**

```sql
-- Rollback script (run in reverse order)
DROP TABLE IF EXISTS consulting_projects CASCADE;
DROP TABLE IF EXISTS data_analytics_subscriptions CASCADE;
DROP TABLE IF EXISTS esg_certifications CASCADE;
DROP TABLE IF EXISTS performance_measurements CASCADE;
DROP TABLE IF EXISTS performance_based_contracts CASCADE;
DROP TABLE IF EXISTS invoices CASCADE;

```text
**Procedure:**

1. Stop all writes to new tables
2. Run rollback script in Supabase
3. Verify legacy tables unaffected
4. Resume normal operations

#### 2. Service Rollback

**If services cause issues:**

1. Revert deployment to previous version
2. Remove new route mounts from `loader.ts`
3. Restart server
4. Verify legacy functionality

#### 3. Pricing Rollback

**If new pricing causes issues:**

1. Stop offering new pricing tiers
2. Revert customers to legacy pricing (if requested)
3. Honor existing contracts at new pricing
4. Communicate transparently with customers

### Communication Plan

**If rollback required:**

1. Identify affected customers
2. Send email notification within 24h
3. Explain issue transparently
4. Offer compensation (if applicable)
5. Provide timeline for resolution

---

## Success Metrics

### Technical Metrics

| Metric | Target | Measurement |
| -------- | -------- | ------------- |
| Migration success rate | ≥ 95% | % of customers migrated without errors |
| Billing accuracy | ≥ 99% | % of bills calculated correctly |
| API uptime | ≥ 99.9% | % of time API is available |
| Data accuracy | ≥ 95% | % of performance measurements verified |

### Business Metrics

| Metric | Target | Measurement |
| -------- | -------- | ------------- |
| Family migration rate | ≥ 50% | % of family customers on new pricing |
| Enterprise upgrade rate | ≥ 30% | % of enterprise customers on hybrid pricing |
| New customer acquisition | ≥ 10/mo | New customers per month |
| Churn rate | < 5% | % of customers churning post-migration |
| ARPC increase | ≥ 20% | Average revenue per customer increase |

### Customer Metrics

| Metric | Target | Measurement |
| -------- | -------- | ------------- |
| Customer satisfaction | ≥ 4.5/5 | NPS or survey score |
| Support ticket volume | < 5% of customers | % of customers submitting tickets |
| Time to resolution | < 24h | Average time to resolve issues |
| Feature adoption | ≥ 30% | % of customers using new features |

---

## Timeline Summary

| Phase | Duration | Key Deliverables |
| ------- | ---------- | ------------------ |
| Phase 1: Foundation | Week 5 | Migrations, services, routes deployed |
| Phase 2: Pilot | Week 6 | Beta customers onboarded, feedback collected |
| Phase 3: Rollout | Week 7-8 | Broad customer migration, new customer acquisition |
| Phase 4: Optimization | Week 9-10 | Pricing optimization, automation, reporting |

**Total duration:** 6 weeks
**Go-live date:** End of Week 8
**Full optimization:** End of Week 10

---

## Next Steps

1. **Immediate (Week 5):**
   - Apply database migrations to Supabase
   - Deploy new services
   - Mount new routes
   - Validate all endpoints

1. **Short-term (Week 6):**
   - Select pilot customers
   - Onboard pilot customers
   - Monitor pilot execution
   - Collect feedback

1. **Medium-term (Week 7-8):**
   - Begin family rollout
   - Begin enterprise/school rollout
   - Start sales outreach for new segments
   - Monitor metrics

1. **Long-term (Week 9-10):**
   - Analyze data
   - Adjust pricing
   - Optimize funnels
   - Automate billing and reporting

---

## Conclusion

La migración a multi-model billing es una oportunidad significativa para aumentar revenue y diversificar streams de monetización. Con un enfoque gradual, data-driven, y customer-centric, podemos minimizar riesgos y maximizar valor.

**Key success factors:**

- Maintain backward compatibility
- Validate with pilots before broad rollout
- Monitor metrics continuously
- Be willing to adjust pricing based on data
- Communicate transparently with customers

**Expected outcomes:**

- 20-30% revenue increase from existing customers
- New revenue streams from performance-based models
- Higher customer satisfaction from value-aligned pricing
- Stronger competitive position with multi-model flexibility
````
