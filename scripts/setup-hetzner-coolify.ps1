# Hetzner + Coolify Setup Script for ByeBut (Windows)
# This script is for local preparation - the actual setup runs on the Hetzner server

Write-Host "🚀 Hetzner + Coolify Setup for ByeBut" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# Colors
$GREEN = "Green"
$YELLOW = "Yellow"
$RED = "Red"

# This script is for documentation purposes
# The actual setup runs on the Hetzner server via SSH

Write-Host "This script is for documentation purposes." -ForegroundColor $YELLOW
Write-Host "To set up Hetzner + Coolify:" -ForegroundColor $YELLOW
Write-Host ""
Write-Host "1. SSH into your Hetzner server:" -ForegroundColor White
Write-Host "   ssh root@<SERVER_IP>" -ForegroundColor Gray
Write-Host ""
Write-Host "2. Run the Linux setup script:" -ForegroundColor White
Write-Host "   curl -fsSL https://raw.githubusercontent.com/your-repo/ByeBut-Remix/main/scripts/setup-hetzner-coolify.sh | bash" -ForegroundColor Gray
Write-Host ""
Write-Host "3. Or manually follow the guide:" -ForegroundColor White
Write-Host "   docs/HETZNER_COOLIFY_MIGRATION.md" -ForegroundColor Gray
Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
