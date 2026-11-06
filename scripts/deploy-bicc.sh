#!/bin/bash
# BICC HTTP Service Deployment Script
# Deploys BICC HTTP service to Kubernetes

set -e

# Configuration
NAMESPACE="bicc"
DEPLOYMENT_NAME="bicc-http-service"
IMAGE_TAG="${1:-latest}"
REPLICAS="${2:-3}"

echo "Deploying BICC HTTP Service..."
echo "Namespace: $NAMESPACE"
echo "Image tag: $IMAGE_TAG"
echo "Replicas: $REPLICAS"

# Create namespace if it doesn't exist
kubectl create namespace $NAMESPACE --dry-run=client -o yaml | kubectl apply -f -

# Deploy using Helm (alternative: kubectl apply)
helm upgrade --install $DEPLOYMENT_NAME ./helm/bicc-http-service \
  --namespace $NAMESPACE \
  --set image.tag=$IMAGE_TAG \
  --set replicaCount=$REPLICAS \
  --wait \
  --timeout 5m

# Verify deployment
echo "Verifying deployment..."
kubectl rollout status deployment/$DEPLOYMENT_NAME -n $NAMESPACE

# Check health
echo "Checking service health..."
kubectl get pods -n $NAMESPACE -l app=$DEPLOYMENT_NAME

echo "Deployment complete!"
echo "Service available at: http://bicc-http-service.$NAMESPACE.svc.cluster.local:8080"
