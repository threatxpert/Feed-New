import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { cache } from '../config/redis';
import { logger } from '../utils/logger';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, NotFoundError, ForbiddenError } from '../middleware/errorHandler';
import { uploadMultipleToCloudinary, deleteFromCloudinary } from '../services/cloudinary';
import { createNotification } from '../services/notification';

export const createPost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { content, tags = [], communityId } = req.body;
  const userId = req.user!.id;

  // If communityId is provided, verify user is a member
  if (communityId) {
    const isMember = await prisma.communityMember.findUnique({
      where: {
        communityId_userId: {
          communityId: Number(communityId),
          userId
        }
      }
    });

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You must be a member to post in this community"
      });
    }
  }

  // Handle media uploads
  let mediaUrls: string[] = [];
  if (req.files && Array.isArray(req.files) && req.files.length > 0) {
    const uploadResults = await uploadMultipleToCloudinary(req.files, 'posts');
    mediaUrls = uploadResults.map(result => result.secureUrl);
  }

  // Upsert all tags and get their ids
  const tagRecords = await Promise.all(
    tags.map((tag: string) =>
      prisma.tag.upsert({
        where: { hashtag: tag },
        update: {},
        create: { hashtag: tag, description: "" }
      })
    )
  );

  // Create the post and connect all tags
  const post = await prisma.post.create({
    data: {
      content,
      mediaUrls,
      userId,
      communityId: communityId ? Number(communityId) : null,
      tags: {
        connect: tagRecords.map(t => ({ id: t.id }))
      }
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
      tags: true, // include tags if you want to return them
    },
  });

  // Clear user's cache
  await cache.del(`user:${userId}`);

  logger.info(`Post created by user ${req.user!.username}: ${post.id}`);

  res.status(201).json({
    success: true,
    message: 'Post created successfully',
    data: { post },
  });
});

export const getFeed = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { page = 1, limit = 10 } = req.query as any;
  const userId = req.user!.id;
  const skip = (page - 1) * limit;

  // Get user's following list
  const following = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { followingId: true },
  });

  const followingIds = following.map(f => f.followingId);
  followingIds.push(userId); // Include user's own posts

  // Get posts from followed users (excluding community posts - only show posts in main feed)
  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where: {
        isPublished: true,
        communityId: null, // Only show posts that are NOT in a community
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
        userId: { in: followingIds },
        isPublished: true,
        communityId: null, // Only count posts that are NOT in a community
      },
    }),
  ]);

  // Check which posts are liked by current user
  const postIds = posts.map(p => p.id);
  const likedPosts = await prisma.like.findMany({
    where: {
      userId,
      postId: { in: postIds },
    },
    select: { postId: true },
  });

  const likedPostIds = new Set(likedPosts.map(l => l.postId));

  const postsWithLikeStatus = posts.map(post => ({
    ...post,
    isLiked: likedPostIds.has(post.id),
  }));

  res.json({
    success: true,
    data: {
      posts: postsWithLikeStatus,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const getPost = asyncHandler(async (req: Request, res: Response) => {
  const { postId } = req.params;
  const currentUserId = (req as AuthRequest).user?.id;

  const post = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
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
  });

  if (!post || !post.isPublished) {
    throw new NotFoundError('Post not found');
  }

  // Check if current user liked this post
  let isLiked = false;
  if (currentUserId) {
    const like = await prisma.like.findUnique({
      where: {
        userId_postId: {
          userId: currentUserId,
          postId: post.id,
        },
      },
    });
    isLiked = !!like;
  }

  // Increment view count
  await prisma.post.update({
    where: { id: post.id },
    data: { viewsCount: { increment: 1 } },
  });

  res.json({
    success: true,
    data: {
      post: {
        ...post,
        isLiked,
      },
    },
  });
});

export const updatePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { postId } = req.params;
  const { content, tags } = req.body;
  const userId = req.user!.id;

  // Check if post exists and belongs to user
  const existingPost = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
    select: { userId: true },
  });

  if (!existingPost) {
    throw new NotFoundError('Post not found');
  }

  if (existingPost.userId !== userId) {
    throw new ForbiddenError('You can only edit your own posts');
  }

  // Update post
  const updatedPost = await prisma.post.update({
    where: { id: parseInt(postId) },
    data: {
      ...(content && { content }),
      ...(tags && { tags }),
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
  });

  logger.info(`Post updated: ${postId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Post updated successfully',
    data: { post: updatedPost },
  });
});

export const deletePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  // Check if post exists and belongs to user
  const existingPost = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
    select: { userId: true, mediaUrls: true },
  });

  if (!existingPost) {
    throw new NotFoundError('Post not found');
  }

  if (existingPost.userId !== userId) {
    throw new ForbiddenError('You can only delete your own posts');
  }

  // Delete media files from Cloudinary
  if (existingPost.mediaUrls && existingPost.mediaUrls.length > 0) {
    try {
      const deletePromises = existingPost.mediaUrls.map(url => {
        // Extract public ID from Cloudinary URL
        const publicId = url.split('/').pop()?.split('.')[0];
        if (publicId) {
          return deleteFromCloudinary(`posts/${publicId}`);
        }
      });
      await Promise.all(deletePromises.filter(Boolean));
    } catch (error) {
      logger.error('Error deleting media from Cloudinary:', error);
      // Continue with post deletion even if media deletion fails
    }
  }

  // Delete post (cascades to comments and likes)
  await prisma.post.delete({
    where: { id: parseInt(postId) },
  });

  // Clear user's cache
  await cache.del(`user:${userId}`);

  logger.info(`Post deleted: ${postId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Post deleted successfully',
  });
});

