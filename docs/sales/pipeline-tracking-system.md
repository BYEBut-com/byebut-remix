# Pipeline Tracking System for Tech Startups Sales

## Simple CRM implementation using existing Supabase infrastructure

---

## 📊 PIPELINE STAGES DEFINITION

### Stage 1: LEAD IDENTIFICATION

**Criteria:** Prospect identified via LinkedIn, research completed
**Data needed:**

- Company name, funding stage, employee count
- Contact name, role, LinkedIn profile
- Source (LinkedIn, referral, event)
- Initial qualification score (1-10)

**Target:** 100-200 qualified leads/month

---

### Stage 2: OUTREACH INITIATED

**Criteria:** Connection request sent or first email sent
**Data needed:**

- Outreach method (LinkedIn, email)
- Template used
- Date sent
- Follow-up schedule set

**Target:** 80% of Stage 1 leads

---

### Stage 3: ENGAGEMENT

**Criteria:** Prospect responded (accepted connection, replied to email)
**Data needed:**

- Response type (positive, neutral, objection)
- Response content summary
- Interest level (1-10)
- Next action determined

**Target:** 20-30% of Stage 2 leads

---

### Stage 4: DEMO BOOKED

**Criteria:** Demo call scheduled
**Data needed:**

- Demo date/time
- Attendees (roles)
- Demo type (technical, business, both)
- Preparation checklist completed

**Target:** 30-40% of Stage 3 leads

---

### Stage 5: DEMO COMPLETED

**Criteria:** Demo call conducted
**Data needed:**

- Demo outcome (positive, neutral, negative)
- Objections raised
- Interest level (1-10)
- Next step (pilot, more info, not interested)

**Target:** 90% of Stage 4 leads

---

### Stage 6: PIOT PROPOSED

**Criteria:** Pilot proposal sent
**Data needed:**

- Proposal date sent
- Pilot scope (team size, duration)
- Pricing proposed
- Decision timeline

**Target:** 70% of positive demos

---

### Stage 7: PIOT ACTIVE

**Criteria:** Pilot in progress
**Data needed:**

- Pilot start date
- Pilot end date
- Active users count
- Success metrics tracking
- Issues/feedback

**Target:** 50% of proposals

---

### Stage 8: PIOT COMPLETED

**Criteria:** Pilot finished, results reviewed
**Data needed:**

- Pilot results (productivity improvement, energy savings)
- User satisfaction score
- ROI achieved
- Decision outcome

**Target:** 90% of active pilots

---

### Stage 9: NEGOTIATION

**Criteria:** Enterprise deal discussion
**Data needed:**

- Deal size proposed
- Contract terms
- Legal review status
- Decision makers involved

**Target:** 70% of successful pilots

---

### Stage 10: CLOSED WON

**Criteria:** Contract signed, deal closed
**Data needed:**

- Contract value
- Contract length
- Implementation start date
- Account owner

**Target:** 80% of negotiations

---

## 🗄️ SUPABASE TABLE STRUCTURE

### Table: sales_leads

```sql
CREATE TABLE sales_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL,
  company_funding_stage TEXT, -- 'Series A', 'Series B', etc.
  company_employee_count INTEGER,
  contact_name TEXT NOT NULL,
  contact_role TEXT NOT NULL,
  contact_email TEXT,
  contact_linkedin TEXT,
  source TEXT NOT NULL, -- 'linkedin', 'referral', 'event', etc.
  current_stage TEXT NOT NULL, -- 'identification', 'outreach', etc.
  qualification_score INTEGER DEFAULT 5, -- 1-10
  interest_level INTEGER DEFAULT 5, -- 1-10
  estimated_deal_size DECIMAL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  notes TEXT
);
```

### Table: sales_activities

```sql
CREATE TABLE sales_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES sales_leads(id),
  activity_type TEXT NOT NULL, -- 'connection_request', 'email', 'call', 'demo', etc.
  activity_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  template_used TEXT,
  outcome TEXT, -- 'accepted', 'declined', 'no_response', etc.
  notes TEXT,
  next_action TEXT,
  next_action_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Table: sales_pipeline_metrics

```sql
CREATE TABLE sales_pipeline_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_date DATE NOT NULL,
  stage TEXT NOT NULL,
  leads_count INTEGER NOT NULL,
  conversion_rate DECIMAL,
  average_days_in_stage DECIMAL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## 📈 WEEKLY PIPELINE REVIEW TEMPLATE

### Review Questions:

1. **New Leads:** How many new leads added this week?
2. **Stage Movement:** Which leads moved stages? Why?
3. **Bottlenecks:** Where are leads getting stuck?
4. **Conversion Rates:** Are we hitting target rates?
5. **Outreach Effectiveness:** Which templates are performing best?
6. **Time Investment:** Are we spending time on right activities?

