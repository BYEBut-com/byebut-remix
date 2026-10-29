# Worktree Manager - Git worktrees for parallel builds
# PowerShell script for Windows

param(
    [Parameter(Mandatory=$true)]
    [string]$Action,
    
    [Parameter(Mandatory=$false)]
    [string]$AppId,
    
    [Parameter(Mandatory=$false)]
    [string]$BranchName,
    
    [Parameter(Mandatory=$false)]
    [int]$TimeoutMinutes = 60
)

$ErrorActionPreference = "Stop"

# Configuration
$WORKTREE_BASE_DIR = ".worktrees"
$REPO_ROOT = git rev-parse --show-toplevel 2>$null
if (-not $REPO_ROOT) {
    Write-Error "Not in a git repository"
    exit 1
}

$WORKTREE_BASE_DIR = Join-Path $REPO_ROOT $WORKTREE_BASE_DIR

function Create-Worktree {
    param(
        [string]$AppId,
        [string]$BranchName
    )
    
    $worktreePath = Join-Path $WORKTREE_BASE_DIR $AppId
    
    if (Test-Path $worktreePath) {
        Write-Warning "Worktree already exists: $worktreePath"
        return $worktreePath
    }
    
    Write-Host "Creating worktree for app $AppId at $worktreePath"
    
    # Create worktree
    git worktree add $worktreePath $BranchName
    
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to create worktree"
        exit 1
    }
    
    Write-Host "Worktree created successfully"
    return $worktreePath
}

function Remove-Worktree {
    param(
        [string]$AppId
    )
    
    $worktreePath = Join-Path $WORKTREE_BASE_DIR $AppId
    
    if (-not (Test-Path $worktreePath)) {
        Write-Warning "Worktree not found: $worktreePath"
        return
    }
    
    Write-Host "Removing worktree: $worktreePath"
    
    # Remove worktree
    git worktree remove $worktreePath
    
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to remove worktree"
        exit 1
    }
    
    Write-Host "Worktree removed successfully"
}

function List-Worktrees {
    Write-Host "Active worktrees:"
    git worktree list
}

function Cleanup-ExpiredWorktrees {
    param(
        [int]$TimeoutMinutes
    )
    
    $cutoffTime = (Get-Date).AddMinutes(-$TimeoutMinutes)
    
    Write-Host "Cleaning up worktrees older than $TimeoutMinutes minutes"
    
    $worktrees = git worktree list | Select-String $WORKTREE_BASE_DIR
    
    foreach ($line in $worktrees) {
        $parts = $line -split '\s+'
        $worktreePath = $parts[0]
        
        if (Test-Path $worktreePath) {
            $creationTime = (Get-Item $worktreePath).CreationTime
            
            if ($creationTime -lt $cutoffTime) {
                Write-Host "Removing expired worktree: $worktreePath"
                git worktree remove $worktreePath
            }
        }
    }
    
    Write-Host "Cleanup completed"
}

function Build-In-Worktree {
    param(
        [string]$AppId,
        [string]$Command
    )
    
    $worktreePath = Join-Path $WORKTREE_BASE_DIR $AppId
    
    if (-not (Test-Path $worktreePath)) {
        Write-Error "Worktree not found: $worktreePath"
        exit 1
    }
    
    Write-Host "Building in worktree: $worktreePath"
    
    Push-Location $worktreePath
    
    try {
        Invoke-Expression $Command
        
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Build failed"
            exit 1
        }
        
        Write-Host "Build completed successfully"
    }
    finally {
        Pop-Location
    }
}

# Main logic
switch ($Action) {
    "create" {
        if (-not $AppId -or -not $BranchName) {
            Write-Error "AppId and BranchName are required for create action"
            exit 1
        }
        Create-Worktree -AppId $AppId -BranchName $BranchName
    }
    "remove" {
        if (-not $AppId) {
            Write-Error "AppId is required for remove action"
            exit 1
        }
        Remove-Worktree -AppId $AppId
    }
    "list" {
        List-Worktrees
    }
    "cleanup" {
        Cleanup-ExpiredWorktrees -TimeoutMinutes $TimeoutMinutes
    }
    "build" {
        if (-not $AppId) {
            Write-Error "AppId is required for build action"
            exit 1
        }
        $command = $args[0]
        if (-not $command) {
            Write-Error "Build command is required for build action"
            exit 1
        }
        Build-In-Worktree -AppId $AppId -Command $command
    }
    default {
        Write-Error "Unknown action: $Action"
        Write-Host "Valid actions: create, remove, list, cleanup, build"
        exit 1
    }
}
