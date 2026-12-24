// Random Vibz Backend - Email Delivery Service (Resend + SMTP Fallback + Safe Dev Log)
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

export async function sendEmail(params: SendEmailParams): Promise<{ provider: 'resend' | 'smtp' | 'dev-log' }> {
  const from = config.EMAIL_FROM || 'RandomVibz <noreply@randomvibz.com>';
  const resendKey = config.RESEND_API_KEY?.trim();

  if (resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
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

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      logger.error({ status: res.status, body: errText.slice(0, 200) }, 'Resend email delivery failed');
      throw new Error('Failed to send verification email via Resend');
    }

    return { provider: 'resend' };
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

  throw Object.assign(
    new Error('Email delivery service is not configured on the server.'),
    { statusCode: 503, code: 'EMAIL_SERVICE_NOT_CONFIGURED' }
  );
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
