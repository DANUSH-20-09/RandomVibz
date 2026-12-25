// Random Vibz Backend - Email Delivery Service (Resend + Brevo HTTPS APIs + SMTP Fallback + Safe Dev Log)
import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text: string;
  devOtpCode?: string;
}

export class EmailDeliveryError extends Error {
  statusCode: number;
  code: string;
  userMessage: string;
  providerDetail?: string;

  constructor(params: {
    message: string;
    userMessage: string;
    statusCode: number;
    code: string;
    providerDetail?: string;
  }) {
    super(params.message);
    this.name = 'EmailDeliveryError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.userMessage = params.userMessage;
    this.providerDetail = params.providerDetail;
  }
}

export function parseEmailFromAddress(rawFrom: string): { name: string; email: string } {
  const trimmed = rawFrom.trim();
  const angleMatch = trimmed.match(/^(?:"?([^"]*)"?\s*)?<([^>\s]+@[^>\s]+)>$/);
  if (angleMatch) {
    return {
      name: angleMatch[1]?.trim() || 'RandomVibz',
      email: angleMatch[2].trim(),
    };
  }
  if (trimmed.includes('@')) {
    return { name: 'RandomVibz', email: trimmed };
  }
  return { name: 'RandomVibz', email: 'noreply@randomvibz.com' };
}

export async function sendEmail(
  params: SendEmailParams
): Promise<{ provider: 'resend' | 'brevo' | 'smtp' | 'dev-log' }> {
  const from = config.EMAIL_FROM?.trim() || 'RandomVibz <noreply@randomvibz.com>';
  const resendKey = config.RESEND_API_KEY?.trim();

  if (resendKey) {
    let res: Response;
    try {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (networkErr) {
      console.error('[OTP_SEND_ERROR] Resend network error:', networkErr);
      throw new EmailDeliveryError({
        message: 'Network failure reaching Resend API',
        userMessage: 'Could not reach the email delivery service. Please try again shortly.',
        statusCode: 502,
        code: 'EMAIL_NETWORK_ERROR',
        providerDetail: networkErr instanceof Error ? networkErr.message : String(networkErr),
      });
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[OTP_SEND_ERROR] Resend rejected request:', res.status, errText.slice(0, 300));
      logger.error({ status: res.status, from, body: errText.slice(0, 300) }, 'Resend email delivery failed');

      if (res.status === 429) {
        throw new EmailDeliveryError({
          message: 'Resend rate limit exceeded',
          userMessage: 'Too many OTP requests — try again in 1 minute.',
          statusCode: 429,
          code: 'OTP_RATE_LIMITED',
          providerDetail: errText.slice(0, 200),
        });
      }

      const isConfigIssue =
        res.status === 401 ||
        res.status === 403 ||
        res.status === 422 ||
        /verify|domain|api key|unauthorized|forbidden/i.test(errText);
      if (isConfigIssue) {
        throw new EmailDeliveryError({
          message: `Resend rejected sender or API key (${res.status})`,
          userMessage:
            'Email sender configuration needs attention on the server (verify EMAIL_FROM domain and RESEND_API_KEY).',
          statusCode: 502,
          code: 'EMAIL_PROVIDER_CONFIG_ERROR',
          providerDetail: errText.slice(0, 200),
        });
      }

      throw new EmailDeliveryError({
        message: `Resend API error (${res.status})`,
        userMessage: 'Unable to send verification email right now. Please try again shortly.',
        statusCode: 502,
        code: 'EMAIL_DELIVERY_FAILED',
        providerDetail: errText.slice(0, 200),
      });
    }

    return { provider: 'resend' };
  }

  const brevoKey = config.BREVO_API_KEY?.trim();
  if (brevoKey) {
    const sender = parseEmailFromAddress(from);
    let res: Response;
    try {
      res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender,
          to: [{ email: params.to }],
          subject: params.subject,
          htmlContent: params.html,
          textContent: params.text,
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (networkErr) {
      console.error('[OTP_SEND_ERROR] Brevo network error:', networkErr);
      throw new EmailDeliveryError({
        message: 'Network failure reaching Brevo API',
        userMessage: 'Could not reach the email delivery service. Please try again shortly.',
        statusCode: 502,
        code: 'EMAIL_NETWORK_ERROR',
        providerDetail: networkErr instanceof Error ? networkErr.message : String(networkErr),
      });
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[OTP_SEND_ERROR] Brevo rejected request:', res.status, errText.slice(0, 300));
      logger.error({ status: res.status, sender: sender.email, body: errText.slice(0, 300) }, 'Brevo email delivery failed');

      if (res.status === 429) {
        throw new EmailDeliveryError({
          message: 'Brevo rate limit exceeded',
          userMessage: 'Too many OTP requests — try again in 1 minute.',
          statusCode: 429,
          code: 'OTP_RATE_LIMITED',
          providerDetail: errText.slice(0, 200),
        });
      }

      if (res.status === 401 || res.status === 403 || res.status === 400) {
        throw new EmailDeliveryError({
          message: `Brevo rejected sender or API key (${res.status})`,
          userMessage:
            'Email sender configuration needs attention on the server (verify EMAIL_FROM sender and BREVO_API_KEY).',
          statusCode: 502,
          code: 'EMAIL_PROVIDER_CONFIG_ERROR',
          providerDetail: errText.slice(0, 200),
        });
      }

      throw new EmailDeliveryError({
        message: `Brevo API error (${res.status})`,
        userMessage: 'Unable to send verification email right now. Please try again shortly.',
        statusCode: 502,
        code: 'EMAIL_DELIVERY_FAILED',
        providerDetail: errText.slice(0, 200),
      });
    }

    return { provider: 'brevo' };
  }

  const smtpHost = config.SMTP_HOST?.trim();
  const smtpUser = config.SMTP_USER?.trim();
  const smtpPass = config.SMTP_PASS?.trim();

  if (smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: config.SMTP_PORT || 587,
      secure: (config.SMTP_PORT || 587) === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });

    return { provider: 'smtp' };
  }

  if (config.NODE_ENV !== 'production') {
    logger.info(
      {
        to: params.to,
        subject: params.subject,
        ...(params.devOtpCode ? { devOtpCode: params.devOtpCode } : {}),
      },
      '📧 [DEV EMAIL LOG] Email service keys unset; logged locally'
    );
    return { provider: 'dev-log' };
  }

  throw new EmailDeliveryError({
    message: 'Email delivery service is not configured on the server.',
    userMessage: 'Email service is not configured yet. Please add RESEND_API_KEY or BREVO_API_KEY on the server.',
    statusCode: 503,
    code: 'EMAIL_SERVICE_NOT_CONFIGURED',
  });
}

