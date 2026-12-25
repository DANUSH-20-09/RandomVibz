// Stage 11 Full-Stack Live E2E Integration Verification
// Boots real PostgreSQL (PGlite wire server), real RESP2 TCP Redis, and the real Fastify backend,
// then runs real HTTP + concurrent multi-user WebSocket tests across auth, matching, text chat,
// WebRTC signaling, block/report, membership/payment signature security, and admin controls.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import { WebSocket } from 'ws';
import { PrismaClient } from '@prisma/client';
import { startLocalInfra } from '../../scripts/local-preview-infra.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const PG_PORT = 55432;
const REDIS_PORT = 56379;
const API_PORT = 3399;
const BASE_URL = `http://127.0.0.1:${API_PORT}`;
const WS_URL = `ws://127.0.0.1:${API_PORT}/ws`;
const JWT_SECRET = 'stage11-integration-secret-key-min-32-chars!!';

function connectWs(token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
    const messages = [];
    const waiters = [];

    ws.on('message', (buf) => {
      const msg = JSON.parse(buf.toString());
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i];
        if (w.predicate(msg)) {
          waiters.splice(i, 1);
          clearTimeout(w.timer);
          w.resolve(msg);
        }
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        messages,
        waitFor: (predicate, timeoutMs = 4000) => {
          const existing = messages.find(predicate);
          if (existing) return Promise.resolve(existing);
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              rej(new Error(`Timed out waiting for WS message. Seen: ${JSON.stringify(messages)}`));
            }, timeoutMs);
            waiters.push({ predicate, resolve: res, timer });
          });
        },
        sendJson: (obj) => ws.send(JSON.stringify(obj)),
        close: () =>
          new Promise((res) => {
            if (ws.readyState === WebSocket.CLOSED) return res();
            ws.once('close', res);
            ws.close();
          }),
      });
    });

    ws.once('error', reject);
  });
}

async function waitForServerHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // Wait for boot
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Backend server did not become healthy in time');
}

const infra = await startLocalInfra({ pgPort: PG_PORT, redisPort: REDIS_PORT });
const dbUrl = `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/postgres?sslmode=disable&pgbouncer=true&connection_limit=1`;
const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

