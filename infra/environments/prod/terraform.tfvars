# Production Environment Configuration
project_id = "your-project-id"
region     = "us-central1"
zone       = "us-central1-a"
environment = "prod"
domain_name = "randomvibz.com"

# Database
db_tier = "db-custom-4-15360"  # 4 vCPU, 15 GB RAM

# Redis
redis_tier = "STANDARD_HA"
redis_capacity_gb = 5

# GitHub for Cloud Build
github_owner = "your-github-username"
github_repo  = "randomvibz"

# Monitoring
alert_email = "alerts@randomvibz.com"
billing_account = "ABCDEF-GHIJKL-MNOPQR"
monthly_budget_usd = 1000

# Google OAuth (create in Google Cloud Console)
google_oauth_client_secret = "your-prod-client-secret"