### Action Items:

- **Follow-ups needed:** Which leads need immediate follow-up?
- **Process improvements:** What needs to change in our process?
- **Template optimization:** Which templates need revision?
- **Target adjustment:** Do we need to adjust our ICP focus?

---

## 🎯 DAILY SALES ACTIVITY TRACKING

### Daily Checklist:

- [ ] **Lead Research:** 10-15 new prospects researched
- [ ] **Connection Requests:** 20-25 LinkedIn requests sent
- [ ] **Email Outreach:** 5-10 follow-up emails sent
- [ ] **DM Follow-ups:** 5-10 LinkedIn DMs sent
- [ ] **Demo Calls:** 1-3 demo calls conducted
- [ ] **Pipeline Updates:** All activities logged in system
- [ ] **Follow-up Scheduling:** Next actions scheduled

### Daily Metrics to Track:

- **New leads identified:** Count
- **Outreach initiated:** Count
- **Responses received:** Count
- **Demos booked:** Count
- **Demos conducted:** Count
- **Pilots started:** Count
- **Deals closed:** Count

---

## 📊 MONTHLY SALES REPORT TEMPLATE

### Executive Summary:

- **Total leads added:** [Number]
- **Total demos conducted:** [Number]
- **Total pilots started:** [Number]
- **Total deals closed:** [Number]
- **Total revenue:** [$ Amount]
- **Pipeline value:** [$ Amount]

### Conversion Funnel:

```
Stage 1 (Identification): [Number] leads → Stage 2: [X]% conversion
Stage 2 (Outreach): [Number] leads → Stage 3: [X]% conversion
Stage 3 (Engagement): [Number] leads → Stage 4: [X]% conversion
Stage 4 (Demo Booked): [Number] leads → Stage 5: [X]% conversion
Stage 5 (Demo Completed): [Number] leads → Stage 6: [X]% conversion
Stage 6 (Pilot Proposed): [Number] leads → Stage 7: [X]% conversion
Stage 7 (Pilot Active): [Number] leads → Stage 8: [X]% conversion
Stage 8 (Pilot Completed): [Number] leads → Stage 9: [X]% conversion
Stage 9 (Negotiation): [Number] leads → Stage 10: [X]% conversion
Stage 10 (Closed Won): [Number] deals
```

### Performance vs Targets:

- **Lead Generation:** [Actual] vs [Target] ([X]%)
- **Demo Booking Rate:** [Actual] vs [Target] ([X]%)
- **Pilot Conversion:** [Actual] vs [Target] ([X]%)
- **Deal Close Rate:** [Actual] vs [Target] ([X]%)
- **Average Deal Size:** [Actual] vs [Target] ([X]%)
- **Sales Cycle Length:** [Actual] vs [Target] ([X]%)

### Key Insights:

- **What's working:** [Successful strategies]
- **What's not working:** [Challenges encountered]
- **Recommendations:** [Action items for next month]

---

## 🔧 SIMPLE TRACKING SPREADSHEET (Fallback Option)

### If Supabase implementation takes time, use this structure:

**Sheet 1: Leads Pipeline**

| Company   | Contact    | Role   | Stage       | Interest (1-10) | Last Contact | Next Action          | Notes             |
| --------- | ---------- | ------ | ----------- | --------------- | ------------ | -------------------- | ----------------- |
| Company A | John Doe   | CTO    | Demo Booked | 8               | 2024-01-15   | Demo call 2024-01-20 | Interested in ESG |
| Company B | Jane Smith | VP Eng | Outreach    | 5               | 2024-01-14   | Email follow-up      | No response yet   |

**Sheet 2: Activities Log**

| Date       | Company   | Activity Type | Template | Outcome     | Notes                    |
| ---------- | --------- | ------------- | -------- | ----------- | ------------------------ |
| 2024-01-15 | Company A | LinkedIn DM   | DM #1    | Positive    | Agreed to demo           |
| 2024-01-14 | Company B | Email         | Email #1 | No response | Will follow up in 3 days |

**Sheet 3: Weekly Metrics**

| Week   | New Leads | Outreach Sent | Responses | Demos | Pilots | Deals |
| ------ | --------- | ------------- | --------- | ----- | ------ | ----- |
| Week 1 | 25        | 100           | 20        | 5     | 2      | 0     |
| Week 2 | 30        | 120           | 25        | 7     | 3      | 1     |

---

## 📱 DAILY ROUTINE WITH TRACKING

### Morning (9:00-11:00 AM):

1. **Review yesterday's activities** - Update pipeline
2. **Plan today's outreach** - Select targets
3. **Send LinkedIn requests** - Log each request
4. **Send follow-up emails** - Log each email
5. **Check for responses** - Update stages accordingly

