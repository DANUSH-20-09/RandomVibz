# Random Vibz - Architecture Decision Document

## Project Overview
- **Name**: Random Vibz
- **Domain**: randomvibz.com
- **Platform**: Responsive website (no mobile apps)
- **Target**: Global, 18+ users
- **Core Features**: Random 1:1 text chat, Random 1:1 video chat

---

## Technology Stack

### Frontend
- **Framework**: React 18 + TypeScript
- **Build Tool**: Vite
- **Styling**: Tailwind CSS (dark navy/black + purple/pink neon)
- **State Management**: Zustand + React Query (TanStack Query)
- **Real-time**: Native WebSocket API
- **WebRTC**: simple-peer or custom implementation
- **Routing**: React Router v6

### Backend
- **Runtime**: Node.js 20 (LTS)
- **Framework**: Fastify (high performance, TypeScript support)
- **Language**: TypeScript
- **Database ORM**: Prisma
- **Database**: PostgreSQL (Cloud SQL)
- **Cache/PubSub**: Redis (Cloud Memorystore)
- **Auth**: JWT (access + refresh tokens) + bcrypt + Google OAuth 2.0
- **WebSocket**: ws library with custom signaling protocol
- **Validation**: Zod

### Infrastructure
- **Containerization**: Docker (multi-stage builds)
- **Registry**: Google Artifact Registry
- **Compute**: Cloud Run (2 services: frontend, backend)
- **Database**: Cloud SQL PostgreSQL
- **Cache**: Cloud Memorystore Redis
- **Storage**: Cloud Storage (profile images)
- **Secrets**: Secret Manager
- **CI/CD**: Cloud Build (GitHub trigger)
- **IaC**: Terraform (in `infra/`)
- **Load Balancing**: Cloud Load Balancing + Cloud CDN
- **Monitoring**: Cloud Logging + Cloud Monitoring
- **TURN/STUN**: coturn on GKE Autopilot (separate from Cloud Run)

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        INTERNET USERS                            │
└─────────────────────────────┬───────────────────────────────────┘
                              │ HTTPS/WSS
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              CLOUD LOAD BALANCER + CLOUD CDN                     │
│              (HTTPS termination, static assets)                  │
└─────────────────────────────┬───────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│  FRONTEND       │ │  BACKEND API    │ │  WEBSOCKET      │
│  (Cloud Run)    │ │  (Cloud Run)    │ │  (Cloud Run)    │
│  React + Vite   │ │  Fastify + TS   │ │  ws + Signaling │
└─────────────────┘ └────────┬────────┘ └────────┬────────┘
                             │                   │
                    ┌────────┴────────┐   ┌──────┴──────┐
                    ▼                 ▼   ▼             ▼
            ┌───────────────┐ ┌───────────────┐ ┌───────────────┐
            │  Cloud SQL    │ │  Memorystore  │ │   Cloud       │
            │  (PostgreSQL) │ │  (Redis)      │ │   Storage     │
            └───────────────┘ └───────────────┘ └───────────────┘
                                                         
                              ┌─────────────────────────────┐
                              │      WEBRTC MEDIA PATH       │
                              │  (Separate from HTTP path)   │
                              │                              │
                              │  Browser ◀──SRTP──▶ Browser  │
                              │       ▲           ▲          │
                              │       │    coturn  │          │
                              │       │  (GKE      │          │
                              │       │  Autopilot)│          │
                              │       └────────────┘          │
                              └─────────────────────────────┘
```

---

## Database Schema (Prisma)

```prisma
// Core models - see prisma/schema.prisma for full definition

model User {
  id            String    @id @default(cuid())
  email         String    @unique
  username      String    @unique
  passwordHash  String?
  googleId      String?   @unique
  dateOfBirth   DateTime
  isAdult       Boolean   @default(false)
  country       String?
  language      String    @default("en")
  avatarUrl     String?
  status        UserStatus @default(OFFLINE)
  isActive      Boolean   @default(true)
  isSuspended   Boolean   @default(false)
  suspendedAt   DateTime?
  suspendedReason String?
  role          UserRole  @default(USER)
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  
  // Relations
  textSessions    TextSession[]     @relation("TextSessionUser1")
  textSessions2   TextSession[]     @relation("TextSessionUser2")
  videoSessions   VideoSession[]    @relation("VideoSessionUser1")
  videoSessions2  VideoSession[]    @relation("VideoSessionUser2")
  blocks          Block[]           @relation("Blocker")
  blockedBy       Block[]           @relation("Blocked")
  reports         Report[]          @relation("Reporter")
  reportedReports Report[]          @relation("Reported")
  devices         Device[]
  refreshTokens   RefreshToken[]
}

