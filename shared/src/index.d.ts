import { z } from 'zod';
export declare const UserStatus: {
    readonly ONLINE: "ONLINE";
    readonly OFFLINE: "OFFLINE";
    readonly IN_TEXT_CHAT: "IN_TEXT_CHAT";
    readonly IN_VIDEO_CHAT: "IN_VIDEO_CHAT";
};
export type UserStatus = typeof UserStatus[keyof typeof UserStatus];
export declare const UserRole: {
    readonly USER: "USER";
    readonly MODERATOR: "MODERATOR";
    readonly ADMIN: "ADMIN";
};
export type UserRole = typeof UserRole[keyof typeof UserRole];
export declare const SessionStatus: {
    readonly CONNECTING: "CONNECTING";
    readonly ACTIVE: "ACTIVE";
    readonly ENDED: "ENDED";
    readonly FAILED: "FAILED";
};
export type SessionStatus = typeof SessionStatus[keyof typeof SessionStatus];
export declare const SignalType: {
    readonly OFFER: "OFFER";
    readonly ANSWER: "ANSWER";
    readonly ICE_CANDIDATE: "ICE_CANDIDATE";
    readonly END: "END";
};
export type SignalType = typeof SignalType[keyof typeof SignalType];
export declare const ReportReason: {
    readonly INAPPROPRIATE_BEHAVIOR: "INAPPROPRIATE_BEHAVIOR";
    readonly SPAM: "SPAM";
    readonly FAKE_PROFILE: "FAKE_PROFILE";
    readonly UNDERAGE: "UNDERAGE";
    readonly HARASSMENT: "HARASSMENT";
    readonly NUDITY: "NUDITY";
    readonly VIOLENCE: "VIOLENCE";
    readonly OTHER: "OTHER";
};
export type ReportReason = typeof ReportReason[keyof typeof ReportReason];
export declare const ReportStatus: {
    readonly PENDING: "PENDING";
    readonly REVIEWED: "REVIEWED";
    readonly RESOLVED: "RESOLVED";
    readonly DISMISSED: "DISMISSED";
};
export type ReportStatus = typeof ReportStatus[keyof typeof ReportStatus];
export interface UserProfile {
    id: string;
    username: string;
    avatarUrl: string | null;
    country: string | null;
    language: string;
    status: UserStatus;
    email?: string;
    createdAt?: string;
    isAdult?: boolean;
    role?: UserRole;
}
export interface VideoSignalPayload {
    type: 'offer' | 'answer' | 'ice-candidate' | 'end';
    payload: RTCSessionDescriptionInit | RTCIceCandidateInit;
}
export declare const RegisterSchema: z.ZodObject<{
    email: z.ZodString;
    username: z.ZodString;
    password: z.ZodString;
    dateOfBirth: z.ZodEffects<z.ZodString, string, string>;
    country: z.ZodOptional<z.ZodString>;
    language: z.ZodDefault<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    email: string;
    username: string;
    password: string;
    dateOfBirth: string;
    language: string;
    country?: string | undefined;
}, {
    email: string;
    username: string;
    password: string;
    dateOfBirth: string;
    country?: string | undefined;
    language?: string | undefined;
}>;
export declare const LoginSchema: z.ZodObject<{
    email: z.ZodString;
    password: z.ZodString;
}, "strip", z.ZodTypeAny, {
    email: string;
    password: string;
}, {
    email: string;
    password: string;
}>;
export declare const GoogleAuthSchema: z.ZodObject<{
    credential: z.ZodString;
}, "strip", z.ZodTypeAny, {
    credential: string;
}, {
    credential: string;
}>;
export declare const UpdateProfileSchema: z.ZodObject<{
    username: z.ZodOptional<z.ZodString>;
    avatarUrl: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    country: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    language: z.ZodOptional<z.ZodString>;
    showCountry: z.ZodOptional<z.ZodBoolean>;
    showLanguage: z.ZodOptional<z.ZodBoolean>;
    allowRandomMatch: z.ZodOptional<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    username?: string | undefined;
    country?: string | null | undefined;
    language?: string | undefined;
    avatarUrl?: string | null | undefined;
    showCountry?: boolean | undefined;
    showLanguage?: boolean | undefined;
    allowRandomMatch?: boolean | undefined;
}, {
    username?: string | undefined;
    country?: string | null | undefined;
    language?: string | undefined;
    avatarUrl?: string | null | undefined;
    showCountry?: boolean | undefined;
    showLanguage?: boolean | undefined;
    allowRandomMatch?: boolean | undefined;
}>;
export declare const MatchPreferencesSchema: z.ZodObject<{
    country: z.ZodOptional<z.ZodString>;
    language: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    country?: string | undefined;
    language?: string | undefined;
}, {
    country?: string | undefined;
    language?: string | undefined;
}>;
export declare const ReportUserSchema: z.ZodObject<{
    targetId: z.ZodString;
    reason: z.ZodNativeEnum<{
        readonly INAPPROPRIATE_BEHAVIOR: "INAPPROPRIATE_BEHAVIOR";
        readonly SPAM: "SPAM";
        readonly FAKE_PROFILE: "FAKE_PROFILE";
        readonly UNDERAGE: "UNDERAGE";
        readonly HARASSMENT: "HARASSMENT";
        readonly NUDITY: "NUDITY";
        readonly VIOLENCE: "VIOLENCE";
        readonly OTHER: "OTHER";
    }>;
    description: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    targetId: string;
    reason: "INAPPROPRIATE_BEHAVIOR" | "SPAM" | "FAKE_PROFILE" | "UNDERAGE" | "HARASSMENT" | "NUDITY" | "VIOLENCE" | "OTHER";
    description?: string | undefined;
}, {
    targetId: string;
    reason: "INAPPROPRIATE_BEHAVIOR" | "SPAM" | "FAKE_PROFILE" | "UNDERAGE" | "HARASSMENT" | "NUDITY" | "VIOLENCE" | "OTHER";
    description?: string | undefined;
}>;
export declare const BlockUserSchema: z.ZodObject<{
    targetId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    targetId: string;
}, {
    targetId: string;
}>;
export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type GoogleAuthInput = z.infer<typeof GoogleAuthSchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
export type MatchPreferences = z.infer<typeof MatchPreferencesSchema>;
export type ReportUserInput = z.infer<typeof ReportUserSchema>;
export type BlockUserInput = z.infer<typeof BlockUserSchema>;
export declare const JoinTextQueueMessage: z.ZodObject<{
    type: z.ZodLiteral<"JOIN_TEXT_QUEUE">;
    preferences: z.ZodOptional<z.ZodObject<{
        country: z.ZodOptional<z.ZodString>;
        language: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        country?: string | undefined;
        language?: string | undefined;
    }, {
        country?: string | undefined;
        language?: string | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    type: "JOIN_TEXT_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}, {
    type: "JOIN_TEXT_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}>;
export declare const JoinVideoQueueMessage: z.ZodObject<{
    type: z.ZodLiteral<"JOIN_VIDEO_QUEUE">;
    preferences: z.ZodOptional<z.ZodObject<{
        country: z.ZodOptional<z.ZodString>;
        language: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        country?: string | undefined;
        language?: string | undefined;
    }, {
        country?: string | undefined;
        language?: string | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    type: "JOIN_VIDEO_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}, {
    type: "JOIN_VIDEO_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}>;
export declare const LeaveQueueMessage: z.ZodObject<{
    type: z.ZodLiteral<"LEAVE_QUEUE">;
}, "strip", z.ZodTypeAny, {
    type: "LEAVE_QUEUE";
}, {
    type: "LEAVE_QUEUE";
}>;
export declare const TextMessageMessage: z.ZodObject<{
    type: z.ZodLiteral<"TEXT_MESSAGE">;
    sessionId: z.ZodString;
    content: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "TEXT_MESSAGE";
    content: string;
    sessionId: string;
}, {
    type: "TEXT_MESSAGE";
    content: string;
    sessionId: string;
}>;
export declare const NextUserMessage: z.ZodObject<{
    type: z.ZodLiteral<"NEXT_USER">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "NEXT_USER";
    sessionId: string;
}, {
    type: "NEXT_USER";
    sessionId: string;
}>;
export declare const EndSessionMessage: z.ZodObject<{
    type: z.ZodLiteral<"END_SESSION">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "END_SESSION";
    sessionId: string;
}, {
    type: "END_SESSION";
    sessionId: string;
}>;
export declare const VideoSignalMessage: z.ZodObject<{
    type: z.ZodLiteral<"VIDEO_SIGNAL">;
    sessionId: z.ZodString;
    signal: z.ZodObject<{
        type: z.ZodEnum<["offer", "answer", "ice-candidate", "end"]>;
        payload: z.ZodOptional<z.ZodUnknown>;
    }, "strip", z.ZodTypeAny, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }>;
}, "strip", z.ZodTypeAny, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
}, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
}>;
export declare const ReportUserMessage: z.ZodObject<{
    type: z.ZodLiteral<"REPORT_USER">;
    targetId: z.ZodString;
    reason: z.ZodNativeEnum<{
        readonly INAPPROPRIATE_BEHAVIOR: "INAPPROPRIATE_BEHAVIOR";
        readonly SPAM: "SPAM";
        readonly FAKE_PROFILE: "FAKE_PROFILE";
        readonly UNDERAGE: "UNDERAGE";
        readonly HARASSMENT: "HARASSMENT";
        readonly NUDITY: "NUDITY";
        readonly VIOLENCE: "VIOLENCE";
        readonly OTHER: "OTHER";
    }>;
    description: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    type: "REPORT_USER";
    targetId: string;
    reason: "INAPPROPRIATE_BEHAVIOR" | "SPAM" | "FAKE_PROFILE" | "UNDERAGE" | "HARASSMENT" | "NUDITY" | "VIOLENCE" | "OTHER";
    description?: string | undefined;
}, {
    type: "REPORT_USER";
    targetId: string;
    reason: "INAPPROPRIATE_BEHAVIOR" | "SPAM" | "FAKE_PROFILE" | "UNDERAGE" | "HARASSMENT" | "NUDITY" | "VIOLENCE" | "OTHER";
    description?: string | undefined;
}>;
export declare const BlockUserMessage: z.ZodObject<{
    type: z.ZodLiteral<"BLOCK_USER">;
    targetId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "BLOCK_USER";
    targetId: string;
}, {
    type: "BLOCK_USER";
    targetId: string;
}>;
export declare const HeartbeatMessage: z.ZodObject<{
    type: z.ZodLiteral<"HEARTBEAT">;
}, "strip", z.ZodTypeAny, {
    type: "HEARTBEAT";
}, {
    type: "HEARTBEAT";
}>;
export declare const ClientMessage: z.ZodDiscriminatedUnion<"type", [z.ZodObject<{
    type: z.ZodLiteral<"JOIN_TEXT_QUEUE">;
    preferences: z.ZodOptional<z.ZodObject<{
        country: z.ZodOptional<z.ZodString>;
        language: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        country?: string | undefined;
        language?: string | undefined;
    }, {
        country?: string | undefined;
        language?: string | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    type: "JOIN_TEXT_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}, {
    type: "JOIN_TEXT_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}>, z.ZodObject<{
    type: z.ZodLiteral<"JOIN_VIDEO_QUEUE">;
    preferences: z.ZodOptional<z.ZodObject<{
        country: z.ZodOptional<z.ZodString>;
        language: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        country?: string | undefined;
        language?: string | undefined;
    }, {
        country?: string | undefined;
        language?: string | undefined;
    }>>;
}, "strip", z.ZodTypeAny, {
    type: "JOIN_VIDEO_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}, {
    type: "JOIN_VIDEO_QUEUE";
    preferences?: {
        country?: string | undefined;
        language?: string | undefined;
    } | undefined;
}>, z.ZodObject<{
    type: z.ZodLiteral<"LEAVE_QUEUE">;
}, "strip", z.ZodTypeAny, {
    type: "LEAVE_QUEUE";
}, {
    type: "LEAVE_QUEUE";
}>, z.ZodObject<{
    type: z.ZodLiteral<"TEXT_MESSAGE">;
    sessionId: z.ZodString;
    content: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "TEXT_MESSAGE";
    content: string;
    sessionId: string;
}, {
    type: "TEXT_MESSAGE";
    content: string;
    sessionId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"NEXT_USER">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "NEXT_USER";
    sessionId: string;
}, {
    type: "NEXT_USER";
    sessionId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"END_SESSION">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "END_SESSION";
    sessionId: string;
}, {
    type: "END_SESSION";
    sessionId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"VIDEO_SIGNAL">;
    sessionId: z.ZodString;
    signal: z.ZodObject<{
        type: z.ZodEnum<["offer", "answer", "ice-candidate", "end"]>;
        payload: z.ZodOptional<z.ZodUnknown>;
    }, "strip", z.ZodTypeAny, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }>;
}, "strip", z.ZodTypeAny, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
}, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
}>, z.ZodObject<{
    type: z.ZodLiteral<"REPORT_USER">;
    targetId: z.ZodString;
    reason: z.ZodNativeEnum<{
        readonly INAPPROPRIATE_BEHAVIOR: "INAPPROPRIATE_BEHAVIOR";
        readonly SPAM: "SPAM";
        readonly FAKE_PROFILE: "FAKE_PROFILE";
        readonly UNDERAGE: "UNDERAGE";
        readonly HARASSMENT: "HARASSMENT";
        readonly NUDITY: "NUDITY";
        readonly VIOLENCE: "VIOLENCE";
        readonly OTHER: "OTHER";
    }>;
    description: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    type: "REPORT_USER";
    targetId: string;
    reason: "INAPPROPRIATE_BEHAVIOR" | "SPAM" | "FAKE_PROFILE" | "UNDERAGE" | "HARASSMENT" | "NUDITY" | "VIOLENCE" | "OTHER";
    description?: string | undefined;
}, {
    type: "REPORT_USER";
    targetId: string;
    reason: "INAPPROPRIATE_BEHAVIOR" | "SPAM" | "FAKE_PROFILE" | "UNDERAGE" | "HARASSMENT" | "NUDITY" | "VIOLENCE" | "OTHER";
    description?: string | undefined;
}>, z.ZodObject<{
    type: z.ZodLiteral<"BLOCK_USER">;
    targetId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "BLOCK_USER";
    targetId: string;
}, {
    type: "BLOCK_USER";
    targetId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"HEARTBEAT">;
}, "strip", z.ZodTypeAny, {
    type: "HEARTBEAT";
}, {
    type: "HEARTBEAT";
}>]>;
export type ClientMessage = z.infer<typeof ClientMessage>;
export declare const QueueJoinedMessage: z.ZodObject<{
    type: z.ZodLiteral<"QUEUE_JOINED">;
    queueType: z.ZodEnum<["text", "video"]>;
}, "strip", z.ZodTypeAny, {
    type: "QUEUE_JOINED";
    queueType: "text" | "video";
}, {
    type: "QUEUE_JOINED";
    queueType: "text" | "video";
}>;
export declare const MatchFoundMessage: z.ZodObject<{
    type: z.ZodLiteral<"MATCH_FOUND">;
    sessionId: z.ZodString;
    partner: z.ZodObject<{
        id: z.ZodString;
        username: z.ZodString;
        avatarUrl: z.ZodNullable<z.ZodString>;
        country: z.ZodNullable<z.ZodString>;
        language: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    }, {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    }>;
    isVideo: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    type: "MATCH_FOUND";
    sessionId: string;
    partner: {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    };
    isVideo: boolean;
}, {
    type: "MATCH_FOUND";
    sessionId: string;
    partner: {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    };
    isVideo: boolean;
}>;
export declare const TextMessageReceivedMessage: z.ZodObject<{
    type: z.ZodLiteral<"TEXT_MESSAGE">;
    sessionId: z.ZodString;
    message: z.ZodObject<{
        id: z.ZodString;
        senderId: z.ZodString;
        content: z.ZodString;
        createdAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    }, {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    }>;
}, "strip", z.ZodTypeAny, {
    message: {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    };
    type: "TEXT_MESSAGE";
    sessionId: string;
}, {
    message: {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    };
    type: "TEXT_MESSAGE";
    sessionId: string;
}>;
export declare const PartnerDisconnectedMessage: z.ZodObject<{
    type: z.ZodLiteral<"PARTNER_DISCONNECTED">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "PARTNER_DISCONNECTED";
    sessionId: string;
}, {
    type: "PARTNER_DISCONNECTED";
    sessionId: string;
}>;
export declare const SessionEndedMessage: z.ZodObject<{
    type: z.ZodLiteral<"SESSION_ENDED">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "SESSION_ENDED";
    sessionId: string;
}, {
    type: "SESSION_ENDED";
    sessionId: string;
}>;
export declare const VideoSignalReceivedMessage: z.ZodObject<{
    type: z.ZodLiteral<"VIDEO_SIGNAL">;
    sessionId: z.ZodString;
    fromUserId: z.ZodString;
    signal: z.ZodObject<{
        type: z.ZodEnum<["offer", "answer", "ice-candidate", "end"]>;
        payload: z.ZodUnknown;
    }, "strip", z.ZodTypeAny, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }>;
}, "strip", z.ZodTypeAny, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
    fromUserId: string;
}, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
    fromUserId: string;
}>;
export declare const ErrorMessage: z.ZodObject<{
    type: z.ZodLiteral<"ERROR">;
    code: z.ZodString;
    message: z.ZodString;
}, "strip", z.ZodTypeAny, {
    code: string;
    message: string;
    type: "ERROR";
}, {
    code: string;
    message: string;
    type: "ERROR";
}>;
export declare const UserBlockedMessage: z.ZodObject<{
    type: z.ZodLiteral<"USER_BLOCKED">;
    userId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "USER_BLOCKED";
    userId: string;
}, {
    type: "USER_BLOCKED";
    userId: string;
}>;
export declare const UserReportedMessage: z.ZodObject<{
    type: z.ZodLiteral<"USER_REPORTED">;
    reportId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "USER_REPORTED";
    reportId: string;
}, {
    type: "USER_REPORTED";
    reportId: string;
}>;
export declare const HeartbeatAckMessage: z.ZodObject<{
    type: z.ZodLiteral<"HEARTBEAT_ACK">;
}, "strip", z.ZodTypeAny, {
    type: "HEARTBEAT_ACK";
}, {
    type: "HEARTBEAT_ACK";
}>;
export declare const ServerMessage: z.ZodDiscriminatedUnion<"type", [z.ZodObject<{
    type: z.ZodLiteral<"QUEUE_JOINED">;
    queueType: z.ZodEnum<["text", "video"]>;
}, "strip", z.ZodTypeAny, {
    type: "QUEUE_JOINED";
    queueType: "text" | "video";
}, {
    type: "QUEUE_JOINED";
    queueType: "text" | "video";
}>, z.ZodObject<{
    type: z.ZodLiteral<"MATCH_FOUND">;
    sessionId: z.ZodString;
    partner: z.ZodObject<{
        id: z.ZodString;
        username: z.ZodString;
        avatarUrl: z.ZodNullable<z.ZodString>;
        country: z.ZodNullable<z.ZodString>;
        language: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    }, {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    }>;
    isVideo: z.ZodBoolean;
}, "strip", z.ZodTypeAny, {
    type: "MATCH_FOUND";
    sessionId: string;
    partner: {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    };
    isVideo: boolean;
}, {
    type: "MATCH_FOUND";
    sessionId: string;
    partner: {
        username: string;
        country: string | null;
        language: string;
        avatarUrl: string | null;
        id: string;
    };
    isVideo: boolean;
}>, z.ZodObject<{
    type: z.ZodLiteral<"TEXT_MESSAGE">;
    sessionId: z.ZodString;
    message: z.ZodObject<{
        id: z.ZodString;
        senderId: z.ZodString;
        content: z.ZodString;
        createdAt: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    }, {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    }>;
}, "strip", z.ZodTypeAny, {
    message: {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    };
    type: "TEXT_MESSAGE";
    sessionId: string;
}, {
    message: {
        content: string;
        id: string;
        senderId: string;
        createdAt: string;
    };
    type: "TEXT_MESSAGE";
    sessionId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"PARTNER_DISCONNECTED">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "PARTNER_DISCONNECTED";
    sessionId: string;
}, {
    type: "PARTNER_DISCONNECTED";
    sessionId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"SESSION_ENDED">;
    sessionId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "SESSION_ENDED";
    sessionId: string;
}, {
    type: "SESSION_ENDED";
    sessionId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"VIDEO_SIGNAL">;
    sessionId: z.ZodString;
    fromUserId: z.ZodString;
    signal: z.ZodObject<{
        type: z.ZodEnum<["offer", "answer", "ice-candidate", "end"]>;
        payload: z.ZodUnknown;
    }, "strip", z.ZodTypeAny, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }, {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    }>;
}, "strip", z.ZodTypeAny, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
    fromUserId: string;
}, {
    type: "VIDEO_SIGNAL";
    sessionId: string;
    signal: {
        type: "end" | "offer" | "answer" | "ice-candidate";
        payload?: unknown;
    };
    fromUserId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"ERROR">;
    code: z.ZodString;
    message: z.ZodString;
}, "strip", z.ZodTypeAny, {
    code: string;
    message: string;
    type: "ERROR";
}, {
    code: string;
    message: string;
    type: "ERROR";
}>, z.ZodObject<{
    type: z.ZodLiteral<"USER_BLOCKED">;
    userId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "USER_BLOCKED";
    userId: string;
}, {
    type: "USER_BLOCKED";
    userId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"USER_REPORTED">;
    reportId: z.ZodString;
}, "strip", z.ZodTypeAny, {
    type: "USER_REPORTED";
    reportId: string;
}, {
    type: "USER_REPORTED";
    reportId: string;
}>, z.ZodObject<{
    type: z.ZodLiteral<"HEARTBEAT_ACK">;
}, "strip", z.ZodTypeAny, {
    type: "HEARTBEAT_ACK";
}, {
    type: "HEARTBEAT_ACK";
}>]>;
export type ServerMessage = z.infer<typeof ServerMessage>;
export interface JwtPayload {
    sub: string;
    email: string;
    username: string;
    role: UserRole;
    iat?: number;
    exp?: number;
}
export interface RefreshTokenPayload {
    sub: string;
    tokenId: string;
    iat?: number;
    exp?: number;
}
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
export interface TextMessage {
    id: string;
    sessionId: string;
    senderId: string;
    content: string;
    createdAt: string;
}
//# sourceMappingURL=index.d.ts.map