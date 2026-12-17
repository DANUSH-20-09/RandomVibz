# Random Vibz - Deployment Guide

## Overview

This guide covers deploying Random Vibz to Google Cloud Platform using Cloud Run, Cloud SQL, and supporting services.

## Prerequisites

- Google Cloud project with billing enabled
- `gcloud` CLI installed and authenticated
- Docker installed locally
- Domain name (randomvibz.com) configured in GoDaddy
- GitHub repository for CI/CD

## Architecture Summary

```
┌─────────────────────────────────────────────────────────────┐
│                      INTERNET                                │
└────────────────────────────────┬────────────────────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │   Cloud Load Balancer   │
                    │   + Cloud CDN           │
                    └────────────┬────────────┘
                                 │
          ┌──────────────────────┼──────────────────────┐
          ▼                      ▼                      ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Backend API   │    │  WebSocket      │
│   (Cloud Run)   │    │   (Cloud Run)   │    │  (Cloud Run)    │
└────────┬────────┘    └────────┬────────┘    └────────┬────────┘
         │                      │                      │
         │         ┌────────────┴────────────┐         │
         │         ▼                         ▼         │
         │ ┌─────────────┐             ┌─────────────┐  │
         │ │ Cloud SQL   │             │  Memorystore│  │
         │ │ (PostgreSQL)│             │  (Redis)    │  │
         │ └─────────────┘             └─────────────┘  │
         │                                               │
         │                    ┌─────────────────────┐    │
         └───────────────────▶│   TURN Server       │    │
                              │   (Compute Engine)│    │
                              └─────────────────────┘    │
```

## Quick Start (Development)

```bash
# 1. Clone and install dependencies
git clone <repo-url>
cd randomvibz
npm install

# 2. Start local development
npm run dev

# Frontend: http://localhost:5173
# Backend:  http://localhost:3000
```

## Production Deployment

### 1. Set Up Google Cloud Project

```bash
# Set project
export PROJECT_ID="your-project-id"
gcloud config set project $PROJECT_ID

# Enable required APIs
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  sqladmin.googleapis.com \
  redis.googleapis.com \
  storage.googleapis.com \
  secretmanager.googleapis.com \
  compute.googleapis.com \
  vpcaccess.googleapis.com \
  monitoring.googleapis.com \
  logging.googleapis.com
```

### 2. Create Terraform State Bucket

```bash
gsutil mb -p $PROJECT_ID -l us-central1 gs://randomvibz-terraform-state
gsutil versioning set on gs://randomvibz-terraform-state
```

### 3. Configure Terraform Variables

Create `infra/environments/prod/terraform.tfvars`:

```hcl
project_id = "your-project-id"
region     = "us-central1"
zone       = "us-central1-a"
environment = "prod"
domain_name = "randomvibz.com"

# Database
db_tier = "db-custom-2-7680"  # 2 vCPU, 7.5 GB RAM

# Redis
redis_tier = "STANDARD_HA"
redis_capacity_gb = 5

# GitHub for Cloud Build
github_owner = "your-github-username"
github_repo  = "randomvibz"

# Monitoring
alert_email = "alerts@randomvibz.com"
billing_account = "ABCDEF-GHIJKL-MNOPQR"
monthly_budget_usd = 500

# Google OAuth (create in Google Cloud Console)
google_oauth_client_secret = "your-client-secret"
```

### 4. Deploy Infrastructure

```bash
cd infra

# Initialize
terraform init

# Plan
terraform plan -var-file="environments/prod/terraform.tfvars"

# Apply
terraform apply -var-file="environments/prod/terraform.tfvars"
```

### 5. Configure GitHub Secrets

Add these secrets to your GitHub repository (Settings → Secrets → Actions):

| Secret | Value |
|--------|-------|
| `GCP_PROJECT_ID` | Your project ID |
| `GCP_SA_KEY` | Service account key JSON (with Cloud Build, Cloud Run, Artifact Registry permissions) |

### 6. Set Up Cloud Build Triggers

