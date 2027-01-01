import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;
// Excludes visually ambiguous characters (0, O, 1, l, I)
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const ALL = UPPER + LOWER + DIGITS;

function pickRandomChar(alphabet) {
  return alphabet[crypto.randomInt(0, alphabet.length)];
}

export function generateTemporaryPassword(length = 12) {
  const chars = [pickRandomChar(UPPER), pickRandomChar(LOWER), pickRandomChar(DIGITS)];
  while (chars.length < length) {
    chars.push(pickRandomChar(ALL));
  }

  // Fisher-Yates shuffle using crypto.randomInt so required character classes are not predictable
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function comparePassword(plainPassword, passwordHash) {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function hashSetupToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function issueSetup() {
  const token = crypto.randomBytes(32).toString('hex');
  const temporaryExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return { token, setupTokenHash: hashSetupToken(token), temporaryExpiresAt };
}
