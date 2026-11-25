const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { clean } = require('xss-clean/lib/xss');

// xss-clean's default middleware reassigns req.query, which is read-only in Express 5.
const xss = () => (req, res, next) => {
  if (req.body) {
    req.body = clean(req.body);
  }
  next();
};

// Basic rate limiter
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1500, // Limit each IP to 1500 requests per `window` (here, per 15 minutes)
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests from this IP, please try again after 15 minutes'
});

// Stricter rate limiter for auth routes
const authLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 1000, // Limit each IP to 1000 requests per windowMs for auth routes
  message: 'Too many login attempts from this IP, please try again after an hour'
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.OTP_IP_MAX) || 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP requests. Try again later.' },
});

module.exports = {
  helmet: helmet(),
  xss: xss(),
  limiter,
  authLimiter,
  otpLimiter,
};
