import { describe, it, expect } from 'vitest';
import { buildRedisOptions } from '../redis.js';
import { parseFrontendOrigins, checkOriginAllowed } from '../../config.js';

describe('Cloud Deployment Config: Upstash Redis TLS & Custom Domain Origins', () => {
  it('enables TLS options for rediss:// Upstash URLs and disables for plain redis://', () => {
    const tlsOpts = buildRedisOptions('rediss://default:token@upstash.io:6379');
    expect(tlsOpts.tls).toEqual({});
    expect(tlsOpts.maxRetriesPerRequest).toBe(3);

    const subOpts = buildRedisOptions('rediss://default:token@upstash.io:6379', { isSubscriber: true });
    expect(subOpts.tls).toEqual({});
    expect(subOpts.maxRetriesPerRequest).toBeNull();
    expect(subOpts.enableReadyCheck).toBe(false);

    const localOpts = buildRedisOptions('redis://127.0.0.1:6379');
    expect(localOpts.tls).toBeUndefined();
  });

  it('validates comma-separated custom domains in production and localhost in dev', () => {
    const prodAllowed = parseFrontendOrigins('https://randomvibz.com/, https://www.randomvibz.com');
    expect(prodAllowed).toEqual(['https://randomvibz.com', 'https://www.randomvibz.com']);

    expect(checkOriginAllowed('https://randomvibz.com', prodAllowed, 'production')).toBe(true);
    expect(checkOriginAllowed('https://www.randomvibz.com/', prodAllowed, 'production')).toBe(true);
    expect(checkOriginAllowed('http://localhost:5174', prodAllowed, 'production')).toBe(false);
    expect(checkOriginAllowed('https://evil.example.com', prodAllowed, 'production')).toBe(false);
    expect(checkOriginAllowed('http://localhost:5174', prodAllowed, 'development')).toBe(true);
    expect(checkOriginAllowed(undefined, prodAllowed, 'production')).toBe(true);

    const vercelAllowed = parseFrontendOrigins('https://randomvibz-seb6.vercel.app');
    expect(
      checkOriginAllowed('https://randomvibz-git-feat-ui.vercel.app', vercelAllowed, 'production')
    ).toBe(true);
    expect(checkOriginAllowed('https://unrelated-app.vercel.app', vercelAllowed, 'production')).toBe(
      false
    );
  });
});