### Midday (2:00-3:00 PM):

1. **Conduct demo calls** - Log outcomes
2. **Send post-demo follow-ups** - Schedule next actions
3. **Research new prospects** - Add to pipeline
4. **Review pipeline** - Identify stuck leads

### End of Day (5:00-5:30 PM):

1. **Update all activities** - Ensure data is current
2. **Plan tomorrow** - Schedule outreach
3. **Review metrics** - Compare to targets
4. **Identify improvements** - Note what worked/didn't

---

## 🎯 KEY PERFORMANCE INDICATORS (KPIs)

### Activity KPIs:

- **Daily connection requests:** 20-25
- **Daily emails sent:** 5-10
- **Daily DMs sent:** 5-10
- **Weekly demos conducted:** 5-8
- **Weekly pilots started:** 2-3

### Pipeline KPIs:

- **Lead → Demo conversion:** 5-8%
- **Demo → Pilot conversion:** 50-60%
- **Pilot → Deal conversion:** 70-80%
- **Average sales cycle:** 6-9 weeks
- **Average deal size:** $25K-50K annual

### Revenue KPIs:

- **Monthly recurring revenue (MRR):** Target $10K by month 3
- **Annual recurring revenue (ARR):** Target $120K by month 6
- **Pipeline value:** Target $500K by month 3
- **Customer acquisition cost (CAC):** Target <$2K

---

## 🚨 PIPELINE HEALTH ALERTS

### Red Flags (Immediate Action Required):

- **Stage 3 bottleneck:** <15% conversion from outreach to engagement
- **Demo no-show rate:** >30% of booked demos
- **Pilot cancellation rate:** >20% of active pilots
- **Deal stall rate:** >40% of deals stuck >2 weeks in negotiation

### Yellow Flags (Monitor Closely):

- **Lead quality decline:** Qualification score dropping
- **Response rate dropping:** Below 20% for outreach
- **Demo booking rate dropping:** Below 30% of engaged leads
- **Pilot success rate dropping:** Below 70% successful pilots

### Green Flags (Continue/Scale):

- **Conversion rates at or above target**
- **Deal size increasing**
- **Sales cycle shortening**
- **Customer referrals increasing

---

## 📊 AUTOMATED REPORTING (Future Enhancement)

### Once Supabase is set up, create these views:

```sql
-- Pipeline Funnel View
CREATE VIEW pipeline_funnel AS
SELECT
  current_stage,
  COUNT(*) as lead_count,
  AVG(qualification_score) as avg_qualification,
  AVG(interest_level) as avg_interest
FROM sales_leads
WHERE created_at >= NOW() - INTERVAL '30 days'
GROUP BY current_stage
ORDER BY
  CASE current_stage
    WHEN 'identification' THEN 1
    WHEN 'outreach' THEN 2
    WHEN 'engagement' THEN 3
    WHEN 'demo_booked' THEN 4
    WHEN 'demo_completed' THEN 5
    WHEN 'pilot_proposed' THEN 6
    WHEN 'pilot_active' THEN 7
    WHEN 'pilot_completed' THEN 8
    WHEN 'negotiation' THEN 9
    WHEN 'closed_won' THEN 10
  END;
```

```sql
-- Weekly Activity Summary
CREATE VIEW weekly_activity_summary AS
SELECT
  DATE_TRUNC('week', activity_date) as week,
  activity_type,
  COUNT(*) as activity_count,
  COUNT(CASE WHEN outcome = 'positive' THEN 1 END) as positive_outcomes
FROM sales_activities
WHERE activity_date >= NOW() - INTERVAL '90 days'
GROUP BY DATE_TRUNC('week', activity_date), activity_type
ORDER BY week DESC, activity_type;
```

---

## 🎯 NEXT STEPS FOR IMPLEMENTATION

### Week 1: Setup

- [ ] Create Supabase tables for sales tracking
- [ ] Set up simple spreadsheet as backup
- [ ] Define lead qualification criteria
- [ ] Create activity logging process

### Week 2: Training

- [ ] Train on daily tracking routine
- [ ] Set up weekly review process
- [ ] Create monthly report template
- [ ] Define KPI targets

### Week 3: Optimization

- [ ] Analyze first 2 weeks of data
- [ ] Identify bottlenecks in pipeline
- [ ] Optimize outreach templates
- [ ] Adjust targets based on reality

### Week 4: Scaling

- [ ] Automate repetitive tasks
- [ ] Implement advanced reporting
- [ ] Scale successful strategies
- [ ] Plan next month's targets

---

**Remember:** The best tracking system is the one you'll actually use consistently. Start simple, measure what matters, and iterate based on data.
