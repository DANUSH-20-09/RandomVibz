import { z } from 'zod';

// ============================================
// Enums
// ============================================

export const UserStatus = {
  ONLINE: 'ONLINE',
  OFFLINE: 'OFFLINE',
  IN_TEXT_CHAT: 'IN_TEXT_CHAT',
  IN_VIDEO_CHAT: 'IN_VIDEO_CHAT',
} as const;

export type UserStatus = typeof UserStatus[keyof typeof UserStatus];

export const UserRole = {
  USER: 'USER',
  MODERATOR: 'MODERATOR',
  ADMIN: 'ADMIN',
} as const;

export type UserRole = typeof UserRole[keyof typeof UserRole];

export const SessionStatus = {
  CONNECTING: 'CONNECTING',
  ACTIVE: 'ACTIVE',
  ENDED: 'ENDED',
  FAILED: 'FAILED',
} as const;

export type SessionStatus = typeof SessionStatus[keyof typeof SessionStatus];

export const SignalType = {
  OFFER: 'OFFER',
  ANSWER: 'ANSWER',
  ICE_CANDIDATE: 'ICE_CANDIDATE',
  END: 'END',
} as const;

export type SignalType = typeof SignalType[keyof typeof SignalType];

export const ReportReason = {
  INAPPROPRIATE_BEHAVIOR: 'INAPPROPRIATE_BEHAVIOR',
  SPAM: 'SPAM',
  FAKE_PROFILE: 'FAKE_PROFILE',
  UNDERAGE: 'UNDERAGE',
  HARASSMENT: 'HARASSMENT',
  NUDITY: 'NUDITY',
  VIOLENCE: 'VIOLENCE',
  OTHER: 'OTHER',
} as const;

export type ReportReason = typeof ReportReason[keyof typeof ReportReason];

export const ReportStatus = {
  PENDING: 'PENDING',
  REVIEWED: 'REVIEWED',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
} as const;

export type ReportStatus = typeof ReportStatus[keyof typeof ReportStatus];

export const GenderOption = {
  FEMALE: 'FEMALE',
  MALE: 'MALE',
  NON_BINARY: 'NON_BINARY',
  UNSPECIFIED: 'UNSPECIFIED',
} as const;

export type GenderOption = typeof GenderOption[keyof typeof GenderOption];

export const MembershipDuration = {
  ONE_HOUR: '1H',
  TWENTY_FOUR_HOURS: '24H',
  ONE_WEEK: '1W',
  ONE_MONTH: '1M',
  ONE_YEAR: '1Y',
} as const;

export type MembershipDuration = typeof MembershipDuration[keyof typeof MembershipDuration];

export const MembershipStatus = {
  ACTIVE: 'ACTIVE',
  CANCELED: 'CANCELED',
  EXPIRED: 'EXPIRED',
  PAST_DUE: 'PAST_DUE',
} as const;

export type MembershipStatus = typeof MembershipStatus[keyof typeof MembershipStatus];

export const PaymentProvider = {
  STRIPE: 'STRIPE',
  RAZORPAY: 'RAZORPAY',
} as const;

export type PaymentProvider = typeof PaymentProvider[keyof typeof PaymentProvider];

export const PaymentStatus = {
  PENDING: 'PENDING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  REFUNDED: 'REFUNDED',
  CANCELED: 'CANCELED',
} as const;

export type PaymentStatus = typeof PaymentStatus[keyof typeof PaymentStatus];

// ============================================
// Core Types
// ============================================

export interface UserProfile {
  id: string;
  username: string;
  displayName?: string | null;
  bio?: string | null;
  avatarUrl: string | null;
  country: string | null;
  language: string;
  status: UserStatus;
  email?: string;
  createdAt?: string;
  isAdult?: boolean;
  onboardingCompleted?: boolean;
  gender?: GenderOption;
  role?: UserRole;
  showCountry?: boolean;
  showLanguage?: boolean;
  allowRandomMatch?: boolean;
  isPremium?: boolean;
  premiumBadge?: boolean;
  isPlus?: boolean;
  plusTier?: string | null;
  plusExpiresAt?: string | null;
  verifiedHuman?: boolean;
}

export interface RtcSessionDescriptionPayload {
  type: 'offer' | 'pranswer' | 'answer' | 'rollback';
  sdp?: string;
}