model TextSession {
  id        String   @id @default(cuid())
  user1Id   String
  user2Id   String
  status    SessionStatus @default(ACTIVE)
  startedAt DateTime @default(now())
  endedAt   DateTime?
  
  user1     User     @relation("TextSessionUser1", fields: [user1Id], references: [id])
  user2     User     @relation("TextSessionUser2", fields: [user2Id], references: [id])
  messages  TextMessage[]
}

model TextMessage {
  id        String   @id @default(cuid())
  sessionId String
  senderId  String
  content   String
  createdAt DateTime @default(now())
  
  session   TextSession @relation(fields: [sessionId], references: [id])
  sender    User        @relation(fields: [senderId], references: [id])
}

model VideoSession {
  id          String       @id @default(cuid())
  user1Id     String
  user2Id     String
  status      SessionStatus @default(CONNECTING)
  startedAt   DateTime     @default(now())
  connectedAt DateTime?
  endedAt     DateTime?
  duration    Int?         // seconds
  
  user1       User         @relation("VideoSessionUser1", fields: [user1Id], references: [id])
  user2       User         @relation("VideoSessionUser2", fields: [user2Id], references: [id])
  signals     VideoSignal[]
}

model VideoSignal {
  id        String   @id @default(cuid())
  sessionId String
  fromUserId String
  type      SignalType // OFFER, ANSWER, ICE_CANDIDATE, END
  payload   Json
  createdAt DateTime @default(now())
  
  session   VideoSession @relation(fields: [sessionId], references: [id])
}

model Block {
  id        String   @id @default(cuid())
  blockerId String
  blockedId String
  createdAt DateTime @default(now())
  
  blocker   User     @relation("Blocker", fields: [blockerId], references: [id])
  blocked   User     @relation("Blocked", fields: [blockedId], references: [id])
  
  @@unique([blockerId, blockedId])
}

model Report {
  id          String       @id @default(cuid())
  reporterId  String
  reportedId  String
  reason      ReportReason
  description String?
  status      ReportStatus @default(PENDING)
  createdAt   DateTime     @default(now())
  resolvedAt  DateTime?
  resolvedBy  String?
  
  reporter    User         @relation("Reporter", fields: [reporterId], references: [id])
  reported    User         @relation("Reported", fields: [reportedId], references: [id])
}

model Device {
  id        String   @id @default(cuid())
  userId    String
  token     String   @unique // FCM/APNS token
  platform  String
  createdAt DateTime @default(now())
  
  user      User     @relation(fields: [userId], references: [id])
}

model RefreshToken {
  id        String   @id @default(cuid())
  userId    String
  token     String   @unique
  expiresAt DateTime
  createdAt DateTime @default(now())
  
  user      User     @relation(fields: [userId], references: [id])
}

// Enums
enum UserStatus { ONLINE, OFFLINE, IN_TEXT_CHAT, IN_VIDEO_CHAT }
enum UserRole { USER, MODERATOR, ADMIN }
enum SessionStatus { CONNECTING, ACTIVE, ENDED, FAILED }
enum SignalType { OFFER, ANSWER, ICE_CANDIDATE, END }
enum ReportReason { INAPPROPRIATE_BEHAVIOR, SPAM, FAKE_PROFILE, UNDERAGE, HARASSMENT, NUDITY, VIOLENCE, OTHER }
enum ReportStatus { PENDING, REVIEWED, RESOLVED, DISMISSED }
```

---

## WebRTC Signaling Protocol

### WebSocket Message Types (Client ↔ Server)

```typescript
// Client → Server
type ClientMessage =
  | { type: 'JOIN_TEXT_QUEUE'; preferences: MatchPreferences }
  | { type: 'JOIN_VIDEO_QUEUE'; preferences: MatchPreferences }
  | { type: 'LEAVE_QUEUE' }
  | { type: 'TEXT_MESSAGE'; sessionId: string; content: string }
  | { type: 'NEXT_USER'; sessionId: string }
  | { type: 'END_SESSION'; sessionId: string }
  | { type: 'VIDEO_SIGNAL'; sessionId: string; signal: VideoSignal }
  | { type: 'REPORT_USER'; targetId: string; reason: ReportReason; description?: string }
  | { type: 'BLOCK_USER'; targetId: string }
  | { type: 'HEARTBEAT' }

// Server → Client
type ServerMessage =
  | { type: 'QUEUE_JOINED'; queueType: 'text' | 'video' }
  | { type: 'MATCH_FOUND'; sessionId: string; partner: UserProfile; isVideo: boolean }
  | { type: 'TEXT_MESSAGE'; sessionId: string; message: TextMessage }
  | { type: 'PARTNER_DISCONNECTED'; sessionId: string }
  | { type: 'SESSION_ENDED'; sessionId: string }
  | { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: VideoSignal }
  | { type: 'ERROR'; code: string; message: string }
  | { type: 'USER_BLOCKED'; userId: string }
  | { type: 'USER_REPORTED'; reportId: string }
  | { type: 'HEARTBEAT_ACK' }

interface MatchPreferences {
  country?: string;
  language?: string;
}

