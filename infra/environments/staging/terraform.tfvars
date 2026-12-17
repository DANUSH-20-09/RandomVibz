# Staging Environment Configuration
project_id = "your-project-id"
region     = "us-central1"
zone       = "us-central1-a"
environment = "staging"
domain_name = "staging.randomvibz.com"

# Database
db_tier = "db-custom-2-7680"  # 2 vCPU, 7.5 GB RAM

# Redis
redis_tier = "STANDARD_HA"
redis_capacity_gb = 2

# GitHub for Cloud Build
github_owner = "your-github-username"
github_repo  = "randomvibz"

# Monitoring
alert_email = "staging@randomvibz.com"
billing_account = "ABCDEF-GHIJKL-MNOPQR"
monthly_budget_usd = 200

# Google OAuth (create in Google Cloud Console)
google_oauth_client_secret = "your-staging-client-secret"
