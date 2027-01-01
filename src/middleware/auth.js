import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/jwt.js';

export async function requireAuth(req, _res, next) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    return next(new AppError(401, 'Authentication required. Please log in.'));
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch {
    return next(new AppError(401, 'Session expired or invalid. Please log in again.'));
  }

  if (typeof payload.sub !== 'string' || typeof payload.tokenVersion !== 'number') {
    return next(new AppError(401, 'Invalid session token. Please log in again.'));
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.tokenVersion) {
    return next(new AppError(401, 'Session is no longer valid. Please log in again.'));
  }

  // A tab can outlive its cookie. The client reference is a consistency check only.
  if (req.originalUrl.split('?')[0] !== '/api/auth/me' &&
      req.get('x-attenddesk-session') !== `${user._id}.${user.tokenVersion}`) {
    return next(new AppError(401, 'The active account changed. Sign in again before continuing.'));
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

  if (req.get('origin') !== env.appOrigin || req.get('x-requested-with') !== 'XMLHttpRequest') {
    return next(new AppError(403, 'Request origin rejected. Check the configured application origin.'));
  }
  return next();
}
