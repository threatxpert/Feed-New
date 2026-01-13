import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

export const getAllCommunities = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const { type, category, featured } = req.query;

  const where: any = {};
  if (type) where.type = type;
  if (category) where.category = category;

  const communities = await prisma.community.findMany({
    where,
    include: {
      members: userId ? {
        where: { userId },
        select: { role: true, userId: true }
      } : false,
      _count: {
        select: { members: true }
      }
    },
    orderBy: featured === 'true' ? [
      { memberCount: 'desc' },
      { createdAt: 'desc' }
    ] : { createdAt: 'desc' }
  });

  const formatted = communities.map(community => ({
    id: community.id.toString(),
    name: community.name,
    description: community.description,
    memberCount: community._count.members,
    image: community.image,
    type: community.type as 'public' | 'private',
    category: community.category,
    userRole: userId && community.members.length > 0 
      ? (community.members[0] as any).role as 'member' | 'moderator' | 'admin'
      : null,
  }));

  res.json({ success: true, data: { communities: formatted } });
});

export const getFeaturedCommunities = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user?.id;

  const communities = await prisma.community.findMany({
    take: 4,
    include: {
      members: userId ? {
        where: { userId },
        select: { role: true, userId: true }
      } : false,
      _count: {
        select: { members: true }
      }
    },
    orderBy: [
      { memberCount: 'desc' },
      { createdAt: 'desc' }
    ]
  });

  const formatted = communities.map(community => ({
    id: community.id.toString(),
    name: community.name,
    description: community.description,
    memberCount: community._count.members,
    image: community.image,
    type: community.type as 'public' | 'private',
    category: community.category,
    userRole: userId && community.members.length > 0 
      ? (community.members[0] as any).role as 'member' | 'moderator' | 'admin'
      : null,
  }));

  res.json({ success: true, data: { communities: formatted } });
});

export const getRecommendedCommunities = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user?.id;

  // Get communities user is not a member of
  const userCommunities = userId ? await prisma.communityMember.findMany({
    where: { userId },
    select: { communityId: true }
  }) : [];

  const userCommunityIds = userCommunities.map(uc => uc.communityId);

  const communities = await prisma.community.findMany({
    where: {
      id: { notIn: userCommunityIds },
      type: 'public'
    },
    take: 6,
    include: {
      _count: {
        select: { members: true }
      }
    },
    orderBy: [
      { memberCount: 'desc' },
      { createdAt: 'desc' }
    ]
  });

  const formatted = communities.map(community => ({
    id: community.id.toString(),
    name: community.name,
    description: community.description,
    memberCount: community._count.members,
    image: community.image,
    type: community.type as 'public' | 'private',
    category: community.category,
    userRole: null,
  }));

  res.json({ success: true, data: { communities: formatted } });
});

export const getUserCommunities = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;

  const communities = await prisma.community.findMany({
    where: {
      members: {
        some: { userId }
      }
    },
    include: {
      members: {
        where: { userId },
        select: { role: true }
      },
      _count: {
        select: { members: true }
      }
    }
  });

  const formatted = communities.map(community => ({
    id: community.id.toString(),
    name: community.name,
    description: community.description,
    memberCount: community._count.members,
    image: community.image,
    type: community.type as 'public' | 'private',
    category: community.category,
    userRole: (community.members[0] as any).role as 'member' | 'moderator' | 'admin',
  }));

  res.json({ success: true, data: { communities: formatted } });
});

export const getCommunityCategories = asyncHandler(async (req: AuthRequest, res) => {
  const categories = await prisma.community.groupBy({
    by: ['category'],
    _count: {
      id: true
    }
  });

  const formatted = categories.map(cat => ({
    name: cat.category,
    count: cat._count.id
  }));

  res.json({ success: true, data: { categories: formatted } });
});

