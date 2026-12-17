import { describe, it, expect, afterEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import { z } from 'zod';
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
});
