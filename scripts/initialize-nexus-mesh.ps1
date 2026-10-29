# Initialize NEXUS Mesh with 8 Canonical Subagents
# PowerShell script to register all ByeBut subagents in the gateway

$ErrorActionPreference = "Continue"

# Colors
$Green = "`e[32m"
$Red = "`e[31m"
$Yellow = "`e[33m"
$Cyan = "`e[36m"
$Reset = "`e[0m"

function Write-ColorOutput {
    param([string]$Message, [string]$Color = $Reset)
    Write-Host "${Color}${Message}${Reset}"
}

function Write-Header {
    param([string]$Text)
    Write-ColorOutput "================================================" $Cyan
    Write-ColorOutput $Text $Cyan
    Write-ColorOutput "================================================" $Cyan
}

$GatewayUrl = "http://127.0.0.1:4040"

# Canonical ByeBut subagents
$Agents = @(
    @{
        agent_id = "co2agent"
        name = "CO2 tracking & Merkle verification"
        capabilities = @("co2_audit", "merkle_cert")
    },
    @{
        agent_id = "relayagent"
        name = "P2P relay & mesh bridging"
        capabilities = @("relay", "mesh_sync")
    },
    @{
        agent_id = "securityagent"
        name = "Zero-Knowledge killswitch sentry"
        capabilities = @("zk_proof", "security_sentry")
    },
    @{
        agent_id = "predictionagent"
        name = "Unified domain prediction engine"
        capabilities = @("prediction", "ml_tuning")
    },
    @{
        agent_id = "omnitestagent"
        name = "Intelligent test generation"
        capabilities = @("test_gen", "impact_testing")
    },
    @{
        agent_id = "dianaagent"
        name = "Debt intelligence & remediation"
        capabilities = @("debt_scan", "remediation")
    },
    @{
        agent_id = "sparkagent"
        name = "Performance & auto-recovery"
        capabilities = @("perf_profile", "oom_prevention")
    },
    @{
        agent_id = "curfewagent"
        name = "Digital curfew enforcement"
        capabilities = @("curfew", "screentime")
    }
)

Write-Header "Initializing NEXUS Mesh with 8 Canonical Subagents"

# Check if gateway is running
try {
    $health = Invoke-RestMethod -Uri "$GatewayUrl/health" -Method Get -TimeoutSec 2
    Write-ColorOutput "✓ Gateway is running" $Green
} catch {
    Write-ColorOutput "✗ Gateway is not running at $GatewayUrl" $Red
    Write-ColorOutput "Start it with: cd rust-dev-core-gateway; cargo run" $Yellow
    exit 1
}

$RegisteredCount = 0

# Register each agent
foreach ($agent in $Agents) {
    Write-ColorOutput "Registering $($agent.agent_id)..." $Blue
    Write-ColorOutput "  Name: $($agent.name)" $Blue
    Write-ColorOutput "  Capabilities: $($agent.capabilities -join ', ')" $Blue

    $body = @{
        agent_id = $agent.agent_id
        name = $agent.name
        capabilities = $agent.capabilities
    } | ConvertTo-Json -Depth 10

    try {
        $response = Invoke-RestMethod -Uri "$GatewayUrl/api/gateway/nexus/agents/register" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 5
        Write-ColorOutput "✓ Registered $($agent.agent_id)" $Green
        $RegisteredCount++
    } catch {
        Write-ColorOutput "✗ Failed to register $($agent.agent_id): $_" $Red
    }
}

Write-Host ""
Write-Header "Mesh Initialization Summary"

Write-ColorOutput "Total agents to register: $($Agents.Count)" $Cyan
Write-ColorOutput "Successfully registered: $RegisteredCount" $Green
Write-ColorOutput "Failed: $($Agents.Count - $RegisteredCount)" $Red

if ($RegisteredCount -eq $Agents.Count) {
    Write-Host ""
    Write-ColorOutput "✓ All 8 canonical subagents registered successfully!" $Green
    Write-ColorOutput "View mesh status: curl $GatewayUrl/api/gateway/nexus/status" $Cyan
    Write-ColorOutput "List all agents: curl $GatewayUrl/api/gateway/nexus/agents" $Cyan
} else {
    Write-Host ""
    Write-ColorOutput "⚠ Some agents failed to register" $Yellow
}

Write-Host ""
Write-ColorOutput "Next steps:" $Cyan
Write-ColorOutput "1. Start individual sidecars for each agent" $Yellow
Write-ColorOutput "2. Configure heartbeat updates from each sidecar" $Yellow
Write-ColorOutput "3. Trigger mesh audit to activate auto-healing" $Yellow
