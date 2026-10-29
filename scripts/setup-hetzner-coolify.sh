# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash

# Hetzner + Coolify Setup Script for ByeBut
# This script automates the setup of Hetzner VPS + Coolify

set -e

echo "🚀 Hetzner + Coolify Setup for ByeBut"
echo "======================================"
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -ne 0 ]; then
    echo -e "${RED}Please run as root${NC}"
    exit 1
fi

# Step 1: Update system
echo -e "${YELLOW}[1/6] Updating system...${NC}"
apt update && apt upgrade -y

# Step 2: Install Docker
echo -e "${YELLOW}[2/6] Installing Docker...${NC}"
if ! command -v docker &> /dev/null; then
    curl -fsSL https://get.docker.com -o get-docker.sh
    sh get-docker.sh
    usermod -aG docker $USER
    echo -e "${GREEN}✓ Docker installed${NC}"
else
    echo -e "${GREEN}✓ Docker already installed${NC}"
fi

# Step 3: Install Docker Compose
echo -e "${YELLOW}[3/6] Installing Docker Compose...${NC}"
if ! command -v docker-compose &> /dev/null; then
    curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
    echo -e "${GREEN}✓ Docker Compose installed${NC}"
else
    echo -e "${GREEN}✓ Docker Compose already installed${NC}"
fi

# Step 4: Configure firewall
echo -e "${YELLOW}[4/6] Configuring firewall...${NC}"
if command -v ufw &> /dev/null; then
    ufw allow 22/tcp
    ufw allow 80/tcp
    ufw allow 443/tcp
    ufw allow 8000/tcp
    ufw --force enable
    echo -e "${GREEN}✓ Firewall configured${NC}"
else
    echo -e "${YELLOW}⚠ UFW not found, skipping firewall config${NC}"
fi

# Step 5: Install Coolify
echo -e "${YELLOW}[5/6] Installing Coolify...${NC}"
if [ ! -d "/data/coolify" ]; then
    curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash
    echo -e "${GREEN}✓ Coolify installed${NC}"
else
    echo -e "${GREEN}✓ Coolify already installed${NC}"
fi

# Step 6: Display access information
echo -e "${YELLOW}[6/6] Setup complete!${NC}"
echo ""
echo -e "${GREEN}======================================${NC}"
echo -e "${GREEN}Coolify Dashboard${NC}"
echo -e "${GREEN}======================================${NC}"
echo ""
echo "Access Coolify at: http://$(curl -s ifconfig.me):8000"
echo ""
echo "Next steps:"
echo "1. Open the URL above in your browser"
echo "2. Create an admin account"
echo "3. Connect your GitHub repository"
echo "4. Follow the guide at: docs/HETZNER_COOLIFY_MIGRATION.md"
echo ""
echo -e "${GREEN}======================================${NC}"
