# Random Vibz - Terraform Main Configuration
# Google Cloud Infrastructure

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.0"
    }
  }

  backend "gcs" {
    bucket = "randomvibz-terraform-state"
    prefix = "terraform/state"
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}

provider "google-beta" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}

# ============================================
# Variables
# ============================================

variable "project_id" {
  description = "Google Cloud Project ID"
  type        = string
}

variable "region" {
  description = "Primary region for resources"
  type        = string
  default     = "us-central1"
}

variable "zone" {
  description = "Primary zone for resources"
  type        = string
  default     = "us-central1-a"
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Environment must be dev, staging, or prod."
  }
}

variable "domain_name" {
  description = "Custom domain name (e.g., randomvibz.com)"
  type        = string
  default     = ""
}

variable "enable_cdn" {
  description = "Enable Cloud CDN for frontend"
  type        = bool
  default     = true
}

variable "db_tier" {
  description = "Cloud SQL instance tier"
  type        = string
  default     = "db-f1-micro"
}

variable "redis_tier" {
  description = "Memorystore Redis tier"
  type        = string
  default     = "BASIC"
}

variable "redis_capacity_gb" {
  description = "Memorystore Redis capacity in GB"
  type        = number
  default     = 1
}

variable "google_oauth_client_secret" {
  description = "Google OAuth client secret stored in Secret Manager"
  type        = string
  sensitive   = true
  default     = ""
}

variable "github_owner" {
  description = "GitHub repository owner for Cloud Build triggers"
  type        = string
  default     = "randomvibz"
}

variable "github_repo" {
  description = "GitHub repository name for Cloud Build triggers"
  type        = string
  default     = "randomvibz"
}

variable "alert_email" {
  description = "Monitoring alert email recipient"
  type        = string
  default     = "ops@randomvibz.com"
}

variable "billing_account" {
  description = "Google Cloud Billing Account ID"
  type        = string
  default     = ""
}

variable "monthly_budget_usd" {
  description = "Monthly budget threshold in USD"
  type        = string
  default     = "150"
}

# ============================================
# Local Values
# ============================================

locals {
  name_prefix     = "randomvibz-${var.environment}"
  labels = {
    project     = "randomvibz"
    environment = var.environment
    managed_by  = "terraform"
  }
}

# ============================================
# Random Resources (for secrets)
# ============================================

resource "random_password" "jwt_secret" {
  length  = 64
  special = true
  override_special = "!@#$%^&*"
}

resource "random_password" "db_password" {
  length  = 32
  special = true
  override_special = "!@#$%^&*"
}

resource "random_password" "turn_secret" {
  length  = 32
  special = false
}

# ============================================
# Artifact Registry
# ============================================

resource "google_artifact_registry_repository" "docker_repo" {
  location      = var.region
  repository_id = "${local.name_prefix}-docker"
  description   = "Docker images for Random Vibz ${var.environment}"
  format        = "DOCKER"
  labels        = local.labels
}

# ============================================
# Cloud SQL (PostgreSQL)
# ============================================

resource "google_sql_database_instance" "postgres" {
  name             = "${local.name_prefix}-postgres"
  database_version = "POSTGRES_15"
  region           = var.region
  deletion_protection = var.environment == "prod"

  settings {
    tier              = var.db_tier
    availability_type = var.environment == "prod" ? "REGIONAL" : "ZONAL"
    disk_type         = "PD_SSD"
    disk_size         = var.environment == "prod" ? 50 : 10
    disk_autoresize   = true
    disk_autoresize_limit = 100

    backup_configuration {
      enabled                        = var.environment == "prod"
      start_time                     = "03:00"
      point_in_time_recovery_enabled = var.environment == "prod"
      transaction_log_retention_days = 7
    }

    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.vpc.id
      authorized_networks = []
    }

    insights_config {
      query_insights_enabled = true
      record_application_tags = true
    }

    maintenance_window {
      day  = 7 # Sunday
      hour = 3
    }
  }

  labels = local.labels
}

resource "google_sql_database" "main" {
  name     = "randomvibz"
  instance = google_sql_database_instance.postgres.name
  charset  = "utf8"
  collation = "en_US.UTF-8"
}

resource "google_sql_user" "app_user" {
  name     = "app_user"
  instance = google_sql_database_instance.postgres.name
  password = random_password.db_password.result
}

# ============================================
# VPC Network
# ============================================

resource "google_compute_network" "vpc" {
  name                    = "${local.name_prefix}-vpc"
  auto_create_subnetworks = false
  deletion_protection     = var.environment == "prod"
}

