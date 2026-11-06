#!/bin/bash
# BICC Disaster Recovery and Backup Script
# Automated backup and restore for BICC cache data

set -e

# Configuration
BACKUP_DIR="/backups/bicc"
RETENTION_DAYS=30
BICC_NAMESPACE="bicc-prod"
S3_BUCKET="byebut-bicc-backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "=== BICC Disaster Recovery Script ==="
echo "Timestamp: $TIMESTAMP"
echo "Backup Dir: $BACKUP_DIR"
echo "Retention: $RETENTION_DAYS days"

# Function: Create backup
create_backup() {
    local region=$1
    local backup_name="bicc-backup-${region}-${TIMESTAMP}"
    local backup_path="${BACKUP_DIR}/${backup_name}"

    echo "Creating backup for region: $region"

    # Create backup directory
    mkdir -p "$backup_path"

    # Get pod names
    local pods=$(kubectl get pods -n $BICC_NAMESPACE -l region=$region -o jsonpath='{.items[*].metadata.name}')

    for pod in $pods; do
        echo "Backing up pod: $pod"

        # Copy cache data
        kubectl exec -n $BICC_NAMESPACE $pod -- tar czf - /app/.bicc_cache > "${backup_path}/${pod}-cache.tar.gz"

        # Copy configuration
        kubectl get configmap -n $BICC_NAMESPACE bicc-config -o yaml > "${backup_path}/configmap.yaml"
        kubectl get secret -n $BICC_NAMESPACE bicc-secrets -o yaml > "${backup_path}/secrets.yaml"

        # Copy metrics data
        kubectl exec -n $BICC_NAMESPACE $pod -- curl -s http://localhost:8080/stats > "${backup_path}/stats.json"
    done

    # Upload to S3
    echo "Uploading backup to S3: $S3_BUCKET"
    aws s3 sync "$backup_path" "s3://${S3_BUCKET}/${backup_name}/"

    # Create backup manifest
    cat > "${backup_path}/backup-manifest.json" <<EOF
{
  "backup_name": "$backup_name",
  "timestamp": "$TIMESTAMP",
  "region": "$region",
  "pods": [$(echo $pods | sed 's/ /", "/g')],
  "s3_location": "s3://${S3_BUCKET}/${backup_name}/"
}
EOF

    aws s3 cp "${backup_path}/backup-manifest.json" "s3://${S3_BUCKET}/${backup_name}/"

    echo "Backup completed: $backup_name"
}

# Function: Restore backup
restore_backup() {
    local backup_name=$1
    local region=$2

    echo "Restoring backup: $backup_name for region: $region"

    # Download from S3
    local restore_dir="/tmp/bicc-restore-${TIMESTAMP}"
    mkdir -p "$restore_dir"
    aws s3 sync "s3://${S3_BUCKET}/${backup_name}/" "$restore_dir/"

    # Restore configuration
    kubectl apply -f "${restore_dir}/configmap.yaml"
    kubectl apply -f "${restore_dir}/secrets.yaml"

    # Get pods
    local pods=$(kubectl get pods -n $BICC_NAMESPACE -l region=$region -o jsonpath='{.items[*].metadata.name}')

    for pod in $pods; do
        echo "Restoring pod: $pod"

        # Restore cache data
        kubectl exec -n $BICC_NAMESPACE $pod -- tar xzf - -C /app < "${restore_dir}/${pod}-cache.tar.gz"
    done

    # Cleanup
    rm -rf "$restore_dir"

    echo "Restore completed"
}

# Function: List backups
list_backups() {
    echo "Listing available backups:"
    aws s3 ls "s3://${S3_BUCKET}/" | grep "bicc-backup" | sort -r
}

# Function: Delete old backups
cleanup_old_backups() {
    echo "Cleaning up backups older than $RETENTION_DAYS days"

    local cutoff_date=$(date -d "$RETENTION_DAYS days ago" +%Y%m%d)

    aws s3 ls "s3://${S3_BUCKET}/" | grep "bicc-backup" | while read -r line; do
        local backup_date=$(echo $line | awk '{print $1}' | tr -d '-')
        local backup_path=$(echo $line | awk '{print $2}')

        if [[ "$backup_date" < "$cutoff_date" ]]; then
            echo "Deleting old backup: $backup_path"
            aws s3 rm "s3://${S3_BUCKET}${backup_path}" --recursive
        fi
    done
}

# Function: Verify backup integrity
verify_backup() {
    local backup_name=$1

    echo "Verifying backup: $backup_name"

    local backup_dir="/tmp/bicc-verify-${TIMESTAMP}"
    mkdir -p "$backup_dir"
    aws s3 sync "s3://${S3_BUCKET}/${backup_name}/" "$backup_dir/"

    # Check manifest
    if [ ! -f "${backup_dir}/backup-manifest.json" ]; then
        echo "ERROR: Missing backup manifest"
        return 1
    fi

    # Check tar.gz files
    for tarfile in "$backup_dir"/*.tar.gz; do
        if ! tar tzf "$tarfile" > /dev/null 2>&1; then
            echo "ERROR: Corrupted tar file: $tarfile"
            return 1
        fi
    done

    # Check JSON files
    for jsonfile in "$backup_dir"/*.json; do
        if ! jq empty "$jsonfile" > /dev/null 2>&1; then
            echo "ERROR: Invalid JSON file: $jsonfile"
            return 1
        fi
    done

    rm -rf "$backup_dir"
    echo "Backup verification passed"
    return 0
}

# Function: Health check after restore
health_check() {
    local region=$1

    echo "Running health check for region: $region"

    local pods=$(kubectl get pods -n $BICC_NAMESPACE -l region=$region -o jsonpath='{.items[*].metadata.name}')

    for pod in $pods; do
        local health=$(kubectl exec -n $BICC_NAMESPACE $pod -- curl -s http://localhost:8080/health)
        if [[ "$health" == *"healthy"* ]]; then
            echo "Pod $pod: HEALTHY"
        else
            echo "Pod $pod: UNHEALTHY"
            return 1
        fi
    done

    echo "All pods healthy"
    return 0
}

# Main
case "${1:-help}" in
    backup)
        create_backup "${2:-us-east}"
        ;;
    restore)
        restore_backup "$2" "${3:-us-east}"
        ;;
    list)
        list_backups
        ;;
    cleanup)
        cleanup_old_backups
        ;;
    verify)
        verify_backup "$2"
        ;;
    health-check)
        health_check "${2:-us-east}"
        ;;
    *)
        echo "Usage: $0 {backup|restore|list|cleanup|verify|health-check}"
        echo ""
        echo "Commands:"
        echo "  backup [region]           - Create backup for region (default: us-east)"
        echo "  restore <backup> [region]  - Restore backup for region (default: us-east)"
        echo "  list                      - List available backups"
        echo "  cleanup                   - Delete old backups"
        echo "  verify <backup>           - Verify backup integrity"
        echo "  health-check [region]     - Run health check"
        exit 1
        ;;
esac