interface VideoSignal {
  type: 'offer' | 'answer' | 'ice-candidate' | 'end';
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit;
}
```

---

## Matching Engine Algorithm

### Requirements
1. **Fair queue** - FIFO within preference buckets
2. **No duplicate assignments** - One active session per user
3. **Preference matching** - Country → Language → Random
4. **Block enforcement** - Never match blocked users
5. **Race condition prevention** - Atomic queue operations via Redis

### Implementation (Redis-based)

```typescript
// Queue keys in Redis
// text:queue:{country}:{language} → Sorted Set (score = timestamp)
// video:queue:{country}:{language} → Sorted Set (score = timestamp)
// user:active:{userId} → String (sessionId or 'none')

async function findMatch(userId: string, prefs: MatchPreferences, isVideo: boolean): Promise<Match | null> {
  const queueType = isVideo ? 'video' : 'text';
  
  // Build preference priority list
  const priorities = [
    { country: prefs.country, language: prefs.language },
    { country: prefs.country, language: '*' },
    { country: '*', language: prefs.language },
    { country: '*', language: '*' }
  ];
  
  for (const pref of priorities) {
    const queueKey = `${queueType}:queue:${pref.country}:${pref.language}`;
    const blockedKey = `user:blocked:${userId}`; // Set of blocked user IDs
    
    // Atomic: pop candidate not in blocked set
    const candidate = await redis.zpopminWithFilter(queueKey, (member) => 
      !blockedKey.has(member)
    );
    
    if (candidate) {
      // Verify candidate still available
      const active = await redis.get(`user:active:${candidate.id}`);
      if (!active || active === 'none') {
        return { partnerId: candidate.id, preferences: pref };
      }
      // Candidate became busy, continue to next
    }
  }
  return null; // No match found
}
```

---

## Security Checklist

- [ ] HTTPS everywhere (Cloud Load Balancer managed certs)
- [ ] Secure JWT (HttpOnly, Secure, SameSite=Strict cookies)
- [ ] Refresh token rotation + reuse detection
- [ ] Password hashing: bcrypt (cost 12)
- [ ] Rate limiting: API (100/min), Auth (10/min), WebSocket (50/min)
- [ ] Input validation: Zod schemas on all endpoints
- [ ] XSS protection: CSP headers, React auto-escaping
- [ ] CSRF protection: SameSite cookies + CSRF tokens for forms
- [ ] SQL injection: Prisma parameterized queries
- [ ] Secret Manager: All credentials (DB, JWT secret, OAuth, TURN)
- [ ] Least privilege IAM: Service accounts per service
- [ ] WebSocket: WSS only, origin validation
- [ ] TURN: Ephemeral credentials (username/password per session)
- [ ] 18+ verification: DOB check + optional ID verification later
- [ ] Content moderation: Report/block system + admin dashboard

---

## Cost Management

### Budget Alerts (Configure in Cloud Billing)
- **Warning**: 50% of monthly budget
- **Critical**: 80% of monthly budget
- **Hard limit**: 100% (requires manual intervention)

### Autoscaling Limits (Cloud Run)
- **Frontend**: Min 1, Max 50 instances
- **Backend API**: Min 2, Max 100 instances
- **WebSocket**: Min 2, Max 50 instances (connection-heavy)

### TURN Cost Control
- Monitor bandwidth daily
- Set Cloud Monitoring alert on egress > $100/day
- Consider geographic routing for TURN servers

---

## Deployment Environments

| Environment | Domain | Purpose |
|-------------|--------|---------|
| **Development** | dev.randomvibz.com | Feature branches, integration testing |
| **Staging** | staging.randomvibz.com | Pre-production, QA, load testing |
| **Production** | randomvibz.com | Live users |

Each environment has isolated:
- Cloud Run services
- Cloud SQL instances
- Redis instances
- Cloud Storage buckets
- Secret Manager secrets

---

## Rollback Procedure

1. **Cloud Run**: `gcloud run services update-traffic --to-revisions=REVISION=100`
2. **Database**: Run down migration (Prisma migrate down)
3. **Frontend**: Same as Cloud Run (static assets on CDN)
4. **DNS**: No change needed (Load Balancer handles routing)

---

## Future Premium Architecture (Phase 11)

Modular feature flags system:
```typescript
interface PremiumFeatures {
  girlsOnlyMatching: boolean;
  hdVideo: boolean;
  premiumProfile: boolean;
  customThemes: boolean;
}

// Checked at matching time, profile render time, video quality negotiation
// Stored in User model, evaluated by feature flag service
```

---

## Next Steps

1. ✅ Architecture documented
2. 🔄 Initialize monorepo with package.json files
3. 🔄 Create Docker configs
4. 🔄 Create Prisma schema
5. 🔄 Set up Terraform for GCP resources
6. → Phase 3: Frontend homepage + Auth + Profiles