# Random Vibz Backend - Dockerfile
# Multi-stage build for production

# ============================================
# Stage 1: Base / Dependencies
# ============================================
FROM node:20-alpine AS base

WORKDIR /app

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# ============================================
# Stage 2: Install dependencies
# ============================================
FROM base AS deps

# Copy workspace package manifests from monorepo root
COPY package.json package-lock.json* ./
COPY backend/package.json ./backend/package.json
COPY shared/package.json ./shared/package.json
COPY frontend/package.json ./frontend/package.json

# Install dependencies
RUN npm ci --workspace=backend --workspace=shared --ignore-scripts

# ============================================
# Stage 3: Build
# ============================================
FROM base AS builder

WORKDIR /app

# Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy source code
COPY package.json ./
COPY backend/ ./backend/
COPY shared/ ./shared/

# Build shared workspace first
RUN npm run build --workspace=shared

# Generate Prisma client & build backend TypeScript
WORKDIR /app/backend
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    DIRECT_URL="postgresql://build:build@localhost:5432/build" \
    npm run build

# ============================================
# Stage 4: Production
# ============================================
FROM node:20-alpine AS production

WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Copy workspace runtime files preserving hoisted node_modules + @randomvibz/shared link
COPY --from=builder --chown=nodejs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/shared/dist ./shared/dist
COPY --from=builder --chown=nodejs:nodejs /app/shared/package.json ./shared/package.json
COPY --from=builder --chown=nodejs:nodejs /app/backend/dist ./backend/dist
COPY --from=builder --chown=nodejs:nodejs /app/backend/package.json ./backend/package.json
COPY --from=builder --chown=nodejs:nodejs /app/backend/prisma ./backend/prisma

WORKDIR /app/backend
USER nodejs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Start with dumb-init for proper signal handling
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]