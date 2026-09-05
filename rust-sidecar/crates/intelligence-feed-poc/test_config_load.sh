#!/bin/bash
# Test script to verify configuration loading

# Set minimal required environment variables
export DATABASE_URL="postgresql://test:test@localhost:5432/test"
export SUPABASE_SERVICE_ROLE_KEY="test_key_123"

# Set some optional threshold values
export AUTO_EXEC_ROI_MINIMO=250.0
export AUTO_EXEC_ETICO_MIN=7.0

# Set FUENTES_POC as JSON array
export FUENTES_POC='[
  {
    "nombre": "Supabase Blog RSS",
    "url": "https://supabase.com/blog/rss.xml",
    "tipo_feed": "rss"
  },
  {
    "nombre": "NVD CVE API",
    "url": "https://services.nvd.nist.gov/rest/json/cves/2.0",
    "tipo_feed": "json_api"
  }
]'

echo "Environment variables set successfully"
echo "DATABASE_URL: $DATABASE_URL"
echo "FUENTES_POC configured with 2 sources"
echo ""
echo "Run: cargo run -- --help"
echo "To test configuration loading in the actual application"