export const joinCommunity = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const { communityId } = req.params;

  // Check if already a member
  const existing = await prisma.communityMember.findUnique({
    where: {
      communityId_userId: {
        communityId: Number(communityId),
        userId
      }
    }
  });

  if (!existing) {
    await prisma.communityMember.create({
      data: {
        communityId: Number(communityId),
        userId,
        role: 'member'
      }
    });
  }

  // Update member count
  const memberCount = await prisma.communityMember.count({
    where: { communityId: Number(communityId) }
  });

  await prisma.community.update({
    where: { id: Number(communityId) },
    data: { memberCount }
  });

  res.json({ success: true, message: "Joined community successfully" });
});

export const leaveCommunity = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const { communityId } = req.params;

  await prisma.communityMember.deleteMany({
    where: {
      communityId: Number(communityId),
      userId
    }
  });

  // Update member count
  const memberCount = await prisma.communityMember.count({
    where: { communityId: Number(communityId) }
  });

  await prisma.community.update({
    where: { id: Number(communityId) },
    data: { memberCount }
  });

  res.json({ success: true, message: "Left community successfully" });
});

export const createCommunity = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const { name, description, image, type, category } = req.body;

  if (!name || !description || !category) {
    return res.status(400).json({
      success: false,
      message: "Name, description, and category are required"
    });
  }

  const community = await prisma.community.create({
    data: {
      name,
      description,
      image: image || 'https://images.unsplash.com/photo-1560732488-6b0df240254a?w=800',
      type: type || 'public',
      category,
      createdById: userId,
      memberCount: 1, // Creator is first member
      members: {
        create: {
          userId,
          role: 'admin'
        }
      }
    },
    include: {
      _count: {
        select: { members: true }
      }
    }
  });

  res.status(201).json({
    success: true,
    message: "Community created successfully",
    data: { community }
  });
});

export const getCommunityPosts = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const { communityId } = req.params;
  const { page = '1', limit = '20' } = req.query;

  const skip = (Number(page) - 1) * Number(limit);

  // Check if user is member (for private communities)
  const community = await prisma.community.findUnique({
    where: { id: Number(communityId) },
    include: {
      members: userId ? {
        where: { userId }
      } : false
    }
  });

  if (!community) {
    return res.status(404).json({
      success: false,
      message: "Community not found"
    });
  }

  if (community.type === 'private' && (!userId || community.members.length === 0)) {
    return res.status(403).json({
      success: false,
      message: "You must be a member to view posts in this private community"
    });
  }

  const posts = await prisma.post.findMany({
    where: {
      communityId: Number(communityId),
      isPublished: true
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
      tags: true,
      _count: {
        select: {
          likes: true,
          comments: true,
        },
      },
      likes: userId ? {
        where: { userId },
        select: { id: true }
      } : false
    },
    orderBy: { createdAt: 'desc' },
    skip,
    take: Number(limit)
  });

  const formatted = posts.map(post => ({
    ...post,
    isLiked: userId ? post.likes.length > 0 : false,
    likes: undefined // Remove likes array, use likesCount instead
  }));

  res.json({
    success: true,
    data: { posts: formatted }
  });
});

export const getCommunityById = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const { communityId } = req.params;

  const community = await prisma.community.findUnique({
    where: { id: Number(communityId) },
    include: {
      members: userId ? {
        where: { userId },
        select: { role: true }
      } : false,
      _count: {
        select: { members: true, posts: true }
      },
      createdBy: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true
        }
      }
    }
  });

  if (!community) {
    return res.status(404).json({
      success: false,
      message: "Community not found"
    });
  }

  const formatted = {
    id: community.id.toString(),
    name: community.name,
    description: community.description,
    image: community.image,
    type: community.type as 'public' | 'private',
    category: community.category,
    memberCount: community._count.members,
    postCount: community._count.posts,
    userRole: userId && community.members.length > 0
      ? (community.members[0] as any).role as 'member' | 'moderator' | 'admin'
      : null,
    createdBy: community.createdBy
  };

  res.json({
    success: true,
    data: { community: formatted }
  });
});