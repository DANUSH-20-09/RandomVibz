# Random Vibz

Global random one-to-one text and video chat website.

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Start development servers
npm run dev
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- WebSocket: ws://localhost:3000/ws

## 🏗️ Project Structure

```
randomvibz/
├── frontend/          # React + TypeScript + Vite + Tailwind
├── backend/           # Node.js + Fastify + TypeScript + Prisma
├── shared/            # Shared types, schemas, utilities
├── infra/             # Terraform for GCP infrastructure
├── docs/              # Architecture, deployment guides
└── cloudbuild.*.yaml  # CI/CD configurations
```

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Zustand, TanStack Query |
| Backend | Node.js 20, Fastify, TypeScript, Prisma ORM |
| Database | PostgreSQL (Cloud SQL) |
| Cache | Redis (Memorystore) |
| Real-time | WebSocket (ws), WebRTC |
| Auth | JWT + bcrypt + Google OAuth 2.0 |
| Deploy | Docker, Cloud Run, Cloud Build, Terraform |
| Media | WebRTC + coturn (TURN/STUN) |

## ✨ Features

- **Random Text Chat** - Instant anonymous messaging
- **Random Video Chat** - WebRTC peer-to-peer video calls
- **Country/Language Preferences** - Filter matches by location
- **Safety Tools** - Report, block, skip/next
- **18+ Verification** - Age gate at registration
- **Admin Dashboard** - Moderation, analytics, user management
- **Responsive Design** - Dark theme with neon accents
- **Global Scale** - Cloud Run autoscaling, Cloud CDN

## 📦 Development

### Prerequisites

- Node.js 20+
- Docker & Docker Compose
- PostgreSQL (or use Docker)
- Redis (or use Docker)

### Local Development with Docker

```bash
# Start all services
docker-compose -f docker-compose.dev.yml up -d

# Run migrations
cd backend && npx prisma migrate dev

# Seed database (optional)
npm run db:seed
```

### Manual Setup

```bash
# 1. Start PostgreSQL & Redis
docker run -d --name postgres -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:15
docker run -d --name redis -p 6379:6379 redis:7

# 2. Configure environment
cp backend/.env.example backend/.env
# Edit backend/.env with your credentials

# 3. Install & build
npm install
npm run db:generate
npm run db:push

# 4. Start dev servers
npm run dev
```

## 🚀 Deployment

See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for full production deployment guide.

### Quick Deploy to GCP

```bash
# 1. Set up project
export PROJECT_ID="your-project"
gcloud config set project $PROJECT_ID

# 2. Deploy infrastructure
cd infra
terraform init
terraform apply -var-file="environments/prod/terraform.tfvars"

# 3. Push to GitHub (triggers Cloud Build)
git push origin main
```

## 🔐 Environment Variables

### Backend (`.env`)

```env
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

DATABASE_URL=postgresql://user:pass@localhost:5432/randomvibz
REDIS_URL=redis://localhost:6379

JWT_SECRET=your-super-secret-jwt-key-min-32-chars
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

GCS_BUCKET=your-bucket
GCS_PROJECT_ID=your-project

TURN_URLS=stun:stun.l.google.com:19302
TURN_USERNAME=turnuser
TURN_CREDENTIAL=turnpass

FRONTEND_URL=http://localhost:5173

RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW=1 minute

LOG_LEVEL=debug
```

### Frontend (`.env`)

```env
VITE_API_URL=http://localhost:3000
VITE_WS_URL=ws://localhost:3000
```

## 📚 Documentation

- [Architecture](docs/ARCHITECTURE.md) - System design, database schema, WebRTC signaling
- [Deployment](docs/DEPLOYMENT.md) - Production deployment guide
- [Security](docs/SECURITY.md) - Security checklist and practices

## 🧪 Testing

```bash
# Run all tests
npm test

# Frontend tests
cd frontend && npm test

# Backend tests
cd backend && npm test
```

## 📄 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## 📞 Support

- Email: support@randomvibz.com
- Safety: safety@randomvibz.com
- Security: security@randomvibz.com

---

Built with ❤️ for global connections