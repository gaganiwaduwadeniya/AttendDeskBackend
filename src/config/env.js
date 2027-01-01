import dotenv from 'dotenv';
import { IANAZone } from 'luxon';
import { z } from 'zod';

dotenv.config();

const origin = z.string().url().refine(value => {
  try {
    const parsed = new URL(value);
    return parsed.origin === value && ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}, 'Provide just the origin, without path or trailing slash.');

export function readConfig(input) {
  const production = input.NODE_ENV === 'production';
  const config = z.object({
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
    MONGODB_URI: z.string().trim().regex(/^mongodb(\+srv)?:\/\//),
    JWT_SECRET: z.string().trim().min(32),
    JWT_EXPIRES_IN: z.string().trim().regex(/^[1-9]\d{0,4}[smhd]$/),
    APP_TIMEZONE: z.string().trim().refine(zone => IANAZone.isValidZone(zone)).default('Asia/Colombo'),
    APP_ORIGIN: production ? origin.refine(url => url.startsWith('https://')) : origin.default('http://localhost:5173'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  }).safeParse(input);
  if (!config.success) {
    const invalid = config.error.issues.map(issue => issue.path.join('.'));
    throw new Error('Missing or invalid configuration for ' + invalid.join(', ') + '. See backend/README.md.');
  }
  const data = config.data;
  const ttl = data.JWT_EXPIRES_IN;
  const seconds = Number(ttl.slice(0, -1)) * { s: 1, m: 60, h: 3600, d: 86400 }[ttl.at(-1)];
  if (seconds > 7 * 86400) throw new Error('JWT_EXPIRES_IN must be at most 7 days.');
  return {
    port: data.PORT, nodeEnv: data.NODE_ENV, isProduction: production,
    mongodbUri: data.MONGODB_URI, jwtSecret: data.JWT_SECRET, jwtExpiresIn: ttl,
    appTimezone: data.APP_TIMEZONE, appOrigin: data.APP_ORIGIN, trustProxyHops: data.TRUST_PROXY_HOPS,
    brevoApiKey: input.BREVO_API_KEY?.trim() || '', emailFrom: input.EMAIL_FROM?.trim() || '',
  };
}

export const env = readConfig(process.env);
