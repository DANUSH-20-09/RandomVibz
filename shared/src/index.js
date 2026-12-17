import { z } from 'zod';
// ============================================
// Enums
// ============================================
export const UserStatus = {
    ONLINE: 'ONLINE',
    OFFLINE: 'OFFLINE',
    IN_TEXT_CHAT: 'IN_TEXT_CHAT',
    IN_VIDEO_CHAT: 'IN_VIDEO_CHAT',
};
export const UserRole = {
    USER: 'USER',
    MODERATOR: 'MODERATOR',
    ADMIN: 'ADMIN',
};
export const SessionStatus = {
    CONNECTING: 'CONNECTING',
    ACTIVE: 'ACTIVE',
    ENDED: 'ENDED',
    FAILED: 'FAILED',
};
export const SignalType = {
    OFFER: 'OFFER',
    ANSWER: 'ANSWER',
    ICE_CANDIDATE: 'ICE_CANDIDATE',
    END: 'END',
};
export const ReportReason = {
    INAPPROPRIATE_BEHAVIOR: 'INAPPROPRIATE_BEHAVIOR',
    SPAM: 'SPAM',
    FAKE_PROFILE: 'FAKE_PROFILE',
    UNDERAGE: 'UNDERAGE',
    HARASSMENT: 'HARASSMENT',
    NUDITY: 'NUDITY',
    VIOLENCE: 'VIOLENCE',
    OTHER: 'OTHER',
};
export const ReportStatus = {
    PENDING: 'PENDING',
    REVIEWED: 'REVIEWED',
    RESOLVED: 'RESOLVED',
    DISMISSED: 'DISMISSED',
};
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
export const GoogleAuthSchema = z.object({
    credential: z.string(), // Google ID token
});
export const UpdateProfileSchema = z.object({
    username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/).optional(),
    avatarUrl: z.string().url().nullable().optional(),
    country: z.string().length(2).nullable().optional(),
    language: z.string().min(2).max(5).optional(),
    // Privacy settings
    showCountry: z.boolean().optional(),
    showLanguage: z.boolean().optional(),
    allowRandomMatch: z.boolean().optional(),
});
export const MatchPreferencesSchema = z.object({
    country: z.string().length(2).optional(),
    language: z.string().min(2).max(5).optional(),
});
export const ReportUserSchema = z.object({
    targetId: z.string(),
    reason: z.nativeEnum(ReportReason),
    description: z.string().max(1000).optional(),
});
export const BlockUserSchema = z.object({
    targetId: z.string(),
});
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
    sessionId: z.string(),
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
export const ClientMessage = z.discriminatedUnion('type', [
    JoinTextQueueMessage,
    JoinVideoQueueMessage,
    LeaveQueueMessage,
    TextMessageMessage,
    NextUserMessage,
    EndSessionMessage,
    VideoSignalMessage,
    ReportUserMessage,
    BlockUserMessage,
    HeartbeatMessage,
]);
// Server → Client
export const QueueJoinedMessage = z.object({
    type: z.literal('QUEUE_JOINED'),
    queueType: z.enum(['text', 'video']),
});
export const MatchFoundMessage = z.object({
    type: z.literal('MATCH_FOUND'),
    sessionId: z.string(),
    partner: z.object({
        id: z.string(),
        username: z.string(),
        avatarUrl: z.string().nullable(),
        country: z.string().nullable(),
        language: z.string(),
    }),
    isVideo: z.boolean(),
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
]);
//# sourceMappingURL=index.js.map