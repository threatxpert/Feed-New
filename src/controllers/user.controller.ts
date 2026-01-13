import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { cache } from '../config/redis';
import { logger } from '../utils/logger';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, NotFoundError, ConflictError } from '../middleware/errorHandler';
import { uploadToCloudinary } from '../services/cloudinary';
import { createNotification } from '../services/notification';

export const updateProfile = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { fullName, bio, username } = req.body;

  if (username && username !== req.user!.username) {
    const existingUser = await prisma.user.findUnique({
      where: { username },
    });
    if (existingUser) {
      throw new ConflictError('Username already taken');
    }
  }

  let avatarUrl;
  if (req.files && Array.isArray(req.files) && req.files.length > 0) {
    const avatarFile = req.files[0];
    const uploadResult = await uploadToCloudinary(avatarFile, 'avatars');
    avatarUrl = uploadResult.secureUrl;
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(fullName && { fullName }),
      ...(bio !== undefined && { bio }),
      ...(username && { username }),
      ...(avatarUrl && { avatarUrl }),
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
      _count: {
        select: {
          posts: true,
          followers: true,
          following: true,
        },
      },
    },
  });

  await cache.del(`user:${userId}`);
  logger.info(`Profile updated for user: ${updatedUser.username}`);

  res.json({
    success: true,
    message: 'Profile updated successfully',
    data: { user: updatedUser },
  });
});

export const getUserByUsername = asyncHandler(async (req: Request, res: Response) => {
  const { username } = req.params;
  const currentUserId = (req as AuthRequest).user?.id;

  let user = await cache.get(`user:username:${username}`);
  if (!user) {
    user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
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
      await cache.set(`user:username:${username}`, user, 1800);
    }
  }

  if (!user) {
    throw new NotFoundError('User not found');
  }

  let isFollowing = false;
  if (currentUserId && currentUserId !== user.id) {
    const followRelation = await prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: currentUserId,
          followingId: user.id,
        },
      },
    });
    isFollowing = !!followRelation;
  }

  res.json({
    success: true,
    data: {
      user: {
        ...user,
        isFollowing,
      },
    },
  });
});

export const getUserPosts = asyncHandler(async (req: Request, res: Response) => {
  const { username } = req.params;
  const { page = 1, limit = 10 } = req.query as any;

  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  const skip = (page - 1) * limit;
  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where: {
        userId: user.id,
        isPublished: true,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
            isVerified: true,
          },
        },
        _count: {
          select: {
            likes: true,
            comments: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.post.count({
      where: {
        userId: user.id,
        isPublished: true,
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      posts,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const followUser = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { userId: targetUserId } = req.params;
  const currentUserId = req.user!.id;
  const targetId = parseInt(targetUserId);

  if (currentUserId === targetId) {
    throw new ConflictError('Cannot follow yourself');
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, username: true, fullName: true },
  });

  if (!targetUser) {
    throw new NotFoundError('User not found');
  }

  const existingFollow = await prisma.follow.findUnique({
    where: {
      followerId_followingId: {
        followerId: currentUserId,
        followingId: targetId,
      },
    },
  });

  if (existingFollow) {
    throw new ConflictError('Already following this user');
  }

  await prisma.follow.create({
    data: {
      followerId: currentUserId,
      followingId: targetId,
    },
  });

  await createNotification({
    type: 'follow',
    message: `${req.user!.username} started following you`,
    senderId: currentUserId,
    receiverId: targetId,
  });

  await Promise.all([
    cache.del(`user:${currentUserId}`),
    cache.del(`user:${targetId}`),
    cache.del(`user:username:${req.user!.username}`),
    cache.del(`user:username:${targetUser.username}`),
  ]);

  logger.info(`User ${req.user!.username} followed ${targetUser.username}`);

  res.json({
    success: true,
    message: 'User followed successfully',
  });
});

export const unfollowUser = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { userId: targetUserId } = req.params;
  const currentUserId = req.user!.id;
  const targetId = parseInt(targetUserId);

  if (currentUserId === targetId) {
    throw new ConflictError('Cannot unfollow yourself');
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, username: true },
  });

  if (!targetUser) {
    throw new NotFoundError('User not found');
  }

  const deletedFollow = await prisma.follow.deleteMany({
    where: {
      followerId: currentUserId,
      followingId: targetId,
    },
  });

  if (deletedFollow.count === 0) {
    throw new NotFoundError('Follow relationship not found');
  }

  await Promise.all([
    cache.del(`user:${currentUserId}`),
    cache.del(`user:${targetId}`),
    cache.del(`user:username:${req.user!.username}`),
    cache.del(`user:username:${targetUser.username}`),
  ]);

  logger.info(`User ${req.user!.username} unfollowed ${targetUser.username}`);

  res.json({
    success: true,
    message: 'User unfollowed successfully',
  });
});

