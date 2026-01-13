import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { logger } from '../utils/logger';

// =======================
// Validation Schemas
// =======================

// User validation schemas
export const registerSchema = z.object({
  email: z.string().email('Invalid email format'),
  username: z.string()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be less than 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password must contain at least one lowercase letter, one uppercase letter, and one number'),
  fullName: z.string().min(1, 'Full name is required').max(100, 'Full name is too long'),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(1).max(100).optional(),
  bio: z.string().max(500).optional(),
  username: z.string()
    .min(3)
    .max(20)
    .regex(/^[a-zA-Z0-9_]+$/)
    .optional(),
});

// Post validation schemas
export const createPostSchema = z.object({
  content: z.string().min(1, 'Content is required').max(2000, 'Content is too long'),
  tags: z.array(z.string()).max(10, 'Too many tags').optional(),
});

export const updatePostSchema = z.object({
  content: z.string().min(1).max(2000).optional(),
  tags: z.array(z.string()).max(10).optional(),
});

// Comment validation schemas
export const createCommentSchema = z.object({
  content: z.string().min(1, 'Comment content is required').max(500, 'Comment is too long'),
});

// Message validation schemas
export const sendMessageSchema = z.object({
  content: z.string().min(1, 'Message content is required').max(1000, 'Message is too long'),
});

// AI Prompt validation schemas
export const createAiPromptSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100, 'Title is too long'),
  prompt: z.string().min(1, 'Prompt is required').max(2000, 'Prompt is too long'),
  category: z.string().min(1, 'Category is required').max(50, 'Category is too long'),
  description: z.string().max(500, 'Description is too long').optional(),
  isPublic: z.boolean().optional(),
});

export const generateContentSchema = z.object({
  prompt: z.string().min(1, 'Prompt is required').max(1000, 'Prompt is too long'),
  context: z.string().max(500, 'Context is too long').optional(),
  maxTokens: z.number().min(10).max(2000).optional(),
  temperature: z.number().min(0).max(2).optional(),
});

// Query validation schemas
export const paginationSchema = z.object({
  page: z.string().transform(val => parseInt(val) || 1),
  limit: z.string().transform(val => Math.min(parseInt(val) || 10, 50)),
  cursor: z.string().optional(),
});

export const searchSchema = z.object({
  query: z.string().min(1, 'Search query is required').max(100, 'Search query is too long'),
  type: z.enum(['users', 'posts', 'all']).default('all'),
});

// Validation helper function
export const validateRequest = (schema: z.ZodSchema) => {
  return (data: any) => {
    const result = schema.safeParse(data);
    if (!result.success) {
      const errors = result.error.errors.reduce((acc, error) => {
        const path = error.path.join('.');
        acc[path] = acc[path] || [];
        acc[path].push(error.message);
        return acc;
      }, {} as Record<string, string[]>);
      
      throw new Error(JSON.stringify(errors));
    }
    return result.data;
  };
};

// =======================
// Middleware
// =======================

export const validateBody = (schema: z.ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const validatedData = schema.parse(req.body);
      req.body = validatedData;
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors = error.errors.reduce((acc, err) => {
          const path = err.path.join('.');
          acc[path] = acc[path] || [];
          acc[path].push(err.message);
          return acc;
        }, {} as Record<string, string[]>);

        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors
        });
      }
      
      logger.error('Validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  };
};

export const validateQuery = (schema: z.ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const validatedData = schema.parse(req.query);
      req.query = validatedData as any;
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors = error.errors.reduce((acc, err) => {
          const path = err.path.join('.');
          acc[path] = acc[path] || [];
          acc[path].push(err.message);
          return acc;
        }, {} as Record<string, string[]>);

        return res.status(400).json({
          success: false,
          message: 'Query validation failed',
          errors
        });
      }
      
      logger.error('Query validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  };
};

export const validateParams = (schema: z.ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const validatedData = schema.parse(req.params);
      req.params = validatedData;
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          message: 'Invalid parameters'
        });
      }
      
      logger.error('Parameter validation error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  };
};