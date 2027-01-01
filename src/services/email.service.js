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

export async function sendSetupEmail({ to, fullName, token, isReset = false }) {
  if (!env.brevoApiKey || !env.emailFrom) {
    return { sent: false, reason: 'Email is not configured on the server.' };
  }

  const sender = parseSender(env.emailFrom);
  const subject = isReset ? 'Reset your AttendDesk password' : 'Set up your AttendDesk account';
  const url = `${env.appOrigin}/set-password#${token}`;
  const textContent = [
    subject,
    'Choose a password using this one-use link within 24 hours.',
    url,
    'If you did not expect this email, contact your HR administrator.',
  ].join('\n');
  try {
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
        textContent,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      logger.warn('EMAIL', 'Setup email declined', { status: response.status });
      return { sent: false, reason: 'Email service rejected the request.' };
    }
    return { sent: true, reason: null };
  } catch {
    logger.warn('EMAIL', 'Setup email delivery could not be confirmed');
    return { sent: false, reason: 'Could not confirm delivery.' };
  }
}
