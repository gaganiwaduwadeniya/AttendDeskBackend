import rateLimit from 'express-rate-limit';

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return email ? `email:${email}` : `ip:${req.ip}`;
  },
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many failed login attempts for this account. Please try again in 15 minutes.',
    });
  },
});
