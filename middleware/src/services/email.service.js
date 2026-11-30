import { ENV } from '../config/env.js';

/**
 * Send a 6-digit password reset OTP email via Resend REST API.
 * Falls back to a console notice in non-production if RESEND_API_KEY is not configured.
 */
export async function sendPasswordResetOtpEmail({ to, otp, recipientName = 'there' }) {
  const safeName = String(recipientName || 'there').replace(/[<>]/g, '');
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; color: #0f172a;">Reset Your GYMEZY Password</h2>
      <p style="margin: 0 0 16px; color: #475569; font-size: 14px; line-height: 1.5;">
        Hi ${safeName}, use the 6-digit verification code below to reset your password. This code expires in <strong>10 minutes</strong>.
      </p>
      <div style="background: #f1f5f9; border-radius: 8px; padding: 16px; text-align: center; letter-spacing: 6px; font-size: 28px; font-weight: 800; color: #003882; margin-bottom: 16px;">
        ${otp}
      </div>
      <p style="margin: 0; color: #64748b; font-size: 12px;">
        If you didn't request this, you can safely ignore this email. Your password will remain unchanged.
      </p>
    </div>
  `;

  if (!ENV.RESEND_API_KEY) {
    if (ENV.IS_PRODUCTION) {
      throw new Error('RESEND_API_KEY is not configured.');
    }
    console.warn(`[EMAIL DEV FALLBACK] RESEND_API_KEY not set. Password reset OTP for ${to}: ${otp}`);
    return { id: 'dev-fallback', mocked: true };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ENV.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: ENV.RESEND_FROM_EMAIL,
      to: [to],
      subject: 'Your GYMEZY Password Reset Code',
      html,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message || `Resend API error (${response.status})`);
  }
  return data;
}