resource "google_compute_subnetwork" "private" {
  name          = "${local.name_prefix}-private"
  ip_cidr_range = "10.0.0.0/24"
  region        = var.region
  network       = google_compute_network.vpc.id
  private_ip_google_access = true
}

resource "google_compute_subnetwork" "public" {
  name          = "${local.name_prefix}-public"
  ip_cidr_range = "10.0.1.0/24"
  region        = var.region
  network       = google_compute_network.vpc.id
}

# NAT for private instances to access internet
resource "google_compute_router" "nat_router" {
  name    = "${local.name_prefix}-router"
  network = google_compute_network.vpc.id
  region  = var.region
}

resource "google_compute_router_nat" "nat" {
  name                               = "${local.name_prefix}-nat"
  router                             = google_compute_router.nat_router.name
  region                             = var.region
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
  log_config {
    enable = true
    filter = "ERRORS_ONLY"
  }
}

# VPC Connector for Cloud Run to access private resources
resource "google_vpc_access_connector" "connector" {
  name           = "${local.name_prefix}-connector"
  region         = var.region
  network        = google_compute_network.vpc.id
  ip_cidr_range  = "10.8.0.0/28"
  min_instances  = 2
  max_instances  = 10
  machine_type   = "e2-micro"
}

# ============================================
# Memorystore Redis
# ============================================

resource "google_redis_instance" "redis" {
  name           = "${local.name_prefix}-redis"
  region         = var.region
  tier           = var.redis_tier
  memory_size_gb = var.redis_capacity_gb
  redis_version  = "REDIS_7_0"
  authorized_network = google_compute_network.vpc.id
  redis_configs = {
    maxmemory-policy = "allkeys-lru"
  }
  labels = local.labels
}

# ============================================
# Cloud Storage
# ============================================

resource "google_storage_bucket" "assets" {
  name          = "${local.name_prefix}-assets"
  location      = var.region
  force_destroy = var.environment != "prod"
  uniform_bucket_level_access = true
  labels        = local.labels

  lifecycle_rule {
    condition {
      age = 365
    }
    action {
      type = "Delete"
    }
  }

  cors {
    origin          = ["*"]
    method          = ["GET", "HEAD", "PUT", "POST", "DELETE"]
    response_header = ["*"]
    max_age_seconds = 3600
  }
}

# ============================================
# Secret Manager
# ============================================

resource "google_secret_manager_secret" "jwt_secret" {
  secret_id = "${local.name_prefix}-jwt-secret"
  replication {
    automatic = true
  }
  labels = local.labels
}

resource "google_secret_manager_secret_version" "jwt_secret" {
  secret = google_secret_manager_secret.jwt_secret.id
  secret_data = random_password.jwt_secret.result
}

resource "google_secret_manager_secret" "db_password" {
  secret_id = "${local.name_prefix}-db-password"
  replication {
    automatic = true
  }
  labels = local.labels
}

resource "google_secret_manager_secret_version" "db_password" {
  secret = google_secret_manager_secret.db_password.id
  secret_data = random_password.db_password.result
}

resource "google_secret_manager_secret" "turn_secret" {
  secret_id = "${local.name_prefix}-turn-secret"
  replication {
    automatic = true
  }
  labels = local.labels
}

resource "google_secret_manager_secret_version" "turn_secret" {
  secret = google_secret_manager_secret.turn_secret.id
  secret_data = random_password.turn_secret.result
}

resource "google_secret_manager_secret" "google_oauth_client_secret" {
  secret_id = "${local.name_prefix}-google-oauth-secret"
  replication {
    automatic = true
  }
  labels = local.labels
}

resource "google_secret_manager_secret_version" "google_oauth_client_secret" {
  secret = google_secret_manager_secret.google_oauth_client_secret.id
  secret_data = var.google_oauth_client_secret != "" ? var.google_oauth_client_secret : "placeholder"
}

# ============================================
# Service Accounts
# ============================================

resource "google_service_account" "backend" {
  account_id   = "${local.name_prefix}-backend"
  display_name = "Random Vibz Backend ${var.environment}"
  description  = "Service account for backend Cloud Run service"
}

resource "google_service_account" "frontend" {
  account_id   = "${local.name_prefix}-frontend"
  display_name = "Random Vibz Frontend ${var.environment}"
  description  = "Service account for frontend Cloud Run service"
}

# IAM bindings for backend service account
resource "google_project_iam_member" "backend_secret_accessor" {
  project = var.project_id
  role    = "roles/secretmanager.secretAccessor"
  member  = "serviceAccount:${google_service_account.backend.email}"
}

resource "google_project_iam_member" "backend_cloudsql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.backend.email}"
}

