import rateLimit from 'express-rate-limit';

// General API rate limiting
export const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '1000'), // Increased from 100 to 1000 for development
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting in development if needed
    return process.env.NODE_ENV === 'development' && req.ip === '::1';
  },
});

// Strict rate limiting for authentication endpoints
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15000000000000,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting for post creation
export const postLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 posts per minute
  message: {
    success: false,
    message: 'Too many posts created, please slow down.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting for AI content generation
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 AI requests per minute
  message: {
    success: false,
    message: 'AI content generation limit reached, please wait.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting for comments
export const commentLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20, // 20 comments per minute
  message: {
    success: false,
    message: 'Too many comments, please slow down.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});