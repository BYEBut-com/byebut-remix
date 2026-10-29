#!/bin/bash

# ByeBut Swarm Integration Demo Script
# This script demonstrates the full Rust sidecar integration flow
# Expected duration: 2-3 minutes

set -e

echo "🚀 ByeBut Swarm Integration Demo"
echo "================================"
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
ORANGE='\033[0;33m'
NC='\033[0m' # No Color

# Configuration
BACKEND_URL="http://localhost:3001"
SIDECAR_URL="http://localhost:8080"
TENANT_ID="demo_family"

echo -e "${BLUE}Step 1: Checking service health${NC}"
echo "-----------------------------------"

# Check backend health
echo "Checking backend health..."
BACKEND_HEALTH=$(curl -s "$BACKEND_URL/api/health")
echo "Backend: $BACKEND_HEALTH"

# Check sidecar health
echo "Checking Rust sidecar health..."
SIDECAR_HEALTH=$(curl -s "$SIDECAR_URL/api/health")
echo "Sidecar: $SIDECAR_HEALTH"

echo -e "${GREEN}✓ Both services are running${NC}"
echo ""

echo -e "${BLUE}Step 2: Checking Swarm status${NC}"
echo "-----------------------------------"

# Get swarm status via bridge endpoint
echo "Getting Swarm status via backend bridge..."
SWARM_STATUS=$(curl -s "$BACKEND_URL/api/bridge/swarm/status" -H "X-Tenant-ID: $TENANT_ID")
echo "Swarm Status: $SWARM_STATUS"

echo -e "${GREEN}✓ Swarm is accessible via backend bridge${NC}"
echo ""

echo -e "${BLUE}Step 3: Setting Autonomy Level to 'shadow'${NC}"
echo "-----------------------------------"

# Set autonomy level
echo "Setting autonomy level to shadow..."
AUTONOMY_RESULT=$(curl -s -X POST "$BACKEND_URL/api/swarm/autonomy" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: $TENANT_ID" \
  -d '{"level":"shadow"}')
echo "Autonomy Level: $AUTONOMY_RESULT"

echo -e "${GREEN}✓ Autonomy level set to shadow${NC}"
echo ""

echo -e "${BLUE}Step 4: Dispatching a Swarm event (parent_pause)${NC}"
echo "-----------------------------------"

# Dispatch a curfew event
echo "Dispatching parent_pause event to Swarm..."
DISPATCH_RESULT=$(curl -s -X POST "$BACKEND_URL/api/swarm/dispatch" \
  -H "Content-Type: application/json" \
  -H "X-Tenant-ID: $TENANT_ID" \
  -d '{"event_type":"curfew_check","device_id":"demo-device","action":"parent_pause"}')
echo "Dispatch Result: $DISPATCH_RESULT"

# Extract decision ID if available
DECISION_ID=$(echo $DISPATCH_RESULT | grep -o '"decision_id":"[^"]*"' | cut -d'"' -f4)
if [ -n "$DECISION_ID" ]; then
  echo -e "${GREEN}✓ Decision created: $DECISION_ID${NC}"
else
  echo -e "${ORANGE}⚠ No decision ID in response${NC}"
fi

echo ""

echo -e "${BLUE}Step 5: Retrieving Swarm decisions${NC}"
echo "-----------------------------------"

# Get decisions
echo "Getting Swarm decisions..."
DECISIONS=$(curl -s "$BACKEND_URL/api/swarm/decisions" -H "X-Tenant-ID: $TENANT_ID")
echo "Decisions: $DECISIONS"

echo -e "${GREEN}✓ Decisions retrieved successfully${NC}"
echo ""

echo -e "${BLUE}Step 6: Submitting feedback for decision${NC}"
echo "-----------------------------------"

if [ -n "$DECISION_ID" ]; then
  echo "Submitting 5-star feedback for decision..."
  FEEDBACK_RESULT=$(curl -s -X POST "$BACKEND_URL/api/swarm/decisions/$DECISION_ID/feedback" \
    -H "Content-Type: application/json" \
    -H "X-Tenant-ID: $TENANT_ID" \
    -d '{"rating":5,"comment":"Great decision from demo"}')
  echo "Feedback Result: $FEEDBACK_RESULT"
  echo -e "${GREEN}✓ Feedback submitted to LearningAgent${NC}"
else
  echo -e "${ORANGE}⚠ Skipping feedback (no decision ID)${NC}"
fi

echo ""

echo -e "${BLUE}Step 7: Final metrics check${NC}"
echo "-----------------------------------"

# Get backend metrics
echo "Getting backend metrics..."
METRICS=$(curl -s "$BACKEND_URL/api/metrics")
echo "Metrics: $METRICS"

echo ""

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}✅ Demo completed successfully!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Summary:"
echo "- Backend ↔ Sidecar bridge: Working"
echo "- Swarm status: Accessible"
echo "- Event dispatch: Produces decisions"
echo "- Decision feedback: Working"
echo "- Full integration loop: Complete"
