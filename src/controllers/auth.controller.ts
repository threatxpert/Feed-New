import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/database';
import { cache } from '../config/redis';
import { logger } from '../utils/logger';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, ConflictError, UnauthorizedError, ValidationError } from '../middleware/errorHandler';

interface TokenPayload {
  userId: number;
  email: string;
  username: string;
}

const generateTokens = (payload: TokenPayload) => {
  const accessToken = jwt.sign(payload, process.env.JWT_SECRET!, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET!, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  });

  return { accessToken, refreshToken };
};

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { email, username, password, fullName } = req.body;

  // Check if user already exists
  const existingUser = await prisma.user.findFirst({
    where: {
      OR: [
        { email },
        { username },
      ],
    },
  });

  if (existingUser) {
    if (existingUser.email === email) {
      throw new ConflictError('Email already registered');
    }
    if (existingUser.username === username) {
      throw new ConflictError('Username already taken');
    }
  }

  // Hash password
  const saltRounds = 12;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      username,
      passwordHash,
      fullName,
    },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      bio: true,
      isVerified: true,
      createdAt: true,
    },
  });

  // Generate tokens
  const tokens = generateTokens({
    userId: user.id,
    email: user.email,
    username: user.username,
  });

  // Cache user data
  await cache.set(`user:${user.id}`, user, 3600);

  // After login or registration, fetch user with _count
  const userWithCounts = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      bio: true,
      isVerified: true,
      createdAt: true,
      _count: {
        select: {
          posts: true,
          followers: true,
          following: true,
        },
      },
    },
  });
  await cache.set(`user:${user.id}`, userWithCounts, 3600);

  logger.info(`New user registered: ${user.username} (${user.email})`);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: {
      user,
      tokens,
    },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;

  // Find user by email
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      bio: true,
      passwordHash: true,
      isVerified: true,
      isActive: true,
      lastLoginAt: true,
    },
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedError('Invalid credentials');
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid credentials');
  }

  // Update last login
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  // Generate tokens
  const tokens = generateTokens({
    userId: user.id,
    email: user.email,
    username: user.username,
  });

  // Remove password hash from response
  const { passwordHash, ...userWithoutPassword } = user;

  // Cache user data
  await cache.set(`user:${user.id}`, userWithoutPassword, 3600);

  // After login or registration, fetch user with _count
  const userWithCounts = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      bio: true,
      isVerified: true,
      createdAt: true,
      _count: {
        select: {
          posts: true,
          followers: true,
          following: true,
        },
      },
    },
  });
  await cache.set(`user:${user.id}`, userWithCounts, 3600);

  logger.info(`User logged in: ${user.username} (${user.email})`);

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: userWithoutPassword,
      tokens,
    },
  });
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw new ValidationError('Refresh token is required');
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!) as TokenPayload;
    
    // Verify user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        username: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Generate new tokens
    const tokens = generateTokens({
      userId: user.id,
      email: user.email,
      username: user.username,
    });

    res.json({
      success: true,
      message: 'Tokens refreshed successfully',
      data: { tokens },
    });
  } catch (error) {
    throw new UnauthorizedError('Invalid refresh token');
  }
});

export const logout = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  // Remove user from cache
  await cache.del(`user:${userId}`);

  logger.info(`User logged out: ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Logout successful',
  });
});

export const getProfile = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  // Try to get from cache first
  let user = await cache.get(`user:${userId}`);

  if (!user || !user._count) {
    user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        avatarUrl: true,
        bio: true,
        isVerified: true,
        createdAt: true,
        _count: {
          select: {
            posts: true,
            followers: true,
            following: true,
          },
        },
      },
    });
    if (user) {
      await cache.set(`user:${userId}`, user, 3600);
    }
  }

  res.json({
    success: true,
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.user!.id;

  // Get current user with password
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });

  if (!user) {
    throw new UnauthorizedError('User not found');
  }

  // Verify current password
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isCurrentPasswordValid) {
    throw new UnauthorizedError('Current password is incorrect');
  }

  // Hash new password
  const saltRounds = 12;
  const newPasswordHash = await bcrypt.hash(newPassword, saltRounds);

  // Update password
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: newPasswordHash },
  });

  logger.info(`Password changed for user: ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Password changed successfully',
  });
});

// Get followers list
export const getFollowers = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  const followers = await prisma.user.findMany({
    where: {
      following: {
        some: { id: userId }
      }
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      bio: true,
      isVerified: true,
    }
  });

  res.json({
    success: true,
    data: { followers },
  });
});

// Get following list
export const getFollowing = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  const following = await prisma.user.findMany({
    where: {
      followers: {
        some: { id: userId }
      }
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      bio: true,
      isVerified: true,
    }
  });

  res.json({
    success: true,
    data: { following },
  });
});

// Get my posts
export const getMyPosts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  const posts = await prisma.post.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
        }
      },
      comments: true,
      likes: true,
      notifications: true,
      _count: {
        select: { likes: true, comments: true }
      }
    }
  });

  res.json({
    success: true,
    data: { posts },
  });
});

// Get my liked posts
export const getMyLikedPosts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  const likedPosts = await prisma.post.findMany({
    where: {
      likes: {
        some: { userId }
      }
    },
    orderBy: { createdAt: "desc" },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
        }
      },
      comments: true,
      likes: true,
      notifications: true,
      _count: {
        select: { likes: true, comments: true }
      }
    }
  });

  res.json({
    success: true,
    data: { likedPosts },
  });
});

// Get my comments
export const getMyComments = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  const comments = await prisma.comment.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      post: {
        select: {
          id: true,
          content: true,
          createdAt: true,
        }
      }
    }
  });

  res.json({
    success: true,
    data: { comments },
  });
});