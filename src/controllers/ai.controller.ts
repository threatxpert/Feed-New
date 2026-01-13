import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { logger } from '../utils/logger';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, NotFoundError, ForbiddenError } from '../middleware/errorHandler';
import { generateAiContent } from '../config/openai';

export const createAiPrompt = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { title, prompt, category, description, isPublic = false } = req.body;
  const userId = req.user!.id;

  const aiPrompt = await prisma.aiPrompt.create({
    data: {
      title,
      prompt,
      category,
      description,
      isPublic,
      userId,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
  });

  logger.info(`AI prompt created: ${aiPrompt.title} by user ${req.user!.username}`);

  res.status(201).json({
    success: true,
    message: 'AI prompt created successfully',
    data: { prompt: aiPrompt },
  });
});

export const getAiPrompts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { page = 1, limit = 20, category, search } = req.query as any;
  const userId = req.user!.id;
  const skip = (page - 1) * limit;

  const whereClause: any = {
    OR: [
      { userId },
      { isPublic: true },
    ],
  };

  if (category) {
    whereClause.category = category;
  }

  if (search) {
    whereClause.AND = [
      whereClause.AND || {},
      {
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      },
    ];
  }

  const [prompts, total] = await Promise.all([
    prisma.aiPrompt.findMany({
      where: whereClause,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: [
        { usageCount: 'desc' },
        { createdAt: 'desc' },
      ],
      skip,
      take: limit,
    }),
    prisma.aiPrompt.count({ where: whereClause }),
  ]);

  res.json({
    success: true,
    data: {
      prompts,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const getAiPrompt = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { promptId } = req.params;
  const userId = req.user!.id;

  const prompt = await prisma.aiPrompt.findUnique({
    where: { id: parseInt(promptId) },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
  });

  if (!prompt) {
    throw new NotFoundError('AI prompt not found');
  }

  // Check if user has access to this prompt
  if (!prompt.isPublic && prompt.userId !== userId) {
    throw new ForbiddenError('Access denied to this prompt');
  }

  res.json({
    success: true,
    data: { prompt },
  });
});

export const updateAiPrompt = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { promptId } = req.params;
  const { title, prompt, category, description, isPublic } = req.body;
  const userId = req.user!.id;

  // Check if prompt exists and belongs to user
  const existingPrompt = await prisma.aiPrompt.findUnique({
    where: { id: parseInt(promptId) },
    select: { userId: true },
  });

  if (!existingPrompt) {
    throw new NotFoundError('AI prompt not found');
  }

  if (existingPrompt.userId !== userId) {
    throw new ForbiddenError('You can only edit your own prompts');
  }

  const updatedPrompt = await prisma.aiPrompt.update({
    where: { id: parseInt(promptId) },
    data: {
      ...(title && { title }),
      ...(prompt && { prompt }),
      ...(category && { category }),
      ...(description !== undefined && { description }),
      ...(isPublic !== undefined && { isPublic }),
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
  });

  logger.info(`AI prompt updated: ${promptId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'AI prompt updated successfully',
    data: { prompt: updatedPrompt },
  });
});

export const deleteAiPrompt = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { promptId } = req.params;
  const userId = req.user!.id;

  // Check if prompt exists and belongs to user
  const existingPrompt = await prisma.aiPrompt.findUnique({
    where: { id: parseInt(promptId) },
    select: { userId: true },
  });

  if (!existingPrompt) {
    throw new NotFoundError('AI prompt not found');
  }

  if (existingPrompt.userId !== userId) {
    throw new ForbiddenError('You can only delete your own prompts');
  }

  await prisma.aiPrompt.delete({
    where: { id: parseInt(promptId) },
  });

  logger.info(`AI prompt deleted: ${promptId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'AI prompt deleted successfully',
  });
});

export const generateContent = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { prompt, context, maxTokens, temperature } = req.body;
  const userId = req.user!.id;

  try {
    const result = await generateAiContent({
      prompt,
      context,
      maxTokens,
      temperature,
    });

    logger.info(`AI content generated for user ${req.user!.username}: ${result.usage.totalTokens} tokens`);

    res.json({
      success: true,
      message: 'Content generated successfully',
      data: {
        content: result.content,
        usage: result.usage,
      },
    });
  } catch (error) {
    logger.error('AI content generation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate AI content',
    });
  }
});

export const useAiPrompt = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { promptId } = req.params;
  const { context, maxTokens, temperature } = req.body;
  const userId = req.user!.id;

  // Get the AI prompt
  const aiPrompt = await prisma.aiPrompt.findUnique({
    where: { id: parseInt(promptId) },
  });

  if (!aiPrompt) {
    throw new NotFoundError('AI prompt not found');
  }

  // Check if user has access to this prompt
  if (!aiPrompt.isPublic && aiPrompt.userId !== userId) {
    throw new ForbiddenError('Access denied to this prompt');
  }

  try {
    // Generate content using the stored prompt
    const result = await generateAiContent({
      prompt: aiPrompt.prompt,
      context,
      maxTokens,
      temperature,
    });

    // Increment usage count
    await prisma.aiPrompt.update({
      where: { id: aiPrompt.id },
      data: { usageCount: { increment: 1 } },
    });

    logger.info(`AI prompt used: ${aiPrompt.title} by user ${req.user!.username}`);

    res.json({
      success: true,
      message: 'Content generated successfully',
      data: {
        content: result.content,
        usage: result.usage,
        prompt: {
          id: aiPrompt.id,
          title: aiPrompt.title,
          category: aiPrompt.category,
        },
      },
    });
  } catch (error) {
    logger.error('AI prompt usage error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate content using AI prompt',
    });
  }
});

export const getAiPromptCategories = asyncHandler(async (req: Request, res: Response) => {
  const categories = await prisma.aiPrompt.groupBy({
    by: ['category'],
    where: { isPublic: true },
    _count: { category: true },
    orderBy: { _count: { category: 'desc' } },
  });

  res.json({
    success: true,
    data: {
      categories: categories.map(cat => ({
        name: cat.category,
        count: cat._count.category,
      })),
    },
  });
});

export const getPopularAiPrompts = asyncHandler(async (req: Request, res: Response) => {
  const { limit = 10 } = req.query as any;

  const prompts = await prisma.aiPrompt.findMany({
    where: { isPublic: true },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
    orderBy: { usageCount: 'desc' },
    take: parseInt(limit),
  });

  res.json({
    success: true,
    data: { prompts },
  });
});