export async function sendOtpEmail(params: {
  to: string;
  code: string;
  expiresInMinutes: number;
}) {
  const safeCode = params.code.replace(/[^0-9]/g, '');
  const subject = `${safeCode} is your RandomVibz verification code`;
  const text = `Your RandomVibz 6-digit Mail ID verification code is ${safeCode}. It expires in ${params.expiresInMinutes} minutes. Never share this code with anyone.`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border-radius:16px;background:#f8f7f3;color:#151515;border:1px solid #e4e4e2;">
      <h2 style="margin:0 0 8px;font-size:20px;">Verify your Mail ID on RandomVibz</h2>
      <p style="margin:0 0 20px;font-size:14px;color:#4b5058;">Enter this 6-digit code to sign in, protect your display name, or unlock &amp; restore RandomVibz Plus across devices:</p>
      <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px;border-radius:12px;background:#ffffff;border:1px solid #e4e4e2;color:#7c5ce6;">${safeCode}</div>
      <p style="margin:18px 0 0;font-size:12px;color:#6c727a;">Expires in ${params.expiresInMinutes} minutes. If you did not request this code, you can ignore this email.</p>
    </div>
  `;

  return sendEmail({
    to: params.to,
    subject,
    html,
    text,
    devOtpCode: safeCode,
  });
}

export async function sendPaymentReceiptEmail(params: {
  to: string;
  planName: string;
  durationLabel: string;
  amountDisplay: string;
  paymentId: string;
  expiresAt: Date;
}) {
  const subject = `RandomVibz Plus Activated (${params.durationLabel})`;
  const expiresText = params.expiresAt.toUTCString();
  const text = `Thank you for upgrading to ${params.planName} (${params.durationLabel}). Amount: ${params.amountDisplay}. Payment Reference: ${params.paymentId}. Active until: ${expiresText}.`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border-radius:16px;background:#f8f7f3;color:#151515;border:1px solid #e4e4e2;">
      <h2 style="margin:0 0 8px;font-size:20px;">RandomVibz Plus Receipt</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#4b5058;">Your membership pass is active.</p>
      <table style="width:100%;font-size:13px;border-collapse:collapse;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e2;">
        <tr><td style="padding:10px 14px;color:#6c727a;">Pass</td><td style="padding:10px 14px;font-weight:700;">${params.planName} (${params.durationLabel})</td></tr>
        <tr><td style="padding:10px 14px;color:#6c727a;">Amount Paid</td><td style="padding:10px 14px;font-weight:700;">${params.amountDisplay}</td></tr>
        <tr><td style="padding:10px 14px;color:#6c727a;">Payment Ref</td><td style="padding:10px 14px;font-family:monospace;">${params.paymentId}</td></tr>
        <tr><td style="padding:10px 14px;color:#6c727a;">Expires</td><td style="padding:10px 14px;">${expiresText}</td></tr>
      </table>
    </div>
  `;

  return sendEmail({
    to: params.to,
    subject,
    html,
    text,
  });
}
