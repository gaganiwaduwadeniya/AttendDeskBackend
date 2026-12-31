import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

function parseSender(fromValue) {
  const match = fromValue.match(/^(.*)<([^<>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^"|"$/g, '') || 'AttendDesk',
      email: match[2].trim(),
    };
  }
  return { name: 'AttendDesk', email: fromValue.trim() };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendTemporaryPasswordEmail({
  to,
  fullName,
  employeeId,
  temporaryPassword,
  isReset = false,
}) {
  logger.info('EMAIL', 'Preparing to send temporary password email', {
    to,
    employeeId,
    isReset,
    hasBrevoApiKey: Boolean(env.brevoApiKey),
    brevoKeyPrefix: env.brevoApiKey ? env.brevoApiKey.slice(0, 8) : '(empty)',
    brevoKeyLength: env.brevoApiKey ? env.brevoApiKey.length : 0,
    emailFrom: env.emailFrom || '(empty)',
  });

  if (!env.brevoApiKey || !env.emailFrom) {
    logger.warn('EMAIL', 'Skipping email: BREVO_API_KEY or EMAIL_FROM is missing');
    return { sent: false, reason: 'Email is not configured on the server.' };
  }

  const sender = parseSender(env.emailFrom);
  logger.debug('EMAIL', 'Parsed sender', sender);
  const subject = isReset
    ? 'Your AttendDesk password has been reset'
    : 'Welcome to AttendDesk!';

  const introText = isReset
    ? 'Your HR administrator has reset your AttendDesk password.'
    : `Your AttendDesk employee account (${employeeId}) has been created.`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.5; max-width: 520px;">
      <p>Hello ${escapeHtml(fullName)},</p>
      <p>${escapeHtml(introText)}</p>
      <p>Use this temporary password to sign in:</p>
      <p style="font-family: monospace; font-size: 16px; font-weight: bold; background: #f1f5f9; padding: 12px 16px; border-radius: 6px; display: inline-block;">
        ${escapeHtml(temporaryPassword)}
      </p>
      <p>You will be required to change this password when you log in.</p>
      <p style="color: #64748b; font-size: 12px;">If you did not expect this message, please contact your HR administrator.</p>
    </div>
  `.trim();

  const textContent = [
    `Hello ${fullName},`,
    '',
    introText,
    `Temporary password: ${temporaryPassword}`,
    '',
    'You will be required to change this password when you log in.',
  ].join('\n');

  try {
    logger.info('EMAIL', 'Calling Brevo API POST https://api.brevo.com/v3/smtp/email', {
      sender,
      to: [{ email: to, name: fullName }],
      subject,
    });
    const startedAt = Date.now();
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'api-key': env.brevoApiKey,
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to, name: fullName }],
        subject,
        htmlContent,
        textContent,
      }),
      signal: AbortSignal.timeout(8000),
    });

    const elapsedMs = Date.now() - startedAt;
    const responseBody = await response.text().catch(() => '');

    if (!response.ok) {
      logger.error('EMAIL', `Brevo API error (${response.status}) after ${elapsedMs}ms`, {
        status: response.status,
        statusText: response.statusText,
        body: responseBody,
      });
      return { sent: false, reason: 'Email service rejected the request.' };
    }

    logger.info('EMAIL', `Brevo API success (${response.status}) in ${elapsedMs}ms`, {
      body: responseBody,
    });
    return { sent: true, reason: null };
  } catch (error) {
    logger.error('EMAIL', 'Brevo API request failed', {
      name: error?.name,
      message: error?.message,
      cause: error?.cause?.message || error?.cause || null,
    });
    return { sent: false, reason: 'Could not reach the email service.' };
  }
}
