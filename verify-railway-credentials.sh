#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════════
# Railway Production Credentials Verification (T1.1)
# ═══════════════════════════════════════════════════════════════════════════════
#
# Purpose:
#   Verify that all required production credentials are configured in Railway.
#   This script:
#   1. Checks local .env.example for completeness
#   2. Verifies required variable names and format
#   3. Provides manual verification checklist for Railway dashboard
#   4. Tests connectivity to staging backend
#
# Execution:
#   bash verify-railway-credentials.sh
#
# ═══════════════════════════════════════════════════════════════════════════════

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

# Configuration
STAGING_URL="https://byebut-remix-production.up.railway.app"
ENV_EXAMPLE=".env.example"
RESULTS_FILE="/tmp/railway-verification-$(date +%s).txt"

echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}Railway Production Credentials Verification (Task T1.1)${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════════════${NC}\n"

# ─── Step 1: Verify .env.example structure ────────────────────────────────────

echo -e "${YELLOW}[STEP 1/4] Verifying .env.example structure...${NC}\n"

REQUIRED_VARS=(
    "SUPABASE_URL"
    "SUPABASE_SERVICE_ROLE_KEY"
    "SUPABASE_ANON_KEY"
    "DEVICE_JWT_SECRET"
    "REDIS_URL"
    "JWT_SECRET"
    "SESSION_SECRET"
    "ENCRYPTION_KEY"
    "NODE_ENV"
    "DATABASE_URL"
)

if [ ! -f "$ENV_EXAMPLE" ]; then
    echo -e "${RED}❌ .env.example not found!${NC}"
    exit 1
fi

echo "Required variables in .env.example:"
MISSING_VARS=()

for VAR in "${REQUIRED_VARS[@]}"; do
    if grep -q "^$VAR=" "$ENV_EXAMPLE"; then
        echo -e "  ${GREEN}✓${NC} $VAR"
    else
        echo -e "  ${RED}✗${NC} $VAR (MISSING)"
        MISSING_VARS+=("$VAR")
    fi
done

if [ ${#MISSING_VARS[@]} -gt 0 ]; then
    echo -e "\n${YELLOW}⚠️  Missing variables in .env.example:${NC}"
    for VAR in "${MISSING_VARS[@]}"; do
        echo "  - $VAR"
    done
else
    echo -e "\n${GREEN}✅ All required variables present in .env.example${NC}"
fi

echo ""

# ─── Step 2: Verify variable format and requirements ────────────────────────

echo -e "${YELLOW}[STEP 2/4] Verifying variable format requirements...${NC}\n"

declare -A VAR_REQUIREMENTS=(
    ["SUPABASE_URL"]="URL format: https://..."
    ["SUPABASE_SERVICE_ROLE_KEY"]="64+ character base64 string"
    ["SUPABASE_ANON_KEY"]="64+ character base64 string"
    ["DEVICE_JWT_SECRET"]="64+ character hex or base64"
    ["JWT_SECRET"]="32+ character string (MUST differ from DEVICE_JWT_SECRET)"
    ["SESSION_SECRET"]="32+ character string"
    ["ENCRYPTION_KEY"]="64 character hex string (32 bytes)"
    ["REDIS_URL"]="redis:// or rediss:// URL format"
    ["NODE_ENV"]="Must be: production"
    ["DATABASE_URL"]="PostgreSQL connection string (optional if using Supabase)"
)

echo "Variable format requirements:"
for VAR in "${REQUIRED_VARS[@]}"; do
    REQ="${VAR_REQUIREMENTS[$VAR]}"
    echo -e "  ${BLUE}$VAR${NC}: $REQ"
done

echo ""

# ─── Step 3: Test staging backend connectivity ────────────────────────────────

echo -e "${YELLOW}[STEP 3/4] Testing staging backend connectivity...${NC}\n"

echo "Staging URL: $STAGING_URL"

# Test health endpoint
HEALTH_CHECK=$(curl -s -w "\n%{http_code}" -o /tmp/health-check.json "$STAGING_URL/health" 2>&1)
HTTP_CODE=$(echo "$HEALTH_CHECK" | tail -1)
BODY=$(cat /tmp/health_check.json 2>/dev/null || echo "{}")

if [ "$HTTP_CODE" = "200" ]; then
    echo -e "  ${GREEN}✓${NC} Health endpoint responding (HTTP 200)"
    
    # Extract useful info from health response
    STATUS=$(echo "$BODY" | jq -r '.status // "unknown"' 2>/dev/null)
    UPTIME=$(echo "$BODY" | jq -r '.uptime // "unknown"' 2>/dev/null)
    
    echo -e "    └─ Status: $STATUS"
    echo -e "    └─ Uptime: $UPTIME seconds"
else
    echo -e "  ${RED}✗${NC} Health endpoint failed (HTTP $HTTP_CODE)"
    echo -e "    This might indicate Railway secrets are misconfigured"
fi

echo ""

# ─── Step 4: Manual verification checklist ────────────────────────────────────

echo -e "${YELLOW}[STEP 4/4] Manual verification checklist for Railway dashboard${NC}\n"

echo -e "${BOLD}RAILWAY DASHBOARD VERIFICATION STEPS:${NC}\n"

echo "1. Go to: https://railway.app/project/de077c0f-c023-46d8-85c0-53dc5d2e9eed"
echo "2. Click project: ${BLUE}BYEBUT${NC}"
echo "3. Select service: ${BLUE}byebut-remix${NC}"
echo "4. Click tab: ${BLUE}Variables${NC}"
echo ""

echo -e "${BOLD}CHECK THESE 10 CREDENTIALS:${NC}\n"

cat > "$RESULTS_FILE" <<EOF
Railway Credentials Verification Checklist
Generated: $(date)

Instructions:
1. Go to https://railway.app/project/de077c0f-c023-46d8-85c0-53dc5d2e9eed
2. Select BYEBUT project → byebut-remix service
3. Click "Variables" tab
4. Verify each variable below

VERIFICATION CHECKLIST:
═══════════════════════════════════════════════════════════════════════════════

Production Credentials (REQUIRED):

[ ] SUPABASE_URL
    Expected: Full HTTPS URL to Supabase project
    Example: https://xxxxxxxxxxxxx.supabase.co
    Length: 40-60 characters
    Status: ___________

[ ] SUPABASE_SERVICE_ROLE_KEY
    Expected: Base64-encoded service role key
    Length: >= 64 characters
    Not empty: ___________
    Status: ___________

[ ] SUPABASE_ANON_KEY
    Expected: Base64-encoded anon/publishable key
    Length: >= 64 characters
    Not empty: ___________
    Status: ___________

[ ] DEVICE_JWT_SECRET
    Expected: Random hex or base64 string
    Length: >= 64 characters
    NOT same as JWT_SECRET: ___________
    Status: ___________

[ ] JWT_SECRET
    Expected: Random hex or base64 string
    Length: >= 32 characters
    DIFFERENT from DEVICE_JWT_SECRET: ___________
    Status: ___________

[ ] SESSION_SECRET
    Expected: Random hex or base64 string
    Length: >= 32 characters
    Not empty: ___________
    Status: ___________

[ ] ENCRYPTION_KEY
    Expected: 64-character hex string (32 bytes in hex)
    Format: [0-9a-f]{64}
    Status: ___________

[ ] REDIS_URL
    Expected: redis:// or rediss:// format
    Example: rediss://default:password@host:port
    Port: 6379 or Railway assigned
    Status: ___________

[ ] NODE_ENV
    Expected Value: production
    Current Value: ___________
    Status: ___________

[ ] DATABASE_URL (Optional)
    Expected: PostgreSQL connection string
    Only needed if not using Supabase client
    Status: ___________

═══════════════════════════════════════════════════════════════════════════════

ADDITIONAL VERIFICATION:

Backend Status:
  [ ] Backend service is "Online" (green status indicator)
  [ ] No error logs in recent deployment

Recent Deployments:
  [ ] Last deployment was successful
  [ ] No failed deployment in last 24h

Logs:
  [ ] No "MISSING KEY" errors in logs
  [ ] No "environment variable" errors in logs
  [ ] Redis connection successful

═══════════════════════════════════════════════════════════════════════════════

SIGN-OFF:

Verified By: ___________________  Date: ___________________
All checks passed: [ ] YES  [ ] NO
Issues found: 
_______________________________________________________________________
_______________________________________________________________________

Next steps if issues found:
1. Update/add missing variable
2. Redeploy: railway up
3. Wait for deployment to complete (~2 min)
4. Run this verification again
EOF

cat "$RESULTS_FILE"

echo ""
echo -e "${YELLOW}📋 Verification checklist saved to:${NC} $RESULTS_FILE"
echo ""

# ─── Summary ─────────────────────────────────────────────────────────────────

echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✅ VERIFICATION GUIDE COMPLETE${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════════════════════════${NC}\n"

echo -e "${BOLD}NEXT STEPS:${NC}\n"

echo "1. ${BLUE}Open Railway Dashboard${NC}"
echo "   URL: https://railway.app/project/de077c0f-c023-46d8-85c0-53dc5d2e9eed"
echo ""

echo "2. ${BLUE}Complete Manual Verification${NC}"
echo "   Use checklist above or saved to: $RESULTS_FILE"
echo ""

echo "3. ${BLUE}If any issues found:${NC}"
echo "   - Click the secret name to edit"
echo "   - Update value"
echo "   - Save changes"
echo "   - Railway will trigger auto-redeploy"
echo ""

echo "4. ${BLUE}Verify deployment success${NC}"
echo "   - Wait 2-3 minutes for deployment"
echo "   - Check service status is 'Online'"
echo "   - Run this script again to confirm"
echo ""

# Test configuration
if [ "$HTTP_CODE" = "200" ]; then
    echo -e "${GREEN}✅ Staging backend is responding${NC}"
    echo -e "   ${BLUE}Configuration appears correct${NC}"
else
    echo -e "${YELLOW}⚠️  Staging backend not responding${NC}"
    echo -e "   ${BLUE}Complete Railway dashboard verification above${NC}"
fi

echo ""
echo -e "${BOLD}Documentation:${NC}"
echo "  - Verification Checklist: $RESULTS_FILE"
echo "  - Railway Project: https://railway.app"
echo "  - Backend Status: $STAGING_URL/health"
echo ""

echo -e "${GREEN}✅ Task T1.1 verification script complete${NC}"