export interface RtcIceCandidatePayload {
  candidate?: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export interface VideoSignalPayload {
  type: 'offer' | 'answer' | 'ice-candidate' | 'end';
  payload?: RtcSessionDescriptionPayload | RtcIceCandidatePayload | null;
}

// ============================================
// REST API Schemas (defined first to avoid forward refs)
// ============================================

export const RegisterSchema = z.object({
  email: z.string().email(),
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
  password: z.string().min(8).max(128),
  dateOfBirth: z.string().refine(val => !isNaN(Date.parse(val)), { message: "Invalid date format" }), // ISO 8601
  country: z.string().length(2).optional(), // ISO 3166-1 alpha-2
  language: z.string().min(2).max(5).default('en'),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const EmailRegisterSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  displayName: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[a-zA-Z0-9 _]+$/)
    .optional(),
  confirmAdult: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm you are 18 or older' }),
  }),
  country: z.string().length(2).optional(),
  language: z.string().min(2).max(5).default('en'),
});

export const EmailLoginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
});

export const GoogleAuthSchema = z.object({
  credential: z.string(), // Google ID token
});

export const UpdateProfileSchema = z.object({
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/).optional(),
  displayName: z.string().min(2).max(50).nullable().optional(),
  bio: z.string().max(280).nullable().optional(),
  avatarUrl: z.string().url().nullable().optional(),
  country: z.string().length(2).nullable().optional(),
  language: z.string().min(2).max(5).optional(),
  gender: z.nativeEnum(GenderOption).optional(),
  // Privacy settings
  showCountry: z.boolean().optional(),
  showLanguage: z.boolean().optional(),
  allowRandomMatch: z.boolean().optional(),
});

export const OnboardingSchema = z.object({
  dateOfBirth: z.string().refine(val => !isNaN(Date.parse(val)), { message: 'Invalid date format' }),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You must accept Terms and Safety Guidelines' }) }),
  displayName: z.string().min(2).max(50).optional(),
  country: z.string().length(2).optional(),
  language: z.string().min(2).max(5).default('en'),
  gender: z.nativeEnum(GenderOption).optional(),
});

export const ContactSubmissionSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255),
  subject: z.string().min(3).max(180),
  message: z.string().min(10).max(4000),
});

export const UpdateMembershipConfigSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  description: z.string().min(5).max(500).optional(),
  priceCentsUsd: z.number().int().min(100).max(100000).optional(),
  pricePaiseInr: z.number().int().min(1000).max(10000000).optional(),
  billingIntervalDays: z.number().int().min(1).max(365).optional(),
  isActive: z.boolean().optional(),
  premiumBadgeEnabled: z.boolean().optional(),
  premiumAppearanceEnabled: z.boolean().optional(),
  enhancedVideoEnabled: z.boolean().optional(),
  girlsOnlyEnabled: z.boolean().optional(),
});

export const VisionGenderSchema = z.enum(['female', 'male', 'unknown']);
export type VisionGender = z.infer<typeof VisionGenderSchema>;

export const ClientVisionStateSchema = z.object({
  faceVisible: z.boolean(),
  estimatedGender: VisionGenderSchema.default('unknown'),
  confidence: z.number().min(0).max(1).default(0),
});
export type ClientVisionState = z.infer<typeof ClientVisionStateSchema>;

export const MatchPreferencesSchema = z.object({
  country: z.string().trim().min(2).max(4).optional(),
  language: z.string().trim().min(2).max(16).optional(),
  girlsOnly: z.boolean().optional(),
  interests: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
});

export const GuestAuthSchema = z.object({
  confirmAdult: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm you are 18 or older' }),
  }),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the User Agreement' }),
  }),
  language: z.string().min(2).max(5).default('en'),
  country: z.string().length(2).optional(),
  displayName: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[a-zA-Z0-9 _]+$/)
    .optional(),
  turnstileToken: z.string().min(1).optional(),
});

export const RequestEmailOtpSchema = z.object({
  email: z.string().email().max(255),
  turnstileToken: z.string().min(1).optional(),
});

export const VerifyEmailOtpSchema = z.object({
  email: z.string().email().max(255),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  displayName: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[a-zA-Z0-9 _]+$/)
    .optional(),
  confirmAdult: z.literal(true).optional(),
  country: z.string().length(2).optional(),
  language: z.string().min(2).max(5).default('en'),
  turnstileToken: z.string().min(1).optional(),
});

export const ReportUserSchema = z.object({
  targetId: z.string(),
  reason: z.nativeEnum(ReportReason),
  description: z.string().max(1000).optional(),
});

export const BlockUserSchema = z.object({
  targetId: z.string(),
});