resource "google_project_iam_member" "backend_storage_object_viewer" {
  project = var.project_id
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:${google_service_account.backend.email}"
}

resource "google_project_iam_member" "backend_storage_object_creator" {
  project = var.project_id
  role    = "roles/storage.objectCreator"
  member  = "serviceAccount:${google_service_account.backend.email}"
}

# ============================================
# Cloud Run Services
# ============================================

# Backend service
resource "google_cloud_run_v2_service" "backend" {
  name     = "${local.name_prefix}-backend"
  location = var.region

  deletion_protection = var.environment == "prod"

  template {
    service_account = google_service_account.backend.email

    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.docker_repo.repository_id}/backend:latest"

      ports {
        container_port = 3000
      }

      resources {
        limits = {
          cpu    = "1000m"
          memory = "512Mi"
        }
        start_cpu_boost = true
      }

      env {
        name  = "NODE_ENV"
        value = var.environment == "prod" ? "production" : var.environment
      }
      env {
        name  = "PORT"
        value = "3000"
      }
      env {
        name  = "HOST"
        value = "0.0.0.0"
      }
      env {
        name  = "DATABASE_URL"
        value = "postgresql://app_user:${random_password.db_password.result}@/${google_sql_database.main.name}?host=/cloudsql/${google_sql_database_instance.postgres.connection_name}"
      }
      env {
        name  = "REDIS_URL"
        value = "redis://${google_redis_instance.redis.host}:6379"
      }
      env {
        name  = "JWT_SECRET"
        value = random_password.jwt_secret.result
      }
      env {
        name  = "JWT_ACCESS_EXPIRY"
        value = "15m"
      }
      env {
        name  = "JWT_REFRESH_EXPIRY"
        value = "7d"
      }
      env {
        name  = "GCS_BUCKET"
        value = google_storage_bucket.assets.name
      }
      env {
        name  = "GCS_PROJECT_ID"
        value = var.project_id
      }
      env {
        name  = "FRONTEND_URL"
        value = var.environment == "prod" ? "https://${var.domain_name}" : "https://${local.name_prefix}-frontend-${var.project_id}.${var.region}.run.app"
      }
      env {
        name  = "TURN_URLS"
        value = "turn:${google_compute_instance.turn.public_ip}:3478?transport=udp,turn:${google_compute_instance.turn.public_ip}:3478?transport=tcp"
      }
      env {
        name  = "TURN_USERNAME"
        value = "randomvibz"
      }
      env {
        name  = "TURN_CREDENTIAL"
        value = random_password.turn_secret.result
      }
    }

    scaling {
      min_instance_count = var.environment == "prod" ? 2 : 0
      max_instance_count = var.environment == "prod" ? 100 : 10
      cpu_utilization_target = 0.7
    }

    vpc_access {
      egress = "ALL_TRAFFIC"
      network_interfaces {
        network = google_compute_network.vpc.id
      }
    }

    execution_environment = "EXECUTION_ENVIRONMENT_GEN2"
  }

  traffic {
    percent         = 100
    latest_revision = true
  }

  labels = local.labels
}

# Backend IAM - allow unauthenticated for health checks
resource "google_cloud_run_v2_service_iam_member" "backend_invoker" {
  project = var.project_id
  location = var.region
  service = google_cloud_run_v2_service.backend.name
  role = "roles/run.invoker"
  member = "allUsers"
}

# Frontend service
resource "google_cloud_run_v2_service" "frontend" {
  name     = "${local.name_prefix}-frontend"
  location = var.region

  deletion_protection = var.environment == "prod"

  template {
    service_account = google_service_account.frontend.email

    containers {
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.docker_repo.repository_id}/frontend:latest"

      ports {
        container_port = 80
      }

      resources {
        limits = {
          cpu    = "500m"
          memory = "256Mi"
        }
      }

      env {
        name  = "NODE_ENV"
        value = var.environment == "prod" ? "production" : var.environment
      }
    }

    scaling {
      min_instance_count = var.environment == "prod" ? 1 : 0
      max_instance_count = var.environment == "prod" ? 50 : 5
    }

    execution_environment = "EXECUTION_ENVIRONMENT_GEN2"
  }

  traffic {
    percent         = 100
    latest_revision = true
  }

  labels = local.labels
}

# Frontend IAM - allow unauthenticated
resource "google_cloud_run_v2_service_iam_member" "frontend_invoker" {
  project = var.project_id
  location = var.region
  service = google_cloud_run_v2_service.frontend.name
  role = "roles/run.invoker"
  member = "allUsers"
}

# ============================================
# Load Balancer (Production only)
# ============================================

