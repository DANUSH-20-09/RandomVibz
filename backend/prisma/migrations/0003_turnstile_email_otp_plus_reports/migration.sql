-- Non-destructive migration for Cloudflare Turnstile + Mail ID OTP + Plus columns + Moderation IP hash

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "is_plus" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "plus_tier" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "plus_expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMP(3);

ALTER TABLE "Report"
  ADD COLUMN IF NOT EXISTS "ip_hash" VARCHAR(64);

CREATE TABLE IF NOT EXISTS "email_otps" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "code_hash" VARCHAR(64) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "ip_hash" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "email_otps_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "email_otps_email_created_at_idx" ON "email_otps"("email", "created_at");
CREATE INDEX IF NOT EXISTS "email_otps_expires_at_idx" ON "email_otps"("expires_at");
