import { describe, it, expect } from 'vitest';
import {
  GoogleAuthSchema,
  GuestAuthSchema,
  MatchPreferencesSchema,
  OnboardingSchema,
  UpdateProfileSchema,
  ContactSubmissionSchema,
  UpdateMembershipConfigSchema,
  VideoSignalMessage,
  ClientMessage,
  ServerMessage,
  GenderOption,
} from '../index.js';

describe('@randomvibz/shared schemas', () => {
  it('validates GoogleAuthSchema and rejects missing credential', () => {
    expect(GoogleAuthSchema.safeParse({ credential: 'token-123' }).success).toBe(true);
    expect(GoogleAuthSchema.safeParse({}).success).toBe(false);
  });

  it('requires acceptTerms to be true in OnboardingSchema', () => {
    const valid = OnboardingSchema.safeParse({
      dateOfBirth: '1998-05-12',
      acceptTerms: true,
      language: 'en',
      gender: GenderOption.FEMALE,
    });
    expect(valid.success).toBe(true);

    const rejected = OnboardingSchema.safeParse({
      dateOfBirth: '1998-05-12',
      acceptTerms: false,
    });
    expect(rejected.success).toBe(false);
  });

  it('validates UpdateProfileSchema displayName, bio, and privacy toggles', () => {
    const parsed = UpdateProfileSchema.safeParse({
      displayName: 'Aarav',
      bio: 'Clean design enthusiast',
      showCountry: false,
      showLanguage: true,
      allowRandomMatch: true,
    });
    expect(parsed.success).toBe(true);

    const tooLongBio = UpdateProfileSchema.safeParse({
      bio: 'a'.repeat(281),
    });
    expect(tooLongBio.success).toBe(false);
  });

  it('validates ContactSubmissionSchema', () => {
    expect(
      ContactSubmissionSchema.safeParse({
        name: 'Priya',
        email: 'priya@example.com',
        subject: 'Membership question',
        message: 'Hello, can I check my subscription renewal date?',
      }).success
    ).toBe(true);

    expect(
      ContactSubmissionSchema.safeParse({
        name: 'P',
        email: 'bad-email',
        subject: 'Hi',
        message: 'short',
      }).success
    ).toBe(false);
  });

  it('validates UpdateMembershipConfigSchema bounds', () => {
    expect(
      UpdateMembershipConfigSchema.safeParse({
        priceCentsUsd: 999,
        pricePaiseInr: 20000,
        billingIntervalDays: 30,
        girlsOnlyEnabled: true,
      }).success
    ).toBe(true);

    expect(
      UpdateMembershipConfigSchema.safeParse({
        priceCentsUsd: 10,
      }).success
    ).toBe(false);
  });

  it('validates VideoSignalMessage without browser DOM globals', () => {
    const res = VideoSignalMessage.safeParse({
      type: 'VIDEO_SIGNAL',
      sessionId: 'sess_1',
      signal: {
        type: 'offer',
        payload: { type: 'offer', sdp: 'v=0...' },
      },
    });
    expect(res.success).toBe(true);
  });

  it('validates GuestAuthSchema requiring 18+ confirmation and User Agreement', () => {
    expect(
      GuestAuthSchema.safeParse({
        confirmAdult: true,
        acceptTerms: true,
        language: 'te',
      }).success
    ).toBe(true);

    expect(
      GuestAuthSchema.safeParse({
        confirmAdult: false,
        acceptTerms: true,
      }).success
    ).toBe(false);

    expect(
      GuestAuthSchema.safeParse({
        confirmAdult: true,
        acceptTerms: false,
      }).success
    ).toBe(false);
  });

  it('validates MatchPreferencesSchema optional interests tags array', () => {
    expect(
      MatchPreferencesSchema.safeParse({
        language: 'te',
        interests: ['telugu', 'music', 'movies'],
      }).success
    ).toBe(true);

    expect(
      MatchPreferencesSchema.safeParse({
        interests: Array.from({ length: 11 }, (_, i) => `tag${i}`),
      }).success
    ).toBe(false);
  });

  it('validates REQUEST_ONLINE_COUNT and ONLINE_COUNT realtime messages', () => {
    expect(ClientMessage.safeParse({ type: 'REQUEST_ONLINE_COUNT' }).success).toBe(true);
    expect(ServerMessage.safeParse({ type: 'ONLINE_COUNT', count: 4 }).success).toBe(true);
    expect(ServerMessage.safeParse({ type: 'ONLINE_COUNT', count: -1 }).success).toBe(false);
  });

  it('validates TYPING_START, TYPING_STOP, and PARTNER_TYPING realtime messages', () => {
    const sid = '11111111-1111-4111-8111-111111111111';
    expect(ClientMessage.safeParse({ type: 'TYPING_START', sessionId: sid }).success).toBe(true);
    expect(ClientMessage.safeParse({ type: 'TYPING_STOP', sessionId: sid }).success).toBe(true);
    expect(ClientMessage.safeParse({ type: 'TYPING_START', sessionId: '' }).success).toBe(false);

    expect(
      ServerMessage.safeParse({ type: 'PARTNER_TYPING', sessionId: sid, isTyping: true }).success
    ).toBe(true);
    expect(
      ServerMessage.safeParse({ type: 'PARTNER_TYPING', sessionId: sid, isTyping: false }).success
    ).toBe(true);
    expect(
      ServerMessage.safeParse({ type: 'PARTNER_TYPING', sessionId: sid, isTyping: 'yes' }).success
    ).toBe(false);
    expect(
      ServerMessage.safeParse({ type: 'HEARTBEAT_ACK', selfUserId: 'user-123' }).success
    ).toBe(true);
    expect(ServerMessage.safeParse({ type: 'HEARTBEAT_ACK' }).success).toBe(true);
  });
});
