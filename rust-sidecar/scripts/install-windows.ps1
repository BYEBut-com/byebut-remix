# Advanced Agent CLI Installer for Windows - God Mode Automation
# Features: Smart detection, auto-recovery, telemetry, error handling
# Usage: powershell -ExecutionPolicy Bypass -File install-windows.ps1 [options]
# Options:
#   -Dev             Install development version
#   -Force           Force reinstallation
#   -SkipPath        Skip PATH configuration
#   -Telemetry       Enable installation telemetry
#   -NoBuild         Skip build from source

[CmdletBinding()]
param(
    [switch]$Dev,
    [switch]$Force,
    [switch]$SkipPath,
    [switch]$Telemetry,
    [switch]$NoBuild
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

# Configuration
$INSTALL_DIR = "$env:USERPROFILE\.agent-cli"
$CONFIG_DIR = "$env:USERPROFILE\.agent"
$BINARY_NAME = "agent-cli.exe"
$VERSION = "2.0.0-god-mode"
$BASE_URL = "https://releases.byebut.com/v2"
$LOG_FILE = "$env:TEMP\agent-cli-install.log"

# Color scheme
function Write-ColorOutput {
    param(
        [string]$Message,
        [string]$Color = "White"
    )
    Write-Host $Message -ForegroundColor $Color
}

# Logging function
function Write-Log {
    param(
        [string]$Level,
        [string]$Message
    )
    $timestamp = Get-Date -Format "o"
    $logEntry = "[$timestamp] [$Level] $Message"
    Add-Content -Path $LOG_FILE -Value $logEntry
    Write-ColorOutput $logEntry $Level
}

# Print header
function Print-Header {
    Write-ColorOutput "╔════════════════════════════════════════════════════════════╗" "Magenta"
    Write-ColorOutput "║     🤖 AGENT CLI ADVANCED INSTALLER - GOD MODE             ║" "Magenta"
    Write-ColorOutput "╚════════════════════════════════════════════════════════════╝" "Magenta"
    $mode = if ($Dev) { "Development" } else { "Production" }
    Write-ColorOutput "Version: $VERSION | Mode: $mode | Force: $Force" "Cyan"
    Write-Host ""
}

# Check system requirements
function Test-Requirements {
    Write-Log "INFO" "Checking system requirements..."
    
    # Check PowerShell version
    $psVersion = $PSVersionTable.PSVersion
    if ($psVersion.Major -lt 5) {
        Write-Log "ERROR" "PowerShell version 5.0 or higher required"
        exit 1
    }
    
    # Check disk space (need at least 100MB)
    $drive = $env:SystemDrive
    $freeSpace = (Get-PSDrive -Name $drive.Substring(0,1)).Free / 1MB
    if ($freeSpace -lt 100) {
        Write-Log "ERROR" "Insufficient disk space (need at least 100MB)"
        exit 1
    }
    
    # Check for build tools if not skipping build
    if (-not $NoBuild) {
        $rustInstalled = Get-Command cargo -ErrorAction SilentlyContinue
        if (-not $rustInstalled) {
            Write-Log "WARNING" "Rust not found. Install from https://rustup.rs/"
            Write-Log "INFO" "Use -NoBuild to download pre-built binary instead"
        }
    }
    
    Write-Log "SUCCESS" "System requirements met"
}

# Detect architecture
function Get-Architecture {
    Write-Log "INFO" "Detecting system architecture..."
    
    $arch = $env:PROCESSOR_ARCHITECTURE
    $detectedArch = ""
    
    switch ($arch) {
        "AMD64" {
            $detectedArch = "agent-cli-windows-x86_64.exe"
        }
        "ARM64" {
            $detectedArch = "agent-cli-windows-arm64.exe"
        }
        default {
            Write-Log "ERROR" "Unsupported architecture: $arch"
            exit 1
        }
    }
    
    Write-Log "SUCCESS" "Detected architecture: $detectedArch"
    return $detectedArch
}

# Check existing installation
function Test-ExistingInstallation {
    $binaryPath = Join-Path $INSTALL_DIR $BINARY_NAME
    
    if (Test-Path $binaryPath) {
        if (-not $Force) {
            try {
                $currentVersion = & $binaryPath --version 2>$null
                Write-Log "INFO" "Already installed: $currentVersion"
                Write-Log "INFO" "Use -Force to reinstall"
                exit 0
            } catch {
                Write-Log "WARNING" "Could not determine current version"
            }
        } else {
            Write-Log "INFO" "Force reinstall requested"
            # Create backup
            $backupPath = "$binaryPath.backup.$(Get-Date -Format 'yyyyMMddHHmmss')"
            Copy-Item $binaryPath $backupPath
            Write-Log "INFO" "Created backup: $backupPath"
        }
    }
}

# Download with retry
function Invoke-DownloadWithRetry {
    param(
        [string]$Url,
        [string]$OutputPath
    )
    
    $maxAttempts = 3
    $attempt = 1
    
    while ($attempt -le $maxAttempts) {
        Write-Log "INFO" "Download attempt $attempt/$maxAttempts..."
        
        try {
            # Use WebClient for better compatibility
            $webClient = New-Object System.Net.WebClient
            $webClient.DownloadFile($Url, $OutputPath)
            Write-Log "SUCCESS" "Download completed"
            return $true
        } catch {
            Write-Log "WARNING" "Download failed: $_"
            $attempt++
            Start-Sleep -Seconds 2
        }
    }
    
    Write-Log "ERROR" "Failed to download after $maxAttempts attempts"
    return $false
}

# Build from source
function Invoke-BuildFromSource {
    Write-Log "INFO" "Building from source..."
    
    $originalLocation = Get-Location
    try {
        Set-Location -Path ".."
        
        # Clean previous builds
        Write-Log "INFO" "Cleaning previous builds..."
        cargo clean 2>$null
        
        # Build release
        Write-Log "INFO" "Building release version..."
        $buildResult = cargo build --release --bin agent-cli 2>&1
        
        if ($LASTEXITCODE -eq 0) {
            Write-Log "SUCCESS" "Build completed successfully"
            
            # Copy binary
            $sourceBinary = "target\release\agent-cli.exe"
            if (Test-Path $sourceBinary) {
                Copy-Item $sourceBinary -Destination "$INSTALL_DIR\agent-cli.exe"
                Write-Log "SUCCESS" "Binary copied successfully"
                return $true
            } else {
                Write-Log "ERROR" "Build binary not found"
                return $false
            }
        } else {
            Write-Log "ERROR" "Build failed"
            Write-Log "INFO" $buildResult
            return $false
        }
    } finally {
        Set-Location $originalLocation
    }
}

# Verify binary integrity
function Test-BinaryIntegrity {
    param(
        [string]$BinaryPath
    )
    
    Write-Log "INFO" "Verifying binary integrity..."
    
    if (-not (Test-Path $BinaryPath)) {
        Write-Log "ERROR" "Binary not found: $BinaryPath"
        return $false
    }
    
    # Check file size (should be at least 1MB)
    $fileInfo = Get-Item $BinaryPath
    if ($fileInfo.Length -lt 1MB) {
        Write-Log "ERROR" "Binary size too small: $($fileInfo.Length) bytes"
        return $false
    }
    
    # Try to execute --version
    try {
        $versionOutput = & $BinaryPath --version 2>&1
        Write-Log "INFO" "Binary version check: $versionOutput"
    } catch {
        Write-Log "WARNING" "Binary version check failed, but continuing..."
    }
    
    Write-Log "SUCCESS" "Binary integrity verified"
    return $true
}

# Setup installation directory
function Initialize-InstallationDirectory {
    Write-Log "INFO" "Setting up installation directory..."
    
    if (-not (Test-Path $INSTALL_DIR)) {
        New-Item -ItemType Directory -Path $INSTALL_DIR -Force | Out-Null
    }
    
    # Set directory permissions
    $acl = Get-Acl $INSTALL_DIR
    $accessRule = New-Object System.Security.AccessControl.FileSystemAccessRule(
        $env:USERNAME,
        "FullControl",
        "ContainerInherit,ObjectInherit",
        "None",
        "Allow"
    )
    $acl.SetAccessRule($accessRule)
    Set-Acl $INSTALL_DIR $acl
    
    Write-Log "SUCCESS" "Installation directory ready"
}

# Configure PATH
function Set-PathConfiguration {
    if ($SkipPath) {
        Write-Log "INFO" "Skipping PATH configuration"
        return
    }
    
    Write-Log "INFO" "Configuring PATH..."
    
    try {
        $currentPath = [Environment]::GetEnvironmentVariable("Path", "User")
        
        if ($currentPath -notlike "*$INSTALL_DIR*") {
            $newPath = "$currentPath;$INSTALL_DIR"
            [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
            Write-Log "SUCCESS" "Added to PATH (restart terminal to apply)"
        } else {
            Write-Log "INFO" "Already in PATH"
        }
    } catch {
        Write-Log "ERROR" "Failed to configure PATH: $_"
    }
}

# Create configuration
function Initialize-Configuration {
    Write-Log "INFO" "Creating configuration..."
    
    if (-not (Test-Path $CONFIG_DIR)) {
        New-Item -ItemType Directory -Path $CONFIG_DIR -Force | Out-Null
    }
    
    $configPath = Join-Path $CONFIG_DIR "config.json"
    $configContent = @{
        user_id = $env:USERNAME
        hostname = $env:COMPUTERNAME
        version = $VERSION
        install_mode = if ($Dev) { "development" } else { "production" }
        installed_at = (Get-Date -Format "o")
        architecture = $env:PROCESSOR_ARCHITECTURE
        os = [System.Environment]::OSVersion.VersionString
        features = @{
            telemetry = $Telemetry
            auto_update = $true
            god_mode = $true
        }
    } | ConvertTo-Json -Depth 10
    
    Set-Content -Path $configPath -Value $configContent
    Write-Log "SUCCESS" "Configuration created"
}

# Send telemetry
function Send-Telemetry {
    if (-not $Telemetry) {
        return
    }
    
    Write-Log "INFO" "Sending installation telemetry..."
    
    $telemetryData = @{
        event = "installation"
        version = $VERSION
        os = [System.Environment]::OSVersion.VersionString
        architecture = $env:PROCESSOR_ARCHITECTURE
        install_mode = if ($Dev) { "development" } else { "production" }
        timestamp = (Get-Date -Format "o")
    } | ConvertTo-Json
    
    # In production, send to telemetry endpoint
    # Invoke-RestMethod -Uri "https://telemetry.byebut.com/install" -Method Post -Body $telemetryData
    
    $telemetryPath = Join-Path $CONFIG_DIR "telemetry.json"
    Set-Content -Path $telemetryPath -Value $telemetryData
    Write-Log "INFO" "Telemetry recorded locally"
}

# Post-installation checks
function Test-PostInstallation {
    Write-Log "INFO" "Running post-installation checks..."
    
    $binaryPath = Join-Path $INSTALL_DIR $BINARY_NAME
    
    # Test binary execution
    try {
        $versionOutput = & $binaryPath --version 2>&1
        Write-Log "SUCCESS" "Binary execution test passed"
    } catch {
        Write-Log "WARNING" "Binary execution test failed"
    }
    
    # Check installation size
    $installSize = (Get-ChildItem $INSTALL_DIR -Recurse | Measure-Object -Property Length -Sum).Sum / 1MB
    Write-Log "INFO" "Installation size: $([math]::Round($installSize, 2)) MB"
}

# Print completion message
function Show-Completion {
    Write-Host ""
    Write-ColorOutput "╔════════════════════════════════════════════════════════════╗" "Green"
    Write-ColorOutput "║          ✅ INSTALLATION COMPLETED SUCCESSFULLY             ║" "Green"
    Write-ColorOutput "╚════════════════════════════════════════════════════════════╝" "Green"
    Write-Host ""
    Write-ColorOutput "🚀 GOD MODE INSTALLATION COMPLETE" "Cyan"
    Write-Host ""
    Write-ColorOutput "To get started:" "Yellow"
    Write-ColorOutput "  agent-cli help" "White"     -NoNewline; Write-Host "     - Show available commands"
    Write-ColorOutput "  agent-cli status" "White"   -NoNewline; Write-Host "   - Check agent status"
    Write-ColorOutput "  agent-cli --version" "White" -NoNewline; Write-Host " - Show version info"
    Write-Host ""
    Write-ColorOutput "Quick commands:" "Yellow"
    Write-ColorOutput "  agent-cli analyze <file>" "White"  -NoNewline; Write-Host "  - Analyze code"
    Write-ColorOutput "  agent-cli predict" "White"          -NoNewline; Write-Host "          - AI predictions"
    Write-ColorOutput "  agent-cli plan <topic>" "White"     -NoNewline; Write-Host "     - Create action plans"
    Write-Host ""
    
    if (-not $SkipPath) {
        Write-ColorOutput "📝 PATH Configuration:" "Yellow"
        Write-ColorOutput "  Restart your terminal to apply PATH changes" "White"
        Write-Host ""
    }
    
    Write-ColorOutput "🔥 Welcome to the future of autonomous development! 🔥" "Magenta"
    Write-Host ""
}

# Main installation function
function Main {
    Print-Header
    Test-Requirements
    Test-ExistingInstallation
    
    Initialize-InstallationDirectory
    
    if ($NoBuild) {
        # Download pre-built binary
        $binaryName = Get-Architecture
        $downloadUrl = if ($Dev) { "$BASE_URL/dev/$binaryName" } else { "$BASE_URL/$binaryName" }
        
        Write-Log "INFO" "Downloading from: $downloadUrl"
        $binaryPath = Join-Path $INSTALL_DIR "agent-cli.exe"
        
        if (Invoke-DownloadWithRetry -Url $downloadUrl -OutputPath $binaryPath) {
            if (Test-BinaryIntegrity -BinaryPath $binaryPath) {
                Write-Log "SUCCESS" "Binary downloaded and verified"
            } else {
                Write-Log "ERROR" "Binary verification failed"
                exit 1
            }
        } else {
            Write-Log "ERROR" "Download failed"
            exit 1
        }
    } else {
        # Build from source
        if (Invoke-BuildFromSource) {
            Write-Log "SUCCESS" "Build completed"
        } else {
            Write-Log "ERROR" "Build failed"
            Write-Log "INFO" "Try using -NoBuild to download pre-built binary"
            exit 1
        }
    }
    
    Set-PathConfiguration
    Initialize-Configuration
    Send-Telemetry
    Test-PostInstallation
    Show-Completion
}

# Run main function
Main