// Type exports from schemas
export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type EmailRegisterInput = z.infer<typeof EmailRegisterSchema>;
export type EmailLoginInput = z.infer<typeof EmailLoginSchema>;
export type GoogleAuthInput = z.infer<typeof GoogleAuthSchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
export type MatchPreferences = z.infer<typeof MatchPreferencesSchema>;
export type ReportUserInput = z.infer<typeof ReportUserSchema>;
export type BlockUserInput = z.infer<typeof BlockUserSchema>;
export type OnboardingInput = z.infer<typeof OnboardingSchema>;
export type GuestAuthInput = z.infer<typeof GuestAuthSchema>;
export type RequestEmailOtpInput = z.infer<typeof RequestEmailOtpSchema>;
export type VerifyEmailOtpInput = z.infer<typeof VerifyEmailOtpSchema>;
export type ContactSubmissionInput = z.infer<typeof ContactSubmissionSchema>;
export type UpdateMembershipConfigInput = z.infer<typeof UpdateMembershipConfigSchema>;

// ============================================
// WebSocket Message Types
// ============================================

// Client → Server
export const JoinTextQueueMessage = z.object({
  type: z.literal('JOIN_TEXT_QUEUE'),
  preferences: MatchPreferencesSchema.optional(),
});

export const JoinVideoQueueMessage = z.object({
  type: z.literal('JOIN_VIDEO_QUEUE'),
  preferences: MatchPreferencesSchema.optional(),
  vision: ClientVisionStateSchema.optional(),
});

export const UpdateVisionStateMessage = z.object({
  type: z.literal('UPDATE_VISION_STATE'),
  faceVisible: z.boolean().optional(),
  estimatedGender: VisionGenderSchema.optional(),
  confidence: z.number().min(0).max(1).optional(),
  vision: ClientVisionStateSchema.optional(),
});

export const LeaveQueueMessage = z.object({
  type: z.literal('LEAVE_QUEUE'),
});

export const TextMessageMessage = z.object({
  type: z.literal('TEXT_MESSAGE'),
  sessionId: z.string(),
  content: z.string().min(1).max(5000),
});

export const NextUserMessage = z.object({
  type: z.literal('NEXT_USER'),
  sessionId: z.string().optional(),
  preferences: MatchPreferencesSchema.optional(),
  vision: ClientVisionStateSchema.optional(),
});

export const EndSessionMessage = z.object({
  type: z.literal('END_SESSION'),
  sessionId: z.string(),
});

export const VideoSignalMessage = z.object({
  type: z.literal('VIDEO_SIGNAL'),
  sessionId: z.string(),
  signal: z.object({
    type: z.enum(['offer', 'answer', 'ice-candidate', 'end']),
    payload: z.unknown().optional(), // RTCSessionDescriptionInit | RTCIceCandidateInit | null
  }),
});

export const ReportUserMessage = z.object({
  type: z.literal('REPORT_USER'),
  targetId: z.string(),
  reason: z.nativeEnum(ReportReason),
  description: z.string().max(1000).optional(),
});

export const BlockUserMessage = z.object({
  type: z.literal('BLOCK_USER'),
  targetId: z.string(),
});

export const HeartbeatMessage = z.object({
  type: z.literal('HEARTBEAT'),
});

export const RequestOnlineCountMessage = z.object({
  type: z.literal('REQUEST_ONLINE_COUNT'),
});

export const TypingStartMessage = z.object({
  type: z.literal('TYPING_START'),
  sessionId: z.string().min(1),
});

export const TypingStopMessage = z.object({
  type: z.literal('TYPING_STOP'),
  sessionId: z.string().min(1),
});

export const AuthMessage = z.object({
  type: z.literal('AUTH'),
  token: z.string().min(1),
});

export const ClientMessage = z.discriminatedUnion('type', [
  AuthMessage,
  JoinTextQueueMessage,
  JoinVideoQueueMessage,
  UpdateVisionStateMessage,
  LeaveQueueMessage,
  TextMessageMessage,
  NextUserMessage,
  EndSessionMessage,
  VideoSignalMessage,
  ReportUserMessage,
  BlockUserMessage,
  HeartbeatMessage,
  RequestOnlineCountMessage,
  TypingStartMessage,
  TypingStopMessage,
]);

export type ClientMessage = z.infer<typeof ClientMessage>;

// Server → Client
export const QueueJoinedMessage = z.object({
  type: z.literal('QUEUE_JOINED'),
  queueType: z.enum(['text', 'video']),
  reason: z.enum(['initial', 'next', 'partner_skipped', 'partner_disconnected']).optional(),
});

