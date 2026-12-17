# Development Environment Configuration
project_id = "your-project-id"
region     = "us-central1"
zone       = "us-central1-a"
environment = "dev"
domain_name = ""

# Database
db_tier = "db-f1-micro"

# Redis
redis_tier = "BASIC"
redis_capacity_gb = 1

# GitHub for Cloud Build
github_owner = "your-github-username"
github_repo  = "randomvibz"

# Monitoring (optional for dev)
alert_email = "dev@randomvibz.com"
billing_account = "ABCDEF-GHIJKL-MNOPQR"
monthly_budget_usd = 50

# Google OAuth (create in Google Cloud Console)
google_oauth_client_secret = "your-dev-client-secret"