resource "google_compute_global_address" "lb_ip" {
  count = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name  = "${local.name_prefix}-lb-ip"
}

resource "google_compute_ssl_certificate" "managed_cert" {
  count = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name  = "${local.name_prefix}-ssl-cert"
  managed {
    domains = [var.domain_name, "www.${var.domain_name}"]
  }
}

resource "google_compute_region_network_endpoint_group" "frontend_neg" {
  count                 = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name                  = "${local.name_prefix}-frontend-neg"
  network_endpoint_type = "SERVERLESS"
  region                = var.region
  cloud_run {
    service = google_cloud_run_v2_service.frontend.name
  }
}

resource "google_compute_region_network_endpoint_group" "backend_neg" {
  count                 = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name                  = "${local.name_prefix}-backend-neg"
  network_endpoint_type = "SERVERLESS"
  region                = var.region
  cloud_run {
    service = google_cloud_run_v2_service.backend.name
  }
}

resource "google_compute_backend_service" "frontend_lb" {
  count = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name  = "${local.name_prefix}-frontend-bs"
  enable_cdn = var.enable_cdn
  backend {
    group = google_compute_region_network_endpoint_group.frontend_neg[0].id
  }
}

resource "google_compute_backend_service" "backend_lb" {
  count       = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name        = "${local.name_prefix}-backend-bs"
  timeout_sec = 3600
  backend {
    group = google_compute_region_network_endpoint_group.backend_neg[0].id
  }
}

resource "google_compute_url_map" "main" {
  count           = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name            = "${local.name_prefix}-url-map"
  default_service = google_compute_backend_service.frontend_lb[0].id

  host_rule {
    hosts        = [var.domain_name, "www.${var.domain_name}"]
    path_matcher = "allpaths"
  }

  path_matcher {
    name            = "allpaths"
    default_service = google_compute_backend_service.frontend_lb[0].id

    path_rule {
      paths   = ["/api/*", "/ws", "/health"]
      service = google_compute_backend_service.backend_lb[0].id
    }
  }
}

resource "google_compute_target_https_proxy" "https" {
  count            = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name             = "${local.name_prefix}-https-proxy"
  url_map          = google_compute_url_map.main[0].id
  ssl_certificates = [google_compute_ssl_certificate.managed_cert[0].id]
}

resource "google_compute_global_forwarding_rule" "https" {
  count      = var.environment == "prod" && var.domain_name != "" ? 1 : 0
  name       = "${local.name_prefix}-https-rule"
  target     = google_compute_target_https_proxy.https[0].id
  ip_address = google_compute_global_address.lb_ip[0].address
  port_range = "443"
}

# ============================================
# TURN Server (coturn on Compute Engine)
# ============================================

resource "google_compute_instance" "turn" {
  name         = "${local.name_prefix}-turn"
  machine_type = "e2-micro"
  zone         = var.zone
  deletion_protection = var.environment == "prod"

  boot_disk {
    initialize_params {
      image = "ubuntu-os-cloud/ubuntu-2204-lts"
      size  = 10
      type  = "pd-standard"
    }
  }

  network_interface {
    network    = google_compute_network.vpc.id
    subnetwork = google_compute_subnetwork.public.id
    access_config {
      // Ephemeral external IP
    }
  }

  metadata = {
    startup-script = <<-EOF
      #!/bin/bash
      apt-get update
      apt-get install -y coturn
      EXTERNAL_IP=$(curl -sf -H "Metadata-Flavor: Google" http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip)

      cat > /etc/turnserver.conf <<TURNEOF
      listening-port=3478
      tls-listening-port=5349
      listening-ip=0.0.0.0
      external-ip=$${EXTERNAL_IP}
      realm=randomvibz.com
      server-name=turn.randomvibz.com
      use-auth-secret
      static-auth-secret=${random_password.turn_secret.result}
      no-tlsv1
      no-tlsv1_1
      no-tlsv1_2
      cipher-list="ECDHE-RSA-AES256-GCM-SHA384:ECDHE-RSA-AES128-GCM-SHA256"
      log-file=/var/log/turnserver.log
      verbose
      fingerprint
      TURNEOF

      systemctl enable coturn
      systemctl restart coturn
    EOF
  }

  service_account = google_service_account.backend.email
  labels          = local.labels

  tags = ["turn-server"]
}

# Firewall for TURN
resource "google_compute_firewall" "turn" {
  name    = "${local.name_prefix}-turn-firewall"
  network = google_compute_network.vpc.id
  direction = "INGRESS"
  priority = 1000
  allow {
    protocol = "udp"
    ports    = ["3478"]
  }
  allow {
    protocol = "tcp"
    ports    = ["3478", "5349"]
  }
  target_tags = ["turn-server"]
  source_ranges = ["0.0.0.0/0"]
}

