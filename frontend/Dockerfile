# Random Vibz Frontend - Dockerfile
# Multi-stage build for production

# ============================================
# Stage 1: Base / Dependencies
# ============================================
FROM node:20-alpine AS base

WORKDIR /app

# ============================================
# Stage 2: Install dependencies
# ============================================
FROM base AS deps

# Copy workspace package manifests from monorepo root
COPY package.json package-lock.json* ./
COPY frontend/package.json ./frontend/package.json
COPY shared/package.json ./shared/package.json
COPY backend/package.json ./backend/package.json

# Install dependencies
RUN npm ci --workspace=frontend --workspace=shared --ignore-scripts

# ============================================
# Stage 3: Build
# ============================================
FROM base AS builder

WORKDIR /app

# Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy source code
COPY package.json ./
COPY frontend/ ./frontend/
COPY shared/ ./shared/

# Build shared types first, then frontend bundle
RUN npm run build --workspace=shared
WORKDIR /app/frontend
RUN npm run build

# ============================================
# Stage 4: Production (Nginx)
# ============================================
FROM nginx:alpine AS production

# Copy built assets
COPY --from=builder /app/frontend/dist /usr/share/nginx/html

# Copy nginx configuration
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Expose port
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost/ || exit 1

# Start nginx
CMD ["nginx", "-g", "daemon off;"]