```bash
# The terraform creates these automatically, but you can also create manually:
gcloud builds triggers create github \
  --repo-name=randomvibz \
  --repo-owner=your-username \
  --branch-pattern="^main$" \
  --build-config=cloudbuild.backend.yaml \
  --service-account=projects/$PROJECT_ID/serviceAccounts/randomvibz-prod-backend@$PROJECT_ID.iam.gserviceaccount.com

gcloud builds triggers create github \
  --repo-name=randomvibz \
  --repo-owner=your-username \
  --branch-pattern="^main$" \
  --build-config=cloudbuild.frontend.yaml \
  --service-account=projects/$PROJECT_ID/serviceAccounts/randomvibz-prod-frontend@$PROJECT_ID.iam.gserviceaccount.com
```

### 7. Configure Custom Domain

#### In GoDaddy:

1. Log into GoDaddy Domain Manager
2. Select `randomvibz.com`
3. Go to DNS Management
4. Add/Update records:

| Type | Name | Value | TTL |
|------|------|-------|-----|
| A | @ | <LOAD_BALANCER_IP> | 600 |
| A | www | <LOAD_BALANCER_IP> | 600 |
| CNAME | @ | <LOAD_BALANCER_IP> | 600 |

#### In Google Cloud:

```bash
# Verify domain ownership
gcloud domains verify randomvibz.com

# Map domain to Cloud Run (if not using Load Balancer)
gcloud run domain-mappings create \
  --service=randomvibz-prod-frontend \
  --domain=randomvibz.com \
  --region=us-central1
```

### 8. Set Up SSL/TLS

For production with custom domain:

```bash
# Terraform creates managed SSL certificate automatically
# Verify certificate status:
gcloud compute ssl-certificates describe randomvibz-prod-ssl-cert --global
```

### 9. Initialize Database

```bash
# Run migrations
cd backend
npx prisma migrate deploy
```

### 10. Verify Deployment

```bash
# Check services
gcloud run services list --region=us-central1

# Check URLs
gcloud run services describe randomvibz-prod-frontend --region=us-central1 --format="value(status.url)"
gcloud run services describe randomvibz-prod-backend --region=us-central1 --format="value(status.url)"

# Test health endpoints
curl https://randomvibz.com/health
curl https://randomvibz.com/api/health
```

## Environment-Specific Configurations

### Development

```bash
# Use local Docker Compose
docker-compose -f docker-compose.dev.yml up -d
```

### Staging

```bash
cd infra
terraform apply -var-file="environments/staging/terraform.tfvars"
```

### Production

```bash
cd infra
terraform apply -var-file="environments/prod/terraform.tfvars"
```

## Rolling Back

### Cloud Run Rollback

```bash
# List revisions
gcloud run revisions list --service=randomvibz-prod-backend --region=us-central1

# Rollback to previous revision
gcloud run services update-traffic randomvibz-prod-backend \
  --to-revisions=randomvibz-prod-backend-00042=100 \
  --region=us-central1
```

### Database Rollback

```bash
# List migrations
npx prisma migrate status

# Rollback last migration (if needed)
npx prisma migrate down 1
```

## Monitoring & Alerting

### View Logs

```bash
# Backend logs
gcloud run services logs read randomvibz-prod-backend --region=us-central1 --limit=100

# Frontend logs
gcloud run services logs read randomvibz-prod-frontend --region=us-central1 --limit=100
```

### Key Metrics to Monitor

| Metric | Alert Threshold |
|--------|-----------------|
| CPU Utilization | > 80% for 5 min |
| Memory Utilization | > 85% for 5 min |
| Request Latency (p95) | > 2 seconds |
| Error Rate (5xx) | > 5% |
| Active Connections | > 80% of max |
| Database Connections | > 80% of max |
| Redis Memory | > 85% |

### Budget Alerts

```bash
# Check current spend
gcloud billing budgets list --billing-account=$BILLING_ACCOUNT
```

## Cost Optimization

### Current Estimates (Production)