# ============================================
# Cloud Build Triggers
# ============================================

resource "google_cloudbuild_trigger" "backend" {
  name        = "${local.name_prefix}-backend-build"
  description = "Build and deploy backend on push to main"

  github {
    owner = var.github_owner
    name  = var.github_repo
    push {
      branch = "^main$"
    }
  }

  filename = "cloudbuild.backend.yaml"
  service_account = "projects/${var.project_id}/serviceAccounts/${google_service_account.backend.email}"
  tags = [local.name_prefix, "backend"]
}

resource "google_cloudbuild_trigger" "frontend" {
  name        = "${local.name_prefix}-frontend-build"
  description = "Build and deploy frontend on push to main"

  github {
    owner = var.github_owner
    name  = var.github_repo
    push {
      branch = "^main$"
    }
  }

  filename = "cloudbuild.frontend.yaml"
  service_account = "projects/${var.project_id}/serviceAccounts/${google_service_account.frontend.email}"
  tags = [local.name_prefix, "frontend"]
}

# ============================================
# Monitoring & Alerting
# ============================================

resource "google_monitoring_notification_channel" "email" {
  count = var.environment == "prod" ? 1 : 0
  type  = "email"
  display_name = "Random Vibz ${var.environment} Alerts"
  labels = {
    email_address = var.alert_email
  }
}

resource "google_monitoring_alert_policy" "high_cpu" {
  count = var.environment == "prod" ? 1 : 0
  display_name = "High CPU Usage - ${var.environment}"
  combiner = "OR"
  conditions {
    display_name = "Backend CPU > 80%"
    condition_threshold {
      filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${google_cloud_run_v2_service.backend.name}\" AND metric.type=\"run.googleapis.com/container/cpu/utilization\""
      duration = "300s"
      comparison = "COMPARISON_GREATER_THAN"
      threshold_value = 0.8
      aggregations {
        alignment_period = "60s"
        per_series_aligner = "ALIGN_MEAN"
      }
    }
  }
  notification_channels = [google_monitoring_notification_channel.email[0].name]
}

resource "google_monitoring_alert_policy" "high_error_rate" {
  count = var.environment == "prod" ? 1 : 0
  display_name = "High Error Rate - ${var.environment}"
  combiner = "OR"
  conditions {
    display_name = "Backend 5xx errors > 5%"
    condition_threshold {
      filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${google_cloud_run_v2_service.backend.name}\" AND metric.type=\"run.googleapis.com/request_count\" AND metric.labels.response_code_class=\"5xx\""
      duration = "300s"
      comparison = "COMPARISON_GREATER_THAN"
      threshold_value = 0.05
      aggregations {
        alignment_period = "60s"
        per_series_aligner = "ALIGN_RATE"
      }
    }
  }
  notification_channels = [google_monitoring_notification_channel.email[0].name]
}

# Budget alert
resource "google_billing_budget" "budget" {
  count = var.environment == "prod" ? 1 : 0
  billing_account = var.billing_account
  display_name = "Random Vibz ${var.environment} Budget"
  budget_filter {
    projects = ["projects/${var.project_id}"]
  }
  amount {
    specified_amount {
      currency_code = "USD"
      units = var.monthly_budget_usd
    }
  }
  threshold_rules {
    threshold_percent = 0.5
    spend_basis = "CURRENT_SPEND"
  }
  threshold_rules {
    threshold_percent = 0.8
    spend_basis = "CURRENT_SPEND"
  }
  threshold_rules {
    threshold_percent = 1.0
    spend_basis = "CURRENT_SPEND"
  }
  all_updates_rule {
    monitoring_notification_channels = [google_monitoring_notification_channel.email[0].name]
  }
}

# ============================================
# Outputs
# ============================================

output "backend_url" {
  value = google_cloud_run_v2_service.backend.uri
  description = "Backend Cloud Run service URL"
}

output "frontend_url" {
  value = google_cloud_run_v2_service.frontend.uri
  description = "Frontend Cloud Run service URL"
}

output "database_connection_name" {
  value = google_sql_database_instance.postgres.connection_name
  description = "Cloud SQL connection name"
  sensitive = true
}

output "redis_host" {
  value = google_redis_instance.redis.host
  description = "Redis host"
}

output "storage_bucket" {
  value = google_storage_bucket.assets.name
  description = "Cloud Storage bucket name"
}

output "turn_server_ip" {
  value       = google_compute_instance.turn.network_interface[0].access_config[0].nat_ip
  description = "TURN server public IP"
}