# 🚀 Security & Compliance Module - Quick Start

## 30-Minute Setup

### 1. Database Setup (5 min)

```bash
# Connect to PostgreSQL
psql -U postgres -h localhost

# Create tables
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    user_id TEXT,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    timestamp TIMESTAMP DEFAULT NOW(),
    status TEXT,
    encrypted_content TEXT,
    encryption_iv TEXT,
    content_hash TEXT,
    metadata JSONB
);

CREATE TABLE IF NOT EXISTS encryption_keys (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    key_material TEXT NOT NULL,
    algorithm TEXT DEFAULT 'AES-256-GCM',
    created_at TIMESTAMP DEFAULT NOW(),
    is_active BOOLEAN DEFAULT true,
    key_version INTEGER
);

CREATE TABLE IF NOT EXISTS compliance_levels (
    id TEXT PRIMARY KEY,
    level TEXT UNIQUE,
    description TEXT,
    config JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### 2. Backend Setup (5 min)

```bash
cd go-backend

# Create .env
cat > .env << EOF
PORT=8081
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=byebut
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/byebut
EOF

# Start server
go run main.go

# Should see: "Server running on :8081"
```

### 3. Frontend Setup (5 min)

```bash
cd landing-next

# Create .env.local
echo "NEXT_PUBLIC_API_URL=http://localhost:8081" > .env.local

# Install & run
npm install
npm run dev

# Navigate to: http://localhost:3000
```

### 4. Initialize Compliance (5 min)

```bash
# Option A: Via UI
1. Open http://localhost:3000/security/setup
2. Complete 4-step wizard
3. Select GDPR (for testing)
4. Submit

# Option B: Via API
curl -X POST http://localhost:8081/api/v1/compliance/wizard/submit \
  -H "Content-Type: application/json" \
  -d '{
    "organization_id": "test-org",
    "compliance_level": "gdpr",
    "collect_ip_address": true,
    "data_retention_days": 90,
    "audit_log_retention": "1_year",
    "compliance_checkbox": true,
    "accept_dpa": true
  }'
```

### 5. Test It Out (10 min)

```bash
# 1. Navigate to Security Dashboard
http://localhost:3000/dashboard/security

# 2. Check Overview tab
- See compliance %, audit logs, risk score

# 3. Run Heatmap Analysis
- Go to Heatmap tab
- Click "Run Analysis"
- See results in 100ms

# 4. Download Report
- Go to Reports tab
- Select date range
- Click "Download Report"

# 5. View Audit Logs
- Go to Audit Logs tab
- See encrypted entries
```

---

## Component Usage

### Use SecurityDashboard

```tsx
import { SecurityDashboard } from '@/components/security';

export default function SecurityPage() {
  return (
    <SecurityDashboard organizationId="your-org-id" />
  );
}
```

### Use Heatmap Analysis

```tsx
import { analyzeUsageEvents } from '@/lib/heatmap-wasm';

const events = [
  {
    app_name: 'Instagram',
    duration_ms: 600000,
    timestamp: Math.floor(Date.now() / 1000),
    hour: 14,
    day_of_week: 2,
  },
];

const result = await analyzeUsageEvents(events);
console.log(result.riskScore); // 0-1
console.log(result.patterns);  // Array
```

### Use Compliance Config Wizard

```tsx
import { ComplianceConfigWizard } from '@/components/security';

export default function SetupPage() {
  return (
    <ComplianceConfigWizard organizationId="your-org-id" />
  );
}
```

---

## API Quick Reference

### Create Audit Entry

```bash
curl -X POST http://localhost:8081/api/v1/audit/entry \
  -H "Content-Type: application/json" \
  -d '{
    "organization_id": "test-org",
    "action": "view_report",
    "resource_type": "report",
    "resource_id": "report_001",
    "status": "success"
  }'
```

### Get Audit Logs

```bash
curl http://localhost:8081/api/v1/audit/logs/test-org?limit=10
```

### Get Compliance Levels

```bash
curl http://localhost:8081/api/v1/compliance/levels
```

### Download Report

```bash
curl "http://localhost:8081/api/v1/compliance/download-report?organization_id=test-org&compliance_level=gdpr" \
  > security-report.json
```

---

## File Structure

```
ByeBut Remix/
├── go-backend/
│   ├── audit.go                 # Encryption & storage
│   ├── compliance.go            # Wizard & configuration
│   ├── audit_test.go           # Encryption tests
│   └── routes_compliance.go    # API endpoints
├── rust-sidecar/
│   └── src/
│       └── heatmap.rs          # Wasm module
├── landing-next/
│   ├── src/
│   │   ├── components/security/
│   │   │   ├── SecurityDashboard.tsx
│   │   │   ├── ComplianceConfigWizard.tsx
│   │   │   ├── DownloadSecurityReport.tsx
│   │   │   ├── HeatmapVisualizer.tsx
│   │   │   ├── SecurityCompliancePanel.tsx
│   │   │   └── index.ts
│   │   └── lib/
│   │       ├── heatmap-wasm.ts
│   │       └── heatmap-wasm.test.ts
│   └── .env.local
└── SECURITY_COMPLIANCE_GUIDE.md    # Full documentation
```

---

## Common Workflows

### Workflow 1: Setup Enterprise Compliance

```
1. Admin navigates to /security/setup
2. Completes 4-step wizard
3. Selects GDPR compliance
4. Enters API credentials (optional)
5. Accepts DPA
6. System generates encryption keys
7. ✅ Ready for audit logging
```

### Workflow 2: Run Addiction Detection

```
1. User goes to /dashboard/security
2. Switches to "Heatmap" tab
3. Clicks "Run Analysis"
4. System processes 1000s of events (< 100ms)
5. Displays risk score & patterns
6. Shows high-risk apps
7. Provides recommendations
```

### Workflow 3: Generate Compliance Report

```
1. Admin goes to /dashboard/security
2. Switches to "Reports" tab
3. Selects date range
4. Chooses PDF format
5. Clicks "Download Report"
6. Gets encrypted report with:
   - Compliance status
   - Audit summary
   - Digital signature
   - Checklist
```

---

## Troubleshooting Quick Fixes

| Issue | Fix |
|-------|-----|
| Port 8081 already in use | Change PORT in .env or kill process |
| DB connection failed | Check PostgreSQL running: `psql -U postgres` |
| Wasm not loading | Clear cache, rebuild: `npm run build` |
| API 404 errors | Verify backend running on port 8081 |
| Encryption errors | Run migrations, check DB tables exist |

---

## Performance Benchmarks

| Operation | Time | Notes |
|-----------|------|-------|
| Heatmap Analysis (1000 events) | < 100ms | Client-side Wasm |
| Audit Log Encryption | 5ms | Per entry |
| Audit Log Decryption | 5ms | Per entry, incl. verification |
| Compliance Setup | < 1s | API call |
| Report Generation | 2-5s | Database query + formatting |

---

## Next Steps

1. ✅ Complete 30-minute setup above
2. 📖 Read `SECURITY_COMPLIANCE_GUIDE.md` for details
3. 🧪 Run tests: `npm test:wasm` and `go test ./...`
4. 🔗 Integrate with your app
5. 🚀 Deploy to production

---

## Support

- 📚 Full Guide: `SECURITY_COMPLIANCE_GUIDE.md`
- 🐛 Report Issues: GitHub Issues
- 💬 Ask Questions: Discussions

**Happy securing! 🔐**
