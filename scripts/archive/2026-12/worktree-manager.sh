#!/bin/bash
# Worktree Manager - Git worktrees for parallel builds
# Bash script for Linux/macOS

set -e

# Configuration
WORKTREE_BASE_DIR=".worktrees"
REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || true)

if [ -z "$REPO_ROOT" ]; then
    echo "Error: Not in a git repository"
    exit 1
fi

WORKTREE_BASE_DIR="$REPO_ROOT/$WORKTREE_BASE_DIR"

ACTION=$1
APP_ID=$2
BRANCH_NAME=$3
TIMEOUT_MINUTES=${4:-60}

create_worktree() {
    local app_id=$1
    local branch_name=$2
    local worktree_path="$WORKTREE_BASE_DIR/$app_id"
    
    if [ -d "$worktree_path" ]; then
        echo "Warning: Worktree already exists: $worktree_path"
        echo "$worktree_path"
        return
    fi
    
    echo "Creating worktree for app $app_id at $worktree_path"
    
    mkdir -p "$WORKTREE_BASE_DIR"
    git worktree add "$worktree_path" "$branch_name"
    
    echo "Worktree created successfully"
    echo "$worktree_path"
}

remove_worktree() {
    local app_id=$1
    local worktree_path="$WORKTREE_BASE_DIR/$app_id"
    
    if [ ! -d "$worktree_path" ]; then
        echo "Warning: Worktree not found: $worktree_path"
        return
    fi
    
    echo "Removing worktree: $worktree_path"
    git worktree remove "$worktree_path"
    
    echo "Worktree removed successfully"
}

list_worktrees() {
    echo "Active worktrees:"
    git worktree list
}

cleanup_expired_worktrees() {
    local timeout_minutes=$1
    local cutoff_time=$(date -d "$timeout_minutes minutes ago" +%s)
    
    echo "Cleaning up worktrees older than $timeout_minutes minutes"
    
    git worktree list | grep "$WORKTREE_BASE_DIR" | while read -r line; do
        worktree_path=$(echo "$line" | awk '{print $1}')
        
        if [ -d "$worktree_path" ]; then
            creation_time=$(stat -c %Y "$worktree_path" 2>/dev/null || stat -f %m "$worktree_path" 2>/dev/null)
            
            if [ "$creation_time" -lt "$cutoff_time" ]; then
                echo "Removing expired worktree: $worktree_path"
                git worktree remove "$worktree_path"
            fi
        fi
    done
    
    echo "Cleanup completed"
}

build_in_worktree() {
    local app_id=$1
    local command=$2
    local worktree_path="$WORKTREE_BASE_DIR/$app_id"
    
    if [ ! -d "$worktree_path" ]; then
        echo "Error: Worktree not found: $worktree_path"
        exit 1
    fi
    
    echo "Building in worktree: $worktree_path"
    
    cd "$worktree_path"
    eval "$command"
    
    echo "Build completed successfully"
}

# Main logic
case "$ACTION" in
    create)
        if [ -z "$APP_ID" ] || [ -z "$BRANCH_NAME" ]; then
            echo "Error: APP_ID and BRANCH_NAME are required for create action"
            exit 1
        fi
        create_worktree "$APP_ID" "$BRANCH_NAME"
        ;;
    remove)
        if [ -z "$APP_ID" ]; then
            echo "Error: APP_ID is required for remove action"
            exit 1
        fi
        remove_worktree "$APP_ID"
        ;;
    list)
        list_worktrees
        ;;
    cleanup)
        cleanup_expired_worktrees "$TIMEOUT_MINUTES"
        ;;
    build)
        if [ -z "$APP_ID" ]; then
            echo "Error: APP_ID is required for build action"
            exit 1
        fi
        if [ -z "$3" ]; then
            echo "Error: Build command is required for build action"
            exit 1
        fi
        build_in_worktree "$APP_ID" "$3"
        ;;
    *)
        echo "Error: Unknown action: $ACTION"
        echo "Valid actions: create, remove, list, cleanup, build"
        exit 1
        ;;
esac
