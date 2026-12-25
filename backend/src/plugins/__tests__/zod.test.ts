import { describe, it, expect, afterEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ClientMessage } from '@randomvibz/shared';
import { registerZodCompiler } from '../zod.js';

describe('registerZodCompiler', () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app) await app.close();
    }
  });

  it('validates request body with Zod and applies schema defaults', async () => {
    const app = Fastify();
    apps.push(app);
    registerZodCompiler(app);

    const Schema = z.object({
      name: z.string().min(2),
      language: z.string().default('en'),
    });

    app.post('/test', { schema: { body: Schema } }, async (req) => ({
      success: true,
      data: req.body,
    }));

    const res = await app.inject({
      method: 'POST',
      url: '/test',
      payload: { name: 'Kiran' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      success: true,
      data: { name: 'Kiran', language: 'en' },
    });
  });

  it('returns uniform 400 VALIDATION_ERROR on invalid payload', async () => {
    const app = Fastify();
    apps.push(app);
    registerZodCompiler(app);

    const Schema = z.object({
      email: z.string().email(),
    });

    app.post('/test', { schema: { body: Schema } }, async () => ({ success: true }));

    const res = await app.inject({
      method: 'POST',
      url: '/test',
      payload: { email: 'not-an-email' },
    });

    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details.email).toBeDefined();
  });

  it('formats unexpected thrown errors into consistent JSON shape', async () => {
    const app = Fastify();
    apps.push(app);
    registerZodCompiler(app);

    app.get('/boom', async () => {
      throw new Error('Unexpected failure');
    });

    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toMatchObject({
      success: false,
      error: { code: 'INTERNAL_SERVER_ERROR' },
    });
  });

  it('validates all frontend-backend WebSocket ClientMessage payloads including UPDATE_VISION_STATE', () => {
    const flatVision = ClientMessage.safeParse({
      type: 'UPDATE_VISION_STATE',
      faceVisible: true,
      estimatedGender: 'female',
      confidence: 0.87,
    });
    expect(flatVision.success).toBe(true);

    const nestedVision = ClientMessage.safeParse({
      type: 'UPDATE_VISION_STATE',
      vision: { faceVisible: true, estimatedGender: 'unknown', confidence: 0 },
    });
    expect(nestedVision.success).toBe(true);

    const joinVideo = ClientMessage.safeParse({
      type: 'JOIN_VIDEO_QUEUE',
      preferences: { language: 'en-US', interests: ['music'], girlsOnly: false },
      vision: { faceVisible: true, estimatedGender: 'male', confidence: 0.8 },
    });
    expect(joinVideo.success).toBe(true);

    const nextUser = ClientMessage.safeParse({
      type: 'NEXT_USER',
      preferences: { language: 'te' },
    });
    expect(nextUser.success).toBe(true);

    const signal = ClientMessage.safeParse({
      type: 'VIDEO_SIGNAL',
      sessionId: 'sess-1',
      signal: { type: 'ice-candidate', payload: { candidate: 'abc', sdpMid: '0', sdpMLineIndex: 0 } },
    });
    expect(signal.success).toBe(true);
  });
});