| Service | Monthly Cost |
|---------|-------------|
| Cloud Run (Frontend + Backend) | $50-150 |
| Cloud SQL (PostgreSQL) | $50-100 |
| Memorystore Redis | $30-60 |
| Cloud Load Balancer + CDN | $20-40 |
| Cloud Storage | $5-15 |
| Compute Engine (TURN) | $15-30 |
| Network Egress (Video) | $100-500+ |
| **Total** | **$270-900+** |

### Cost Reduction Tips

1. **Use Cloud Run min-instances = 0** for non-prod environments
2. **Enable Cloud SQL automatic storage increases** but set limits
3. **Use Cloud CDN** for frontend assets
4. **Monitor TURN bandwidth** - consider managed TURN at scale
5. **Set budget alerts** at 50%, 80%, 100%
6. **Use committed use discounts** for predictable workloads

## Security Checklist

- [ ] All secrets in Secret Manager (not in code)
- [ ] Cloud Run services use least-privilege service accounts
- [ ] VPC connector for private network access
- [ ] Cloud SQL private IP only (no public IP)
- [ ] Redis authorized networks restricted
- [ ] HTTPS everywhere with managed certs
- [ ] Security headers configured (CSP, HSTS, etc.)
- [ ] Rate limiting enabled on API
- [ ] WAF rules for common attacks
- [ ] Regular security scanning (Container Analysis)

## Troubleshooting

### Common Issues

**1. Cloud Run service won't start**
```bash
# Check logs
gcloud run services logs read SERVICE_NAME --region=REGION
# Common: missing env vars, database connection, port mismatch
```

**2. WebSocket connection fails**
```bash
# Check backend logs for WebSocket errors
# Verify Cloud Run allows WebSocket (it does by default)
# Check firewall rules for TURN server
```

**3. Database connection timeout**
```bash
# Verify VPC connector is attached to Cloud Run
# Check Cloud SQL private IP connectivity
# Verify authorized networks
```

**4. High latency / timeouts**
```bash
# Check Cloud Run CPU/memory limits
# Enable Cloud SQL insights
# Check Redis memory pressure
```

**5. Video calls not connecting**
```bash
# Verify TURN server is running
# Check TURN credentials in backend env
# Test with `turnutils_uclient`
# Check browser console for ICE errors
```

## Maintenance

### Regular Tasks

| Frequency | Task |
|-----------|------|
| Daily | Check error rates, latency, costs |
| Weekly | Review security logs, update dependencies |
| Monthly | Rotate secrets, review IAM, check backups |
| Quarterly | Load test, disaster recovery drill, cost review |

### Database Maintenance

```bash
# Manual vacuum (if needed)
gcloud sql instances patch INSTANCE_NAME --database-flags=autovacuum=on

# Check index usage
# Run via Cloud SQL proxy: psql -h /cloudsql/INSTANCE -U app_user -d randomvibz
```

## Disaster Recovery

### Backup Strategy

- **Cloud SQL**: Automated daily backups + point-in-time recovery (prod)
- **Cloud Storage**: Versioning enabled for assets
- **Secrets**: Automatic replication in Secret Manager
- **Terraform State**: Versioned in GCS bucket

### Recovery Procedures

**1. Database Restore**
```bash
# List backups
gcloud sql backups list --instance=INSTANCE_NAME

# Restore
gcloud sql backups restore BACKUP_ID \
  --restore-instance=INSTANCE_NAME \
  --async
```

**2. Full Region Failover** (if using multi-region)
```bash
# Promote read replica
gcloud sql instances promote-replica REPLICA_NAME
```

**3. Service Recovery**
```bash
# Rollback Cloud Run revision
gcloud run services update-traffic SERVICE --to-revisions=REVISION=100
```

## Support Contacts

| Issue | Contact |
|-------|---------|
| Infrastructure | cloud-team@randomvibz.com |
| Security | security@randomvibz.com |
| Billing | billing@randomvibz.com |
| On-call | PagerDuty: randomvibz-oncall |

---

*Last updated: December 2026*