export const likePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  // Check if post exists
  const post = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
    select: { 
      id: true, 
      userId: true,
      user: {
        select: {
          username: true,
        }
      }
    },
  });

  if (!post) {
    throw new NotFoundError('Post not found');
  }

  // Check if already liked
  const existingLike = await prisma.like.findUnique({
    where: {
      userId_postId: {
        userId,
        postId: post.id,
      },
    },
  });

  if (existingLike) {
    return res.json({
      success: true,
      message: 'Post already liked',
    });
  }

  // Create like and update post likes count
  await prisma.$transaction([
    prisma.like.create({
      data: {
        userId,
        postId: post.id,
      },
    }),
    prisma.post.update({
      where: { id: post.id },
      data: { likesCount: { increment: 1 } },
    }),
  ]);

  // Create notification if liking someone else's post
  if (post.userId !== userId) {
    await createNotification({
      type: 'like',
      message: `${req.user!.username} liked your post`,
      senderId: userId,
      receiverId: post.userId,
      postId: post.id,
    });
  }

  logger.info(`Post liked: ${postId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Post liked successfully',
  });
});

export const unlikePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  // Check if post exists
  const post = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
    select: { id: true },
  });

  if (!post) {
    throw new NotFoundError('Post not found');
  }

  // Check if like exists
  const existingLike = await prisma.like.findUnique({
    where: {
      userId_postId: {
        userId,
        postId: post.id,
      },
    },
  });

  if (!existingLike) {
    return res.json({
      success: true,
      message: 'Post not liked',
    });
  }

  // Remove like and update post likes count
  await prisma.$transaction([
    prisma.like.delete({
      where: {
        userId_postId: {
          userId,
          postId: post.id,
        },
      },
    }),
    prisma.post.update({
      where: { id: post.id },
      data: { likesCount: { decrement: 1 } },
    }),
  ]);

  logger.info(`Post unliked: ${postId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Post unliked successfully',
  });
});