const serverProc = spawn('node', ['backend/dist/index.js'], {
  cwd: ROOT_DIR,
  env: {
    ...process.env,
    NODE_ENV: 'development',
    PORT: String(API_PORT),
    HOST: '127.0.0.1',
    DATABASE_URL: dbUrl,
    REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}`,
    JWT_SECRET,
    FRONTEND_URL: 'http://localhost:5174',
    RAZORPAY_KEY_ID: 'rzp_test_stage11',
    RAZORPAY_KEY_SECRET: 'rzp_secret_stage11',
    TURN_URLS: 'turn:turn.randomvibz.com:3478?transport=udp',
    TURN_CREDENTIAL: 'turn_hmac_secret',
    LOG_LEVEL: 'error',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

serverProc.stdout.on('data', (d) => process.stderr.write(`[server:out] ${d}`));
serverProc.stderr.on('data', (d) => process.stderr.write(`[server:err] ${d}`));

try {
  await waitForServerHealth();
  console.log('1/8 Live server + PostgreSQL + Redis booted cleanly');

  // 1. Security & auth baseline
  const unauthMe = await fetch(`${BASE_URL}/api/auth/me`);
  assert.equal(unauthMe.status, 401);

  const registerDisabled = await fetch(`${BASE_URL}/api/auth/register`, { method: 'POST' });
  assert.equal(registerDisabled.status, 404);

  const loginDisabled = await fetch(`${BASE_URL}/api/auth/login`, { method: 'POST' });
  assert.equal(loginDisabled.status, 404);

  await new Promise((resolve) => {
    const wsNoAuth = new WebSocket(WS_URL);
    wsNoAuth.once('close', (code) => {
      assert.equal(code, 4001);
      resolve();
    });
  });
  console.log('2/8 Unauthorized REST/WS rejection & Google-only passwordless enforcement passed');

  // 2. Seed 3 Google users + 1 Admin user in Postgres
  const [userA, userB, userC, adminUser] = await Promise.all([
    prisma.user.create({
      data: {
        email: 'usera@gmail.com',
        username: 'user_alpha',
        displayName: 'Alpha',
        googleId: 'g_alpha',
        isAdult: false,
        onboardingCompleted: false,
        language: 'en',
        country: 'IN',
      },
    }),
    prisma.user.create({
      data: {
        email: 'userb@gmail.com',
        username: 'user_beta',
        displayName: 'Beta',
        googleId: 'g_beta',
        dateOfBirth: new Date('1998-06-15'),
        isAdult: true,
        onboardingCompleted: true,
        termsAcceptedAt: new Date(),
        language: 'en',
        country: 'US',
      },
    }),
    prisma.user.create({
      data: {
        email: 'userc@gmail.com',
        username: 'user_gamma',
        displayName: 'Gamma',
        googleId: 'g_gamma',
        dateOfBirth: new Date('1996-03-10'),
        isAdult: true,
        onboardingCompleted: true,
        termsAcceptedAt: new Date(),
        language: 'en',
        country: 'GB',
      },
    }),
    prisma.user.create({
      data: {
        email: 'admin@randomvibz.com',
        username: 'admin_rv',
        displayName: 'Admin',
        googleId: 'g_admin',
        dateOfBirth: new Date('1990-01-01'),
        isAdult: true,
        onboardingCompleted: true,
        termsAcceptedAt: new Date(),
        role: 'ADMIN',
      },
    }),
  ]);

  const signToken = (u) =>
    jwt.sign({ sub: u.id, email: u.email, username: u.username, role: u.role }, JWT_SECRET, {
      expiresIn: '15m',
    });

  const tokenA = signToken(userA);
  const tokenB = signToken(userB);
  const tokenC = signToken(userC);
  const tokenAdmin = signToken(adminUser);

  // 3. Test 18+ Onboarding gate (reject <18, accept >=18)
  const chatBlockedBeforeOnboarding = await fetch(`${BASE_URL}/api/webrtc/turn`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(chatBlockedBeforeOnboarding.status, 403);

  const underageAttempt = await fetch(`${BASE_URL}/api/auth/onboarding`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      dateOfBirth: '2012-01-01',
      acceptTerms: true,
      language: 'en',
    }),
  });
  assert.equal(underageAttempt.status, 403);

  const adultSuccess = await fetch(`${BASE_URL}/api/auth/onboarding`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      dateOfBirth: '1999-05-10',
      acceptTerms: true,
      displayName: 'Alpha Verified',
      country: 'IN',
      language: 'en',
      gender: 'FEMALE',
    }),
  });
  assert.equal(adultSuccess.status, 200);
  const adultJson = await adultSuccess.json();
  assert.equal(adultJson.data.user.isAdult, true);
  assert.equal(adultJson.data.user.onboardingCompleted, true);
  console.log('3/8 18+ onboarding gate & minor blocking verified against Postgres');

  // 4. Test Profile, Contact persistence & Non-Admin RBAC
  const contactRes = await fetch(`${BASE_URL}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Alpha',
      email: 'usera@gmail.com',
      subject: 'Feedback',
      message: 'Testing real contact submission persistence in PostgreSQL.',
    }),
  });
  assert.equal(contactRes.status, 200);

  const adminDenied = await fetch(`${BASE_URL}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal(adminDenied.status, 403);
  console.log('4/8 Contact persistence & Admin RBAC enforcement verified');

  // 5. Mode Separation Test: Video queue user must NOT match Text queue user
  const wsA = await connectWs(tokenA);
  const wsB = await connectWs(tokenB);

  wsA.sendJson({ type: 'JOIN_VIDEO_QUEUE', preferences: { language: 'en' }, vision: { faceVisible: true, estimatedGender: 'unknown', confidence: 0 } });
  await wsA.waitFor((m) => m.type === 'QUEUE_JOINED' && m.queueType === 'video');

  wsB.sendJson({ type: 'JOIN_TEXT_QUEUE', preferences: { language: 'en' } });
  await wsB.waitFor((m) => m.type === 'QUEUE_JOINED' && m.queueType === 'text');

  await new Promise((r) => setTimeout(r, 200));
  assert.equal(wsA.messages.some((m) => m.type === 'MATCH_FOUND'), false);
  assert.equal(wsB.messages.some((m) => m.type === 'MATCH_FOUND'), false);

  wsA.sendJson({ type: 'LEAVE_QUEUE' });
  await wsA.waitFor((m) => m.type === 'SESSION_ENDED');
  console.log('5/8 Strict Video vs Text queue mode separation passed');

  // 6. Real Text Chat, Delivery, Next Re-queue, Anti-Rematch, and Bidirectional Block
  wsA.sendJson({ type: 'JOIN_TEXT_QUEUE', preferences: { language: 'en' } });
  const [matchA1, matchB1] = await Promise.all([
    wsA.waitFor((m) => m.type === 'MATCH_FOUND' && !m.isVideo),
    wsB.waitFor((m) => m.type === 'MATCH_FOUND' && !m.isVideo),
  ]);
  assert.equal(matchA1.sessionId, matchB1.sessionId);
  assert.equal(matchA1.partner.id, userB.id);
  assert.equal(matchB1.partner.id, userA.id);

  wsA.sendJson({ type: 'TEXT_MESSAGE', sessionId: matchA1.sessionId, content: 'Hello from Alpha!' });
  const receivedByB = await wsB.waitFor(
    (m) => m.type === 'TEXT_MESSAGE' && m.message.content === 'Hello from Alpha!'
  );
  assert.equal(receivedByB.sessionId, matchB1.sessionId);

  // User C enters text queue; User A clicks Next -> must disconnect B and match C (anti-rematch skips B)
  const wsC = await connectWs(tokenC);
  wsC.sendJson({ type: 'JOIN_TEXT_QUEUE', preferences: { language: 'en' } });
  await wsC.waitFor((m) => m.type === 'QUEUE_JOINED');

  wsA.sendJson({ type: 'NEXT_USER', sessionId: matchA1.sessionId });
  await wsB.waitFor((m) => m.type === 'PARTNER_DISCONNECTED' && m.sessionId === matchA1.sessionId);

  const matchA2 = await wsA.waitFor(
    (m) => m.type === 'MATCH_FOUND' && m.sessionId !== matchA1.sessionId
  );
  assert.equal(matchA2.partner.id, userC.id);

  // Block C -> C disconnects & DB block prevents future matching
  wsA.sendJson({ type: 'BLOCK_USER', targetId: userC.id });
  await wsA.waitFor((m) => m.type === 'USER_BLOCKED' && m.userId === userC.id);
  await wsC.waitFor((m) => m.type === 'PARTNER_DISCONNECTED' && m.sessionId === matchA2.sessionId);

  wsC.sendJson({ type: 'JOIN_TEXT_QUEUE', preferences: { language: 'en' } });
  wsA.sendJson({ type: 'JOIN_TEXT_QUEUE', preferences: { language: 'en' } });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(
    wsA.messages.filter((m) => m.type === 'MATCH_FOUND' && m.partner.id === userC.id).length,
    1
  );
  wsA.sendJson({ type: 'LEAVE_QUEUE' });
  wsC.sendJson({ type: 'LEAVE_QUEUE' });
  await wsC.close();
  console.log('6/8 Real-time text chat, Next, anti-rematch, and bidirectional block verified');

  // 7. Real 2-User Video Calling Signaling (Initiator -> Offer -> Answer -> ICE -> End)
  wsA.sendJson({ type: 'JOIN_VIDEO_QUEUE', preferences: { language: 'en' }, vision: { faceVisible: true, estimatedGender: 'unknown', confidence: 0 } });
  wsB.sendJson({ type: 'JOIN_VIDEO_QUEUE', preferences: { language: 'en' }, vision: { faceVisible: true, estimatedGender: 'unknown', confidence: 0 } });

  const [vMatchA, vMatchB] = await Promise.all([
    wsA.waitFor((m) => m.type === 'MATCH_FOUND' && m.isVideo),
    wsB.waitFor((m) => m.type === 'MATCH_FOUND' && m.isVideo),
  ]);
  assert.equal(vMatchA.sessionId, vMatchB.sessionId);
  assert.notEqual(vMatchA.isInitiator, vMatchB.isInitiator);

  wsB.sendJson({
    type: 'VIDEO_SIGNAL',
    sessionId: vMatchB.sessionId,
    signal: { type: 'offer', payload: { type: 'offer', sdp: 'v=0 mock-offer' } },
  });
  await wsA.waitFor((m) => m.type === 'VIDEO_SIGNAL' && m.signal.type === 'offer');

  wsA.sendJson({
    type: 'VIDEO_SIGNAL',
    sessionId: vMatchA.sessionId,
    signal: { type: 'answer', payload: { type: 'answer', sdp: 'v=0 mock-answer' } },
  });
  await wsB.waitFor((m) => m.type === 'VIDEO_SIGNAL' && m.signal.type === 'answer');

  // Side-by-side transient text message during an active video session
  wsA.sendJson({
    type: 'TEXT_MESSAGE',
    sessionId: vMatchA.sessionId,
    content: 'Can you hear me on cam?',
  });
  const videoTextByB = await wsB.waitFor(
    (m) => m.type === 'TEXT_MESSAGE' && m.message.content === 'Can you hear me on cam?'
  );
  assert.equal(videoTextByB.sessionId, vMatchB.sessionId);

  wsA.sendJson({ type: 'END_SESSION', sessionId: vMatchA.sessionId });
  await wsB.waitFor((m) => m.type === 'SESSION_ENDED' && m.sessionId === vMatchA.sessionId);
  await Promise.all([wsA.close(), wsB.close()]);
  console.log('7/9 Two-user WebRTC SDP signaling, side-by-side chat & teardown verified');

  // 8. Membership Payment Verification (Tampered rejected, Signed accepted) & Admin Controls
  const badSigRes = await fetch(`${BASE_URL}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      provider: 'RAZORPAY',
      orderId: 'order_123',
      paymentId: 'pay_123',
      signature: 'bad_signature_123456',
    }),
  });
  assert.equal(badSigRes.status, 400);

  // Create real pending order row in DB matching Razorpay verify check, then sign with server secret
  await prisma.paymentTransaction.create({
    data: {
      userId: userA.id,
      provider: 'RAZORPAY',
      providerSessionId: 'order_stage11',
      amountCents: 79900,
      currency: 'INR',
      status: 'PENDING',
    },
  });

  const validSig = crypto
    .createHmac('sha256', 'rzp_secret_stage11')
    .update('order_stage11|pay_stage11')
    .digest('hex');

  const okVerify = await fetch(`${BASE_URL}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      provider: 'RAZORPAY',
      orderId: 'order_stage11',
      paymentId: 'pay_stage11',
      signature: validSig,
    }),
  });
  assert.equal(okVerify.status, 200);
  const memJson = await okVerify.json();
  assert.equal(memJson.data.isActive, true);
  assert.equal(memJson.data.entitlements.girlsOnlyMatching, true);

  // Admin stats & dynamic pricing update
  const adminStatsRes = await fetch(`${BASE_URL}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${tokenAdmin}` },
  });
  assert.equal(adminStatsRes.status, 200);
  const statsJson = await adminStatsRes.json();
  assert.equal(statsJson.data.totalUsers, 4);
  assert.equal(statsJson.data.activeMemberships, 1);

  const patchPrice = await fetch(`${BASE_URL}/api/admin/membership-config`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
    body: JSON.stringify({ priceCentsUsd: 1299 }),
  });
  assert.equal(patchPrice.status, 200);
  const planCheck = await fetch(`${BASE_URL}/api/membership/plans`).then((r) => r.json());
  assert.equal(planCheck.data.plan.priceCentsUsd, 1299);
  console.log('8/9 Membership payment signature verification & Admin operations verified');

  // 9. Instant 18+ Guest Auth, Honest Online Metrics & Interest Tag Matching
  const invalidGuestRes = await fetch(`${BASE_URL}/api/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmAdult: false, acceptTerms: true, language: 'te' }),
  });
  assert.equal(invalidGuestRes.status, 400);

  const [guest1Res, guest2Res] = await Promise.all([
    fetch(`${BASE_URL}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmAdult: true, acceptTerms: true, language: 'te' }),
    }),
    fetch(`${BASE_URL}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmAdult: true, acceptTerms: true, language: 'te' }),
    }),
  ]);
  assert.equal(guest1Res.status, 200);
  assert.equal(guest2Res.status, 200);
  const g1Data = await guest1Res.json();
  const g2Data = await guest2Res.json();
  assert.equal(g1Data.data.user.isAdult, true);
  assert.ok(g1Data.data.wsToken);

  const wsG1 = await connectWs(g1Data.data.wsToken);
  const wsG2 = await connectWs(g2Data.data.wsToken);
  await Promise.all([
    wsG1.waitFor((m) => m.type === 'HEARTBEAT_ACK'),
    wsG2.waitFor((m) => m.type === 'HEARTBEAT_ACK'),
  ]);

  const metricsDuringActive = await fetch(`${BASE_URL}/api/metrics/online`).then((r) => r.json());
  assert.equal(metricsDuringActive.success, true);
  assert.ok(metricsDuringActive.data.onlineUsers >= 2);

  wsG1.sendJson({
    type: 'JOIN_TEXT_QUEUE',
    preferences: { language: 'te', interests: ['telugu', 'cinema'] },
  });
  wsG2.sendJson({
    type: 'JOIN_TEXT_QUEUE',
    preferences: { language: 'te', interests: ['cinema', 'music'] },
  });

  const [gMatch1, gMatch2] = await Promise.all([
    wsG1.waitFor((m) => m.type === 'MATCH_FOUND'),
    wsG2.waitFor((m) => m.type === 'MATCH_FOUND'),
  ]);
  assert.equal(gMatch1.sessionId, gMatch2.sessionId);
  await Promise.all([wsG1.close(), wsG2.close()]);

  console.log('9/9 Instant 18+ guest auth, honest online counter & interest matching verified');
  console.log('ALL_STAGE11_E2E_PASSED');
} finally {
  serverProc.kill('SIGTERM');
  await prisma.$disconnect();
  await infra.stop();
}