export const getFollowers = asyncHandler(async (req: Request, res: Response) => {
  const { username } = req.params;
  const { page = 1, limit = 20 } = req.query as any;

  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  const skip = (page - 1) * limit;
  const [followers, total] = await Promise.all([
    prisma.follow.findMany({
      where: { followingId: user.id },
      include: {
        follower: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
            isVerified: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.follow.count({
      where: { followingId: user.id },
    }),
  ]);

  res.json({
    success: true,
    data: {
      followers: followers.map(f => f.follower),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const getFollowing = asyncHandler(async (req: Request, res: Response) => {
  const { username } = req.params;
  const { page = 1, limit = 20 } = req.query as any;

  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  const skip = (page - 1) * limit;
  const [following, total] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: user.id },
      include: {
        following: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
            isVerified: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.follow.count({
      where: { followerId: user.id },
    }),
  ]);

  res.json({
    success: true,
    data: {
      following: following.map(f => f.following),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const searchUsers = asyncHandler(async (req: Request, res: Response) => {
  const { query, page = 1, limit = 20 } = req.query as any;
  const currentUserId = (req as AuthRequest).user?.id;

  if (!query || query.trim().length < 2) {
    return res.json({
      success: true,
      data: {
        users: [],
        pagination: { page, limit, total: 0, pages: 0 },
      },
    });
  }

  const skip = (page - 1) * limit;
  const searchTerm = query.trim();

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: searchTerm, mode: 'insensitive' } },
          { fullName: { contains: searchTerm, mode: 'insensitive' } },
        ],
        isActive: true,
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        avatarUrl: true,
        isVerified: true,
        _count: {
          select: {
            followers: true,
          },
        },
      },
      orderBy: [
        { isVerified: 'desc' },
        { _count: { followers: 'desc' } },
      ],
      skip,
      take: limit,
    }),
    prisma.user.count({
      where: {
        OR: [
          { username: { contains: searchTerm, mode: 'insensitive' } },
          { fullName: { contains: searchTerm, mode: 'insensitive' } },
        ],
        isActive: true,
      },
    }),
  ]);

  // Get following status for each user if current user is logged in
  let usersWithFollowingStatus = users;
  if (currentUserId) {
    const followingIds = await prisma.follow.findMany({
      where: { followerId: currentUserId },
      select: { followingId: true },
    });
    const followingSet = new Set(followingIds.map(f => f.followingId));
    
    usersWithFollowingStatus = users.map(user => ({
      ...user,
      isFollowing: followingSet.has(user.id),
    }));
  }

  res.json({
    success: true,
    data: {
      users: usersWithFollowingStatus,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const getOnlineUsers = asyncHandler(async (req: Request, res: Response) => {
  const currentUserId = (req as AuthRequest).user?.id;
  const limit = 5; // Limit to 5 online users for the sidebar

  const users = await prisma.user.findMany({
    where: {
      isOnline: true,
      isActive: true,
      ...(currentUserId ? { id: { not: currentUserId } } : {}), // Exclude current user
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      isVerified: true,
    },
    orderBy: {
      lastSeenAt: 'desc',
    },
    take: limit,
  });

  res.json({
    success: true,
    data: {
      users,
    },
  });
});

export const getRecommendedUsers = asyncHandler(async (req: Request, res: Response) => {
  const currentUserId = (req as AuthRequest).user?.id;
  const limit = 3; // Limit to 3 recommended users for the sidebar

  // Get users the current user is already following (to exclude them)
  let followingIds: number[] = [];
  if (currentUserId) {
    const following = await prisma.follow.findMany({
      where: { followerId: currentUserId },
      select: { followingId: true },
    });
    followingIds = following.map(f => f.followingId);
    followingIds.push(currentUserId); // Also exclude current user
  }

  // Get popular/active users (ordered by follower count and verification status)
  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      ...(followingIds.length > 0 ? { id: { notIn: followingIds } } : {}),
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      bio: true,
      isVerified: true,
      _count: {
        select: {
          followers: true,
          posts: true,
        },
      },
    },
    orderBy: [
      { isVerified: 'desc' },
      { _count: { followers: 'desc' } },
    ],
    take: limit,
  });

  // Get following status for each user if current user is logged in
  let usersWithFollowingStatus = users;
  if (currentUserId) {
    const userFollowingIds = await prisma.follow.findMany({
      where: { followerId: currentUserId },
      select: { followingId: true },
    });
    const followingSet = new Set(userFollowingIds.map(f => f.followingId));
    
    usersWithFollowingStatus = users.map(user => ({
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      isVerified: user.isVerified,
      isFollowing: followingSet.has(user.id),
    }));
  } else {
    usersWithFollowingStatus = users.map(user => ({
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      isVerified: user.isVerified,
      isFollowing: false,
    }));
  }

  res.json({
    success: true,
    data: {
      users: usersWithFollowingStatus,
    },
  });
});
