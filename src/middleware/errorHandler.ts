import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export interface ApiError extends Error {
  statusCode?: number;
  errors?: Record<string, string[]>;
}

export const errorHandler = (
  error: ApiError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  logger.error('Error occurred:', {
    message: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    body: req.body,
    params: req.params,
    query: req.query,
  });

  // Default error response
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Internal Server Error';
  let errors = error.errors;

  // Handle specific error types - preserve custom messages
  if (error.name === 'ValidationError') {
    statusCode = 400;
    if (!message || message === 'ValidationError') message = 'Validation failed';
  } else if (error.name === 'UnauthorizedError') {
    statusCode = 401;
    // Preserve the custom message (e.g., "Invalid credentials") if it's a custom message
    // Only use default if message is empty or is the default error name
    if (!message || message === 'UnauthorizedError') {
      message = 'Unauthorized';
    }
    // Otherwise keep the custom message like "Invalid credentials"
  } else if (error.name === 'ForbiddenError') {
    statusCode = 403;
    if (!message || message === 'ForbiddenError') message = 'Forbidden';
  } else if (error.name === 'NotFoundError') {
    statusCode = 404;
    if (!message || message === 'NotFoundError') message = 'Resource not found';
  } else if (error.name === 'ConflictError') {
    statusCode = 409;
    if (!message || message === 'ConflictError') message = 'Resource conflict';
  }

  // Don't expose internal errors in production
  if (process.env.NODE_ENV === 'production' && statusCode === 500) {
    message = 'Internal Server Error';
    errors = undefined;
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors && { errors }),
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
  });
};

// 404 handler
export const notFoundHandler = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
};

// Async error handler wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Custom error classes
export class ValidationError extends Error {
  statusCode = 400;
  constructor(message: string, public errors?: Record<string, string[]>) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class UnauthorizedError extends Error {
  statusCode = 401;
  constructor(message: string = 'Unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  statusCode = 403;
  constructor(message: string = 'Forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends Error {
  statusCode = 404;
  constructor(message: string = 'Resource not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends Error {
  statusCode = 409;
  constructor(message: string = 'Resource conflict') {
    super(message);
    this.name = 'ConflictError';
  }
}