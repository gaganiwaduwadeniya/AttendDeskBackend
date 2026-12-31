import dotenv from 'dotenv';
import { IANAZone } from 'luxon';

dotenv.config();

const REQUIRED_VARS = [
  'MONGODB_URI',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
];

const missing = REQUIRED_VARS.filter((key) => !process.env[key]?.trim());

if (missing.length > 0) {
  console.error(
    `Startup failed: missing required environment variable(s): ${missing.join(', ')}. ` +
      'Copy backend/.env.example to backend/.env and fill in the values.'
  );
  process.exit(1);
}

const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Startup failed: PORT must be a valid number (got "${process.env.PORT}").`);
  process.exit(1);
}

const appTimezone = process.env.APP_TIMEZONE?.trim() || 'Asia/Colombo';
if (!IANAZone.isValidZone(appTimezone)) {
  console.error(`Startup failed: APP_TIMEZONE "${appTimezone}" is not a valid IANA timezone.`);
  process.exit(1);
}

const jwtSecret = process.env.JWT_SECRET.trim();
if (jwtSecret.length < 16) {
  console.error('Startup failed: JWT_SECRET must be at least 16 characters long.');
  process.exit(1);
}

export const env = {
  port,
  nodeEnv: process.env.NODE_ENV?.trim() || 'development',
  isProduction: process.env.NODE_ENV?.trim() === 'production',
  mongodbUri: process.env.MONGODB_URI.trim(),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN.trim(),
  appTimezone,
  adminEmail: process.env.ADMIN_EMAIL.trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD,
  // Optional Brevo HTTP API settings for sending temporary password emails
  brevoApiKey: process.env.BREVO_API_KEY?.trim() || '',
  emailFrom: process.env.EMAIL_FROM?.trim() || '',
};