export const getPostComments = asyncHandler(async (req: Request, res: Response) => {
  const { postId } = req.params;
  const { page = 1, limit = 20 } = req.query as any;

  // Check if post exists
  const post = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
    select: { id: true },
  });

  if (!post) {
    throw new NotFoundError('Post not found');
  }

  const skip = (page - 1) * limit;

  const [comments, total] = await Promise.all([
    prisma.comment.findMany({
      where: { postId: post.id },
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
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.comment.count({
      where: { postId: post.id },
    }),
  ]);

  res.json({
    success: true,
    data: {
      comments,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const createComment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { postId } = req.params;
  const { content } = req.body;
  const userId = req.user!.id;

  // Check if post exists
  const post = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
    select: { 
      id: true, 
      userId: true,
      user: {
        select: {
          username: true,
        }
      }
    },
  });

  if (!post) {
    throw new NotFoundError('Post not found');
  }

  // Create comment and update post comments count
  const [comment] = await prisma.$transaction([
    prisma.comment.create({
      data: {
        content,
        postId: post.id,
        userId,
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
      },
    }),
    prisma.post.update({
      where: { id: post.id },
      data: { commentsCount: { increment: 1 } },
    }),
  ]);

  // Create notification if commenting on someone else's post
  if (post.userId !== userId) {
    await createNotification({
      type: 'comment',
      message: `${req.user!.username} commented on your post`,
      senderId: userId,
      receiverId: post.userId,
      postId: post.id,
    });
  }

  logger.info(`Comment created on post ${postId} by user ${req.user!.username}`);

  res.status(201).json({
    success: true,
    message: 'Comment created successfully',
    data: { comment },
  });
});

export const deleteComment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { commentId } = req.params;
  const userId = req.user!.id;

  // Check if comment exists and belongs to user
  const existingComment = await prisma.comment.findUnique({
    where: { id: parseInt(commentId) },
    select: { 
      userId: true, 
      postId: true,
      post: {
        select: {
          userId: true,
        }
      }
    },
  });

  if (!existingComment) {
    throw new NotFoundError('Comment not found');
  }

  // Allow deletion if comment belongs to user or post belongs to user
  if (existingComment.userId !== userId && existingComment.post.userId !== userId) {
    throw new ForbiddenError('You can only delete your own comments or comments on your posts');
  }

  // Delete comment and update post comments count
  await prisma.$transaction([
    prisma.comment.delete({
      where: { id: parseInt(commentId) },
    }),
    prisma.post.update({
      where: { id: existingComment.postId },
      data: { commentsCount: { decrement: 1 } },
    }),
  ]);

  logger.info(`Comment deleted: ${commentId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Comment deleted successfully',
  });
});

export const savePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  // Check if post exists
  const post = await prisma.post.findUnique({
    where: { id: parseInt(postId) },
    select: { id: true },
  });

  if (!post) {
    throw new NotFoundError('Post not found');
  }

  // Check if already saved
  const existingSave = await prisma.savedPost.findUnique({
    where: {
      userId_postId: {
        userId,
        postId: post.id,
      },
    },
  });

  if (existingSave) {
    return res.json({
      success: true,
      message: 'Post already saved',
    });
  }

  // Save post
  await prisma.savedPost.create({
    data: {
      userId,
      postId: post.id,
    },
  });

  logger.info(`Post saved: ${postId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Post saved successfully',
  });
});

export const unsavePost = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { postId } = req.params;
  const userId = req.user!.id;

  // Check if save exists
  const savedPost = await prisma.savedPost.findUnique({
    where: {
      userId_postId: {
        userId,
        postId: parseInt(postId),
      },
    },
  });

  if (!savedPost) {
    return res.json({
      success: true,
      message: 'Post not saved',
    });
  }

  // Unsave post
  await prisma.savedPost.delete({
    where: {
      userId_postId: {
        userId,
        postId: parseInt(postId),
      },
    },
  });

  logger.info(`Post unsaved: ${postId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Post unsaved successfully',
  });
});

export const getSavedPosts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { page = 1, limit = 20 } = req.query as any;
  const skip = (page - 1) * limit;

  const [savedPosts, total] = await Promise.all([
    prisma.savedPost.findMany({
      where: { userId },
      include: {
        post: {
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
            tags: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.savedPost.count({
      where: { userId },
    }),
  ]);

  // Check which posts are liked by current user
  const postIds = savedPosts.map(sp => sp.post.id);
  const likedPosts = await prisma.like.findMany({
    where: {
      userId,
      postId: { in: postIds },
    },
    select: { postId: true },
  });

  const likedPostIds = new Set(likedPosts.map(l => l.postId));

  const postsWithLikeStatus = savedPosts.map(savedPost => ({
    ...savedPost.post,
    isLiked: likedPostIds.has(savedPost.post.id),
    savedAt: savedPost.createdAt,
  }));

  res.json({
    success: true,
    data: {
      posts: postsWithLikeStatus,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const searchPosts = asyncHandler(async (req: Request, res: Response) => {
  const { query, page = 1, limit = 20 } = req.query as any;

  if (!query || query.trim().length < 2) {
    return res.json({
      success: true,
      data: {
        posts: [],
        pagination: { page, limit, total: 0, pages: 0 },
      },
    });
  }

  const skip = (page - 1) * limit;
  const searchTerm = query.trim();

  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where: {
        AND: [
          { isPublished: true },
          {
            OR: [
              { content: { contains: searchTerm, mode: 'insensitive' } },
              { tags: { has: searchTerm } },
            ],
          },
        ],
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
      orderBy: [
        { likesCount: 'desc' },
        { createdAt: 'desc' },
      ],
      skip,
      take: limit,
    }),
    prisma.post.count({
      where: {
        AND: [
          { isPublished: true },
          {
            OR: [
              { content: { contains: searchTerm, mode: 'insensitive' } },
              { tags: { has: searchTerm } },
            ],
          },
        ],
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