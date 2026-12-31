import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { AUTH_COOKIE_NAME, clearAuthCookie, verifyAuthToken } from '../utils/jwt.js';

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    return next(new AppError(401, 'Authentication required. Please log in.'));
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch {
    clearAuthCookie(res);
    return next(new AppError(401, 'Session expired or invalid. Please log in again.'));
  }

  if (typeof payload.sub !== 'string' || typeof payload.tokenVersion !== 'number') {
    clearAuthCookie(res);
    return next(new AppError(401, 'Invalid session token. Please log in again.'));
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.tokenVersion) {
    clearAuthCookie(res);
    return next(new AppError(401, 'Session is no longer valid. Please log in again.'));
  }

  req.user = user;
  return next();
}

export function enforcePasswordChange(req, _res, next) {
  if (req.user?.mustChangePassword) {
    return next(
      new AppError(403, 'You must change your temporary password before accessing this resource.')
    );
  }
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action.'));
    }
    return next();
  };
}

export function verifyOriginOnStateChange(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  if (!origin) {
    return next();
  }

  try {
    const originHost = new URL(origin).host;
    const targetHost = req.get('x-forwarded-host') || req.get('host');
    // Allow same-host requests and proxied dev/Vercel origins
    if (originHost === targetHost || req.get('x-requested-with') === 'XMLHttpRequest') {
      return next();
    }
  } catch {
    return next(new AppError(403, 'Invalid request origin.'));
  }

  return next(new AppError(403, 'Cross-origin state-changing request blocked.'));
}