export const MatchFoundMessage = z.object({
  type: z.literal('MATCH_FOUND'),
  sessionId: z.string(),
  partner: z.object({
    id: z.string(),
    username: z.string(),
    displayName: z.string().nullable().optional(),
    avatarUrl: z.string().nullable(),
    country: z.string().nullable(),
    countryName: z.string().nullable().optional(),
    flag: z.string().nullable().optional(),
    language: z.string(),
    premiumBadge: z.boolean().optional(),
  }),
  isVideo: z.boolean(),
  isInitiator: z.boolean().optional(),
});

export const TextMessageReceivedMessage = z.object({
  type: z.literal('TEXT_MESSAGE'),
  sessionId: z.string(),
  message: z.object({
    id: z.string(),
    senderId: z.string(),
    content: z.string(),
    createdAt: z.string(), // ISO datetime
  }),
});

export const PartnerDisconnectedMessage = z.object({
  type: z.literal('PARTNER_DISCONNECTED'),
  sessionId: z.string(),
  reason: z.enum(['next', 'disconnect']).optional(),
  requeued: z.boolean().optional(),
});

export const SessionEndedMessage = z.object({
  type: z.literal('SESSION_ENDED'),
  sessionId: z.string(),
});

export const VideoSignalReceivedMessage = z.object({
  type: z.literal('VIDEO_SIGNAL'),
  sessionId: z.string(),
  fromUserId: z.string(),
  signal: z.object({
    type: z.enum(['offer', 'answer', 'ice-candidate', 'end']),
    payload: z.unknown(),
  }),
});

export const ErrorMessage = z.object({
  type: z.literal('ERROR'),
  code: z.string(),
  message: z.string(),
});

export const UserBlockedMessage = z.object({
  type: z.literal('USER_BLOCKED'),
  userId: z.string(),
});

export const UserReportedMessage = z.object({
  type: z.literal('USER_REPORTED'),
  reportId: z.string(),
});

export const HeartbeatAckMessage = z.object({
  type: z.literal('HEARTBEAT_ACK'),
  selfUserId: z.string().optional(),
  guestToken: z.string().optional(),
});

export const OnlineCountMessage = z.object({
  type: z.literal('ONLINE_COUNT'),
  count: z.number().int().nonnegative(),
});

export const PartnerTypingMessage = z.object({
  type: z.literal('PARTNER_TYPING'),
  sessionId: z.string(),
  isTyping: z.boolean(),
});

export const ServerMessage = z.discriminatedUnion('type', [
  QueueJoinedMessage,
  MatchFoundMessage,
  TextMessageReceivedMessage,
  PartnerDisconnectedMessage,
  SessionEndedMessage,
  VideoSignalReceivedMessage,
  ErrorMessage,
  UserBlockedMessage,
  UserReportedMessage,
  HeartbeatAckMessage,
  OnlineCountMessage,
  PartnerTypingMessage,
]);

export type ServerMessage = z.infer<typeof ServerMessage>;

// ============================================
// JWT Payload
// ============================================

export interface JwtPayload {
  sub: string; // userId
  email: string;
  username: string;
  role: UserRole;
  verifiedHuman?: boolean;
  iat?: number;
  exp?: number;
}

export interface RefreshTokenPayload {
  sub: string; // userId
  tokenId: string; // refresh token ID for rotation
  iat?: number;
  exp?: number;
}

// ============================================
// API Response Types
// ============================================

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ============================================
// TextMessage type for frontend
// ============================================

export interface TextMessage {
  id: string;
  sessionId: string;
  senderId: string;
  content: string;
  createdAt: string;
}

export interface GeoPricingInfo {
  durationTier: MembershipDuration;
  durationLabel: string;
  durationMs: number;
  currency: 'INR' | 'USD';
  amountSmallestUnit: number;
  displayPrice: string;
  localCurrencyCode: string;
  billingIntervalDays: number;
  primaryProvider: 'RAZORPAY' | 'STRIPE';
  tierLabel: string;
}

export interface GeoLocationInfo {
  countryCode: string;
  countryName: string;
  flag: string;
  currency: string;
  isIndia: boolean;
  source: 'header' | 'geoip' | 'timezone-dev' | 'query-dev' | 'fallback';
  pricing: GeoPricingInfo;
  plansByDuration: Record<MembershipDuration, GeoPricingInfo>;
}