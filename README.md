# RandomVibz (`randomvibz.com`)

Global random one-to-one video calling and real-time text chat platform built with React, Fastify, PostgreSQL (Prisma), Redis, WebSockets, and WebRTC.

## Architecture & Core Features

- **Design System**: Light Cement Grey (`#E5E5E3`), Warm Cream (`#F4F1EB`), Pure White (`#FFFFFF`), and Soft Royal Lavender (`#8B75D7`) 3D glassmorphism across all pages (`desktop`, `tablet`, `Android Chrome`, `iPhone Safari`), with lazy Three.js glass accents limited strictly to Landing & Matching screens.
- **Google-Only Authentication & 18+ Onboarding**: Google Identity Services OAuth verification (`/api/auth/google`), duplicate account linking protection, refresh token rotation, HttpOnly cookies, short-lived WebSocket tickets, and strict 18+ age verification (`/api/auth/onboarding`).
- **Mode-Isolated Random Matching**: Strictly separated Video and Text matching queues in Redis (`queue:video:pool` / `queue:text:pool`) with atomic dequeue of both matched peers, bidirectional block checks, anti-rematch recent-partner filtering, instant `Next`, and optional verified Girls-Only matching entitlement.
- **WebRTC Video & Isolated Text Chat**: Native `RTCPeerConnection` with backend STUN/TURN credentials (`/api/webrtc/turn`), explicit initiator offer coordination (zero glare), ICE restart recovery, device selection, mute/camera toggles, isolated real-time text chat, and permanent exclusion of screen sharing, file sharing, and website screenshot tools.
- **Single Membership Plan & Payments**: Configurable `RandomVibz Plus` plan via Stripe (global USD) and optional Razorpay (INR), strictly verified on the backend (`/api/payments/verify` + signed webhooks) alongside Subscription Management (`/subscription`) and Admin Console (`/admin`).

## Project Structure

```
RandomVibzmain/
├── frontend/          # React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Three.js
├── backend/           # Node.js 20 ESM, Fastify 4, Prisma ORM, Redis Pub/Sub, ws, Stripe, Razorpay
├── shared/            # @randomvibz/shared TypeScript types & Zod schemas
├── scripts/           # Local dev Postgres (PGlite) + Redis TCP runner
├── infra/             # Google Cloud Terraform configuration
└── cloudbuild.*.yaml  # Cloud Build CI/CD pipelines
```

## Quick Start

### 1. Install Dependencies & Build

```bash
npm install
npm run db:generate
npm run build
```

### 2. Run With Local PostgreSQL & Redis (or Docker)

Using Docker Compose:
```bash
docker compose -f docker-compose.dev.yml up -d
cd backend && npx prisma migrate deploy
npm run dev
```

Or without Docker installed locally (uses local PGlite PostgreSQL + RESP2 Redis TCP servers):
```bash
# Terminal 1: Start local Postgres (:5432) & Redis (:6379)
npm run dev:local-infra

# Terminal 2: Start Backend (:3000) & Frontend (:5173)
npm run dev
```

## Required Environment Variables

### Backend (`backend/.env`)

```env
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/randomvibz?sslmode=disable&pgbouncer=true&connection_limit=1
REDIS_URL=redis://127.0.0.1:6379

JWT_SECRET=your-super-secret-jwt-key-min-32-chars
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Google OAuth (required for live Continue with Google sign-in)
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Payment Gateways (optional in dev; required for live checkouts)
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...

# WebRTC STUN / TURN
TURN_URLS=stun:stun.l.google.com:19302
TURN_CREDENTIAL=turn-hmac-secret

FRONTEND_URL=http://localhost:5173
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW=1 minute
LOG_LEVEL=info
```

## Verification & Testing

```bash
# Static checks & production build
npm run lint
npm run build

# Workspace unit tests (frontend, backend, shared)
npm run test

# Live full-stack E2E integration tests (real PostgreSQL, TCP Redis, Fastify & WebSockets)
npm run test:e2e
```

## Staging & GCP Deployment (`infra/`)

Terraform definitions in `infra/main.tf` configure Cloud Run v2, Cloud SQL Postgres, Memorystore Redis, Secret Manager, `coturn` (`use-auth-secret`), and HTTPS Global Load Balancer routing for `randomvibz.com`. Review variables in `infra/environments/staging/terraform.tfvars` and `infra/environments/prod/terraform.tfvars` before running `terraform plan` / `apply`.
