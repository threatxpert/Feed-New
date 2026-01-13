import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

export const getAllTags = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  const tags = await prisma.tag.findMany({
    include: {
      followers: userId ? {
        where: { userId },
        select: { id: true }
      } : false
    }
  });

  const formatted = tags.map(tag => ({
    id: tag.id,
    hashtag: tag.hashtag,
    postCount: tag.postCount,
    description: tag.description,
    comments: tag.comments,
    shares: tag.shares,
    category: tag.category,
    isFollowing: userId ? tag.followers.length > 0 : false,
    trend: tag.trend,
    trendPercentage: tag.trendPercentage,
  }));

  res.json({ success: true, data: { tags: formatted } });
});

export const followTag = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const { tagId } = req.params;

  await prisma.tagFollow.upsert({
    where: { tagId_userId: { tagId: Number(tagId), userId } },
    update: {},
    create: { tagId: Number(tagId), userId }
  });

  res.json({ success: true, message: "Tag followed" });
});

export const unfollowTag = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const { tagId } = req.params;

  await prisma.tagFollow.deleteMany({
    where: { tagId: Number(tagId), userId }
  });

  res.json({ success: true, message: "Tag unfollowed" });
});

export const getTrendingTags = asyncHandler(async (req: AuthRequest, res) => {
  const userId = req.user?.id;
  // Trending logic: e.g. order by trendPercentage desc, postCount desc
  const tags = await prisma.tag.findMany({
    orderBy: [
      { trendPercentage: 'desc' },
      { postCount: 'desc' }
    ],
    take: 10,
    include: {
      followers: userId ? {
        where: { userId },
        select: { id: true }
      } : false
    }
  });

  const formatted = tags.map(tag => ({
    id: tag.id,
    hashtag: tag.hashtag,
    postCount: tag.postCount,
    description: tag.description,
    comments: tag.comments,
    shares: tag.shares,
    category: tag.category,
    isFollowing: userId ? tag.followers.length > 0 : false,
    trend: tag.trend,
    trendPercentage: tag.trendPercentage,
  }));

  res.json({ success: true, data: { tags: formatted } });
});