// Random Vibz Backend - Membership & Verified Payment Service (Stripe + Razorpay)
import crypto from 'crypto';
import Stripe from 'stripe';
import Razorpay from 'razorpay';
import { PrismaClient, PaymentProvider, PaymentStatus, MembershipStatus, GenderOption, Prisma } from '@prisma/client';
import type { MembershipDuration } from '@randomvibz/shared';
import { config, getPrimaryFrontendUrl, isOriginAllowed } from '../config.js';
import { logger } from '../utils/logger.js';
import { computeCheckoutPricingForCountry } from './geo.service.js';
import { sendPaymentReceiptEmail } from '../lib/email.js';

export const DEFAULT_PLAN_SLUG = 'randomvibz-plus';

function getStripeClient(): Stripe | null {
  if (!config.STRIPE_SECRET_KEY) return null;
  return new Stripe(config.STRIPE_SECRET_KEY);
}

function getRazorpayClient(): Razorpay | null {
  if (!config.RAZORPAY_KEY_ID || !config.RAZORPAY_KEY_SECRET) return null;
  return new Razorpay({
    key_id: config.RAZORPAY_KEY_ID,
    key_secret: config.RAZORPAY_KEY_SECRET,
  });
}

export function getPaymentGatewayAvailability() {
  const stripeKey = config.STRIPE_SECRET_KEY?.trim() || '';
  const razorpayKeyId = config.RAZORPAY_KEY_ID?.trim() || '';
  const razorpaySecret = config.RAZORPAY_KEY_SECRET?.trim() || '';

  return {
    stripe: Boolean(stripeKey),
    razorpay: Boolean(razorpayKeyId && razorpaySecret),
    stripeMode: stripeKey
      ? stripeKey.startsWith('sk_live_') || stripeKey.startsWith('rk_live_')
        ? ('live' as const)
        : ('test' as const)
      : null,
    razorpayMode:
      razorpayKeyId && razorpaySecret
        ? razorpayKeyId.startsWith('rzp_live_')
          ? ('live' as const)
          : ('test' as const)
        : null,
  };
}

export async function getOrCreateMembershipConfig(prisma: PrismaClient) {
  let plan = await prisma.membershipConfig.upsert({
    where: { slug: DEFAULT_PLAN_SLUG },
    update: {},
    create: {
      slug: DEFAULT_PLAN_SLUG,
      pricePaiseInr: 20000,
    },
  });

  if (plan.pricePaiseInr === 79900) {
    plan = await prisma.membershipConfig.update({
      where: { id: plan.id },
      data: { pricePaiseInr: 20000 },
    });
  }

  return plan;
}

export async function syncMembershipExpiration(prisma: PrismaClient, userId: string) {
  const membership = await prisma.membership.findUnique({
    where: { userId },
  });

  if (!membership) return null;

  if (membership.status === MembershipStatus.ACTIVE && membership.currentPeriodEnd < new Date()) {
    const updated = await prisma.membership.update({
      where: { id: membership.id },
      data: {
        status: MembershipStatus.EXPIRED,
        cancelAtPeriodEnd: false,
      },
    });

    await prisma.user.updateMany({
      where: { id: userId },
      data: { isPlus: false },
    });

    await prisma.premiumFeatures.upsert({
      where: { userId },
      update: {
        premiumProfile: false,
        hdVideo: false,
        girlsOnlyMatching: false,
      },
      create: {
        userId,
        premiumProfile: false,
        hdVideo: false,
        girlsOnlyMatching: false,
      },
    });

    return updated;
  }

  return membership;
}

export async function getMembershipStatusForUser(prisma: PrismaClient, userId: string) {
  const [plan, membership, user] = await Promise.all([
    getOrCreateMembershipConfig(prisma),
    syncMembershipExpiration(prisma, userId),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        gender: true,
        genderConsentAt: true,
        isSuspended: true,
        isActive: true,
        isPlus: true,
        plusTier: true,
        plusExpiresAt: true,
      },
    }),
  ]);

  const isGuest = Boolean(user?.email?.endsWith('@guest.randomvibz.local'));
  const isActive =
    !isGuest &&
    Boolean(membership) &&
    membership!.status === MembershipStatus.ACTIVE &&
    membership!.currentPeriodEnd >= new Date();

  const girlsOnlyEligible =
    isActive &&
    plan.girlsOnlyEnabled &&
    user?.gender === GenderOption.FEMALE &&
    Boolean(user?.genderConsentAt);

  return {
    plan,
    isActive,
    isPlus: isActive,
    plusTier: isActive ? user?.plusTier ?? null : null,
    plusExpiresAt: isActive && membership ? membership.currentPeriodEnd.toISOString() : null,
    membership,
    entitlements: {
      premiumBadge: isActive && plan.premiumBadgeEnabled,
      premiumAppearance: isActive && plan.premiumAppearanceEnabled,
      enhancedVideoQuality: isActive && plan.enhancedVideoEnabled,
      girlsOnlyMatching: girlsOnlyEligible,
    },
    girlsOnlyEligible,
  };
}

export async function activateMembershipFromVerifiedPayment(
  prisma: PrismaClient,
  params: {
    userId: string;
    provider: PaymentProvider;
    providerSessionId?: string;
    providerPaymentId?: string;
    amountCents: number;
    currency: string;
    durationTier?: string;
    durationMs?: number;
    durationLabel?: string;
    externalCustomerId?: string;
    externalSubscriptionId?: string;
  }
) {
  const plan = await getOrCreateMembershipConfig(prisma);
  const now = new Date();
  let newlyActivated = false;
  let customerEmail: string | null = null;

  const result = await prisma.$transaction(async (tx) => {
    // Atomic idempotency guard: prevent double-grant on concurrent webhook/verify calls
    if (params.providerSessionId || params.providerPaymentId) {
      const orConds = [
        ...(params.providerSessionId ? [{ providerSessionId: params.providerSessionId }] : []),
        ...(params.providerPaymentId ? [{ providerPaymentId: params.providerPaymentId }] : []),
      ];
      const alreadySucceeded = await tx.paymentTransaction.findFirst({
        where: {
          status: PaymentStatus.SUCCEEDED,
          OR: orConds,
        },
      });
      if (alreadySucceeded) {
        const currentMembership = await tx.membership.findUnique({
          where: { userId: params.userId },
        });
        if (currentMembership) {
          return currentMembership;
        }
      }

      // Claim pending order atomically inside the transaction before extending plusExpiresAt
      if (params.providerSessionId) {
        const pendingMatch = await tx.paymentTransaction.findUnique({
          where: { providerSessionId: params.providerSessionId },
        });
        if (pendingMatch) {
          const claimed = await tx.paymentTransaction.updateMany({
            where: {
              id: pendingMatch.id,
              status: { not: PaymentStatus.SUCCEEDED },
            },
            data: {
              status: PaymentStatus.SUCCEEDED,
              ...(params.providerPaymentId ? { providerPaymentId: params.providerPaymentId } : {}),
              verifiedAt: now,
            },
          });
          if (claimed.count === 0) {
            const currentMembership = await tx.membership.findUnique({
              where: { userId: params.userId },
            });
            if (currentMembership) {
              return currentMembership;
            }
          }
        }
      }
    }

    const existingMembership = await tx.membership.findUnique({
      where: { userId: params.userId },
    });

    const baseDate =
      existingMembership &&
      existingMembership.status === MembershipStatus.ACTIVE &&
      existingMembership.currentPeriodEnd > now
        ? existingMembership.currentPeriodEnd
        : now;

    const effectiveDurationMs =
      params.durationMs && params.durationMs > 0
        ? params.durationMs
        : plan.billingIntervalDays * 24 * 60 * 60 * 1000;

    const nextPeriodEnd = new Date(baseDate.getTime() + effectiveDurationMs);
    const passDescription = params.durationLabel
      ? `${plan.name} (${params.durationLabel})`
      : `${plan.name} (${plan.billingIntervalDays} days)`;

    const membership = await tx.membership.upsert({
      where: { userId: params.userId },
      create: {
        userId: params.userId,
        status: MembershipStatus.ACTIVE,
        provider: params.provider,
        externalCustomerId: params.externalCustomerId,
        externalSubscriptionId: params.externalSubscriptionId,
        startedAt: now,
        currentPeriodStart: now,
        currentPeriodEnd: nextPeriodEnd,
        cancelAtPeriodEnd: false,
      },
      update: {
        status: MembershipStatus.ACTIVE,
        provider: params.provider,
        externalCustomerId: params.externalCustomerId ?? existingMembership?.externalCustomerId,
        externalSubscriptionId:
          params.externalSubscriptionId ?? existingMembership?.externalSubscriptionId,
        currentPeriodStart: now,
        currentPeriodEnd: nextPeriodEnd,
        cancelAtPeriodEnd: false,
        canceledAt: null,
      },
    });

    if (params.providerSessionId) {
      await tx.paymentTransaction.upsert({
        where: { providerSessionId: params.providerSessionId },
        create: {
          userId: params.userId,
          membershipId: membership.id,
          provider: params.provider,
          providerSessionId: params.providerSessionId,
          providerPaymentId: params.providerPaymentId,
          amountCents: params.amountCents,
          currency: params.currency,
          status: PaymentStatus.SUCCEEDED,
          description: passDescription,
          verifiedAt: now,
        },
        update: {
          membershipId: membership.id,
          providerPaymentId: params.providerPaymentId,
          status: PaymentStatus.SUCCEEDED,
          verifiedAt: now,
        },
      });
    } else if (params.providerPaymentId) {
      await tx.paymentTransaction.upsert({
        where: { providerPaymentId: params.providerPaymentId },
        create: {
          userId: params.userId,
          membershipId: membership.id,
          provider: params.provider,
          providerPaymentId: params.providerPaymentId,
          amountCents: params.amountCents,
          currency: params.currency,
          status: PaymentStatus.SUCCEEDED,
          description: passDescription,
          verifiedAt: now,
        },
        update: {
          membershipId: membership.id,
          status: PaymentStatus.SUCCEEDED,
          verifiedAt: now,
        },
      });
    }

    const user = await tx.user.update({
      where: { id: params.userId },
      data: {
        isPlus: true,
        plusTier: params.durationTier || '1M',
        plusExpiresAt: nextPeriodEnd,
      },
      select: { email: true, gender: true, genderConsentAt: true },
    });

    customerEmail = user.email;
    newlyActivated = true;

    await tx.premiumFeatures.upsert({
      where: { userId: params.userId },
      create: {
        userId: params.userId,
        premiumProfile: plan.premiumBadgeEnabled || plan.premiumAppearanceEnabled,
        hdVideo: plan.enhancedVideoEnabled,
        girlsOnlyMatching:
          plan.girlsOnlyEnabled &&
          user?.gender === GenderOption.FEMALE &&
          Boolean(user?.genderConsentAt),
      },
      update: {
        premiumProfile: plan.premiumBadgeEnabled || plan.premiumAppearanceEnabled,
        hdVideo: plan.enhancedVideoEnabled,
        girlsOnlyMatching:
          plan.girlsOnlyEnabled &&
          user?.gender === GenderOption.FEMALE &&
          Boolean(user?.genderConsentAt),
      },
    });

    return membership;
  });

  if (newlyActivated && customerEmail && !String(customerEmail).endsWith('@guest.randomvibz.local')) {
    const amountDisplay = new Intl.NumberFormat(
      params.currency.toUpperCase() === 'INR' ? 'en-IN' : 'en-US',
      {
        style: 'currency',
        currency: params.currency.toUpperCase(),
        maximumFractionDigits: params.currency.toUpperCase() === 'INR' ? 0 : 2,
      }
    ).format(params.amountCents / 100);

    void sendPaymentReceiptEmail({
      to: customerEmail,
      planName: plan.name,
      durationLabel: params.durationLabel || `${plan.billingIntervalDays} days`,
      amountDisplay,
      paymentId: params.providerPaymentId || params.providerSessionId || result.id,
      expiresAt: result.currentPeriodEnd,
    }).catch((err) => logger.warn({ err, userId: params.userId }, 'Failed sending Plus receipt email'));
  }

  return result;
}

export async function createCheckoutForUser(
  prisma: PrismaClient,
  user: { id: string; email: string },
  provider: PaymentProvider,
  countryCode = 'US',
  durationTier: MembershipDuration = '1M',
  paymentMethod: 'UPI' | 'CARD' | 'WALLET' = countryCode.toUpperCase() === 'IN' ? 'UPI' : 'CARD',
  frontendOrigin?: string
) {
  if (user.email.endsWith('@guest.randomvibz.local')) {
    throw Object.assign(
      new Error('Please sign in with your Email ID or Google account before purchasing RandomVibz Plus.'),
      { statusCode: 401, code: 'EMAIL_LOGIN_REQUIRED' }
    );
  }

  const plan = await getOrCreateMembershipConfig(prisma);

  if (!plan.isActive) {
    throw Object.assign(new Error('Membership purchases are currently paused'), {
      statusCode: 400,
      code: 'PLAN_INACTIVE',
    });
  }

  // Strictly lock amount, currency & pass duration on backend from verified request IP country + chosen duration
  const lockedPricing = computeCheckoutPricingForCountry(countryCode, durationTier);
  const lockedAmount = lockedPricing.amountSmallestUnit;
  const lockedCurrency = lockedPricing.currency;
  const txMetadata: Prisma.InputJsonValue = {
    durationTier,
    durationMs: lockedPricing.durationMs,
    durationLabel: lockedPricing.durationLabel,
    paymentMethod,
    countryCode: countryCode.toUpperCase(),
  };

  if (provider === PaymentProvider.STRIPE) {
    const stripe = getStripeClient();
    if (!stripe) {
      throw Object.assign(
        new Error('Stripe credentials are not configured on the server'),
        { statusCode: 503, code: 'PAYMENT_GATEWAY_NOT_CONFIGURED' }
      );
    }

    const safeReturnBase =
      frontendOrigin && isOriginAllowed(frontendOrigin)
        ? frontendOrigin.replace(/\/+$/, '')
        : getPrimaryFrontendUrl();

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: user.email,
      billing_address_collection: 'auto',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: lockedCurrency.toLowerCase(),
            unit_amount: lockedAmount,
            product_data: {
              name: `${plan.name} — ${lockedPricing.durationLabel}`,
              description: plan.description,
            },
          },
        },
      ],
      metadata: {
        userId: user.id,
        planSlug: plan.slug,
        countryCode: countryCode.toUpperCase(),
        durationTier,
        durationMs: String(lockedPricing.durationMs),
        durationLabel: lockedPricing.durationLabel,
      },
      success_url: `${safeReturnBase}/payment?provider=STRIPE&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${safeReturnBase}/payment?canceled=1`,
    });

    await prisma.paymentTransaction.create({
      data: {
        userId: user.id,
        provider: PaymentProvider.STRIPE,
        providerSessionId: session.id,
        amountCents: lockedAmount,
        currency: lockedCurrency,
        status: PaymentStatus.PENDING,
        description: `${plan.name} (${lockedPricing.durationLabel})`,
        metadata: txMetadata,
      },
    });

    return {
      provider: PaymentProvider.STRIPE,
      sessionId: session.id,
      checkoutUrl: session.url,
      amount: lockedAmount,
      currency: lockedCurrency,
      durationTier,
      durationLabel: lockedPricing.durationLabel,
    };
  }

  // Razorpay order creation (supports UPI PhonePe/GPay/Paytm & INR cards in India, plus International USD cards)
  const razorpay = getRazorpayClient();
  if (!razorpay) {
    throw Object.assign(
      new Error('Razorpay credentials are not configured on the server'),
      { statusCode: 503, code: 'PAYMENT_GATEWAY_NOT_CONFIGURED' }
    );
  }

  const order = await razorpay.orders.create({
    amount: lockedAmount,
    currency: lockedCurrency,
    receipt: `rv_${user.id.slice(-8)}_${Date.now()}`,
    notes: {
      userId: user.id,
      planSlug: plan.slug,
      countryCode: countryCode.toUpperCase(),
      durationTier,
      durationLabel: lockedPricing.durationLabel,
      paymentMethod,
    },
  });

  await prisma.paymentTransaction.create({
    data: {
      userId: user.id,
      provider: PaymentProvider.RAZORPAY,
      providerSessionId: order.id,
      amountCents: lockedAmount,
      currency: lockedCurrency,
      status: PaymentStatus.PENDING,
      description: `${plan.name} (${lockedPricing.durationLabel})`,
      metadata: txMetadata,
    },
  });

  return {
    provider: PaymentProvider.RAZORPAY,
    orderId: order.id,
    amount: lockedAmount,
    currency: lockedCurrency,
    keyId: config.RAZORPAY_KEY_ID,
    durationTier,
    durationLabel: lockedPricing.durationLabel,
    preferredMethod: paymentMethod,
    customerEmail: user.email,
  };
}

export async function verifyStripePaymentForUser(
  prisma: PrismaClient,
  userId: string,
  sessionId: string
) {
  const stripe = getStripeClient();
  if (!stripe) {
    throw Object.assign(
      new Error('Stripe credentials are not configured on the server'),
      { statusCode: 503, code: 'PAYMENT_GATEWAY_NOT_CONFIGURED' }
    );
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.metadata?.userId && session.metadata.userId !== userId) {
    throw Object.assign(new Error('Checkout session does not belong to current user'), {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (session.payment_status !== 'paid') {
    throw Object.assign(new Error('Payment has not completed yet'), {
      statusCode: 402,
      code: 'PAYMENT_NOT_COMPLETED',
    });
  }

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  const metaDurationTier = session.metadata?.durationTier || undefined;
  const metaDurationMs = session.metadata?.durationMs ? Number(session.metadata.durationMs) : undefined;
  const metaDurationLabel = session.metadata?.durationLabel || undefined;

  return activateMembershipFromVerifiedPayment(prisma, {
    userId,
    provider: PaymentProvider.STRIPE,
    providerSessionId: session.id,
    providerPaymentId: paymentIntentId,
    amountCents: session.amount_total ?? 999,
    currency: (session.currency || 'usd').toUpperCase(),
    durationTier: metaDurationTier,
    durationMs: metaDurationMs,
    durationLabel: metaDurationLabel,
    externalCustomerId:
      typeof session.customer === 'string' ? session.customer : undefined,
  });
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function verifyRazorpayPaymentForUser(
  prisma: PrismaClient,
  userId: string,
  params: { orderId: string; paymentId: string; signature: string }
) {
  if (!config.RAZORPAY_KEY_SECRET) {
    throw Object.assign(
      new Error('Razorpay credentials are not configured on the server'),
      { statusCode: 503, code: 'PAYMENT_GATEWAY_NOT_CONFIGURED' }
    );
  }

  const valid = verifyRazorpaySignature(
    params.orderId,
    params.paymentId,
    params.signature,
    config.RAZORPAY_KEY_SECRET
  );

  if (!valid) {
    throw Object.assign(new Error('Invalid payment signature'), {
      statusCode: 400,
      code: 'INVALID_PAYMENT_SIGNATURE',
    });
  }

  const pendingTx = await prisma.paymentTransaction.findUnique({
    where: { providerSessionId: params.orderId },
  });

  if (!pendingTx || pendingTx.userId !== userId) {
    throw Object.assign(new Error('Payment order not found for user'), {
      statusCode: 404,
      code: 'ORDER_NOT_FOUND',
    });
  }

  const meta = (pendingTx.metadata ?? {}) as {
    durationTier?: string;
    durationMs?: number;
    durationLabel?: string;
  };

  return activateMembershipFromVerifiedPayment(prisma, {
    userId,
    provider: PaymentProvider.RAZORPAY,
    providerSessionId: params.orderId,
    providerPaymentId: params.paymentId,
    amountCents: pendingTx.amountCents,
    currency: pendingTx.currency,
    durationTier: meta.durationTier,
    durationMs: typeof meta.durationMs === 'number' ? meta.durationMs : undefined,
    durationLabel: meta.durationLabel,
  });
}

export async function handleStripeWebhookEvent(
  prisma: PrismaClient,
  rawBody: Buffer,
  signature: string
) {
  const stripe = getStripeClient();
  if (!stripe || !config.STRIPE_WEBHOOK_SECRET) {
    throw Object.assign(new Error('Stripe webhook verification not configured'), {
      statusCode: 503,
      code: 'WEBHOOK_NOT_CONFIGURED',
    });
  }

  const event = stripe.webhooks.constructEvent(
    rawBody,
    signature,
    config.STRIPE_WEBHOOK_SECRET
  );

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.userId;
    if (userId && session.payment_status === 'paid') {
      const metaDurationMs = session.metadata?.durationMs
        ? Number(session.metadata.durationMs)
        : undefined;
      await activateMembershipFromVerifiedPayment(prisma, {
        userId,
        provider: PaymentProvider.STRIPE,
        providerSessionId: session.id,
        providerPaymentId:
          typeof session.payment_intent === 'string'
            ? session.payment_intent
            : undefined,
        amountCents: session.amount_total ?? 999,
        currency: (session.currency || 'usd').toUpperCase(),
        durationTier: session.metadata?.durationTier || undefined,
        durationMs: metaDurationMs,
        durationLabel: session.metadata?.durationLabel || undefined,
      });
    }
  } else {
    logger.debug({ eventType: event.type }, 'Unhandled Stripe webhook event');
  }

  return { received: true, type: event.type };
}
