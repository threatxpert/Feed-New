import { Request, Response } from 'express';
import { prisma } from '../config/database';
import { logger } from '../utils/logger';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, NotFoundError, ForbiddenError } from '../middleware/errorHandler';
import { uploadMultipleToCloudinary } from '../services/cloudinary';

export const getConversations = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { page = 1, limit = 20 } = req.query as any;
  const skip = (page - 1) * limit;

  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [
        { user1Id: userId },
        { user2Id: userId },
      ],
    },
    include: {
      user1: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
          isOnline: true,
          lastSeenAt: true,
        },
      },
      user2: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
          isOnline: true,
          lastSeenAt: true,
        },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: {
          sender: {
            select: {
              id: true,
              username: true,
              fullName: true,
            },
          },
        },
      },
      _count: {
        select: {
          messages: {
            where: {
              receiverId: userId,
              isRead: false,
            },
          },
        },
      },
    },
    orderBy: { lastMessageAt: 'desc' },
    skip,
    take: limit,
  });

  // Format conversations to include the other user and last message
  const formattedConversations = conversations.map(conv => {
    const otherUser = conv.user1Id === userId ? conv.user2 : conv.user1;
    const lastMessage = conv.messages[0] || null;
    const unreadCount = conv._count.messages;

    return {
      id: conv.id,
      otherUser,
      lastMessage,
      unreadCount,
      lastMessageAt: conv.lastMessageAt,
      createdAt: conv.createdAt,
    };
  });

  res.json({
    success: true,
    data: {
      conversations: formattedConversations,
      pagination: {
        page,
        limit,
        hasMore: conversations.length === limit,
      },
    },
  });
});

export const getOrCreateConversation = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { otherUserId } = req.params;
  const otherUserIdInt = parseInt(otherUserId);

  if (userId === otherUserIdInt) {
    throw new ForbiddenError('Cannot create conversation with yourself');
  }

  // Check if other user exists
  const otherUser = await prisma.user.findUnique({
    where: { id: otherUserIdInt },
    select: {
      id: true,
      username: true,
      fullName: true,
      avatarUrl: true,
      isOnline: true,
      lastSeenAt: true,
    },
  });

  if (!otherUser) {
    throw new NotFoundError('User not found');
  }

  // Try to find existing conversation
  let conversation = await prisma.conversation.findFirst({
    where: {
      OR: [
        { user1Id: userId, user2Id: otherUserIdInt },
        { user1Id: otherUserIdInt, user2Id: userId },
      ],
    },
    include: {
      _count: {
        select: {
          messages: {
            where: {
              receiverId: userId,
              isRead: false,
            },
          },
        },
      },
    },
  });

  // Create conversation if it doesn't exist
  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        user1Id: Math.min(userId, otherUserIdInt),
        user2Id: Math.max(userId, otherUserIdInt),
      },
      include: {
        _count: {
          select: {
            messages: {
              where: {
                receiverId: userId,
                isRead: false,
              },
            },
          },
        },
      },
    });
  }

  res.json({
    success: true,
    data: {
      conversation: {
        id: conversation.id,
        otherUser,
        unreadCount: conversation._count.messages,
        createdAt: conversation.createdAt,
      },
    },
  });
});

export const getMessages = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId } = req.params;
  const { page = 1, limit = 50 } = req.query as any;
  const skip = (page - 1) * limit;

  // Verify user is part of this conversation
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: parseInt(conversationId),
      OR: [
        { user1Id: userId },
        { user2Id: userId },
      ],
    },
  });

  if (!conversation) {
    throw new NotFoundError('Conversation not found');
  }

  const [messages, total] = await Promise.all([
    prisma.message.findMany({
      where: { conversationId: parseInt(conversationId) },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.message.count({
      where: { conversationId: parseInt(conversationId) },
    }),
  ]);

  res.json({
    success: true,
    data: {
      messages: messages.reverse(), // Reverse to show oldest first
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});

export const sendMessage = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId } = req.params;
  const { content } = req.body;

  // Verify conversation exists and user is part of it
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: parseInt(conversationId),
      OR: [
        { user1Id: userId },
        { user2Id: userId },
      ],
    },
  });

  if (!conversation) {
    throw new NotFoundError('Conversation not found');
  }

  // Determine receiver
  const receiverId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;

  // Handle media uploads
  let mediaUrls: string[] = [];
  if (req.files && Array.isArray(req.files) && req.files.length > 0) {
    const uploadResults = await uploadMultipleToCloudinary(req.files, 'messages');
    mediaUrls = uploadResults.map(result => result.secureUrl);
  }

  // Create message
  const message = await prisma.message.create({
    data: {
      content,
      mediaUrls,
      conversationId: parseInt(conversationId),
      senderId: userId,
      receiverId,
    },
    include: {
      sender: {
        select: {
          id: true,
          username: true,
          fullName: true,
          avatarUrl: true,
        },
      },
    },
  });

  // Update conversation last message time
  await prisma.conversation.update({
    where: { id: parseInt(conversationId) },
    data: { lastMessageAt: new Date() },
  });

  logger.info(`Message sent from user ${req.user!.username} in conversation ${conversationId}`);

  res.status(201).json({
    success: true,
    message: 'Message sent successfully',
    data: { message },
  });
});

export const markMessagesAsRead = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId } = req.params;

  // Verify conversation exists and user is part of it
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: parseInt(conversationId),
      OR: [
        { user1Id: userId },
        { user2Id: userId },
      ],
    },
  });

  if (!conversation) {
    throw new NotFoundError('Conversation not found');
  }

  // Mark all unread messages as read
  const updatedMessages = await prisma.message.updateMany({
    where: {
      conversationId: parseInt(conversationId),
      receiverId: userId,
      isRead: false,
    },
    data: { isRead: true },
  });

  res.json({
    success: true,
    message: 'Messages marked as read',
    data: { updatedCount: updatedMessages.count },
  });
});

export const deleteMessage = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { messageId } = req.params;

  // Check if message exists and belongs to user
  const existingMessage = await prisma.message.findUnique({
    where: { id: parseInt(messageId) },
    select: { senderId: true, mediaUrls: true },
  });

  if (!existingMessage) {
    throw new NotFoundError('Message not found');
  }

  if (existingMessage.senderId !== userId) {
    throw new ForbiddenError('You can only delete your own messages');
  }

  // Delete message
  await prisma.message.delete({
    where: { id: parseInt(messageId) },
  });

  logger.info(`Message deleted: ${messageId} by user ${req.user!.username}`);

  res.json({
    success: true,
    message: 'Message deleted successfully',
  });
});

export const searchMessages = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId } = req.params;
  const { query, page = 1, limit = 20 } = req.query as any;

  if (!query || query.trim().length < 2) {
    return res.json({
      success: true,
      data: {
        messages: [],
        pagination: { page, limit, total: 0, pages: 0 },
      },
    });
  }

  // Verify conversation exists and user is part of it
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: parseInt(conversationId),
      OR: [
        { user1Id: userId },
        { user2Id: userId },
      ],
    },
  });

  if (!conversation) {
    throw new NotFoundError('Conversation not found');
  }

  const skip = (page - 1) * limit;
  const searchTerm = query.trim();

  const [messages, total] = await Promise.all([
    prisma.message.findMany({
      where: {
        conversationId: parseInt(conversationId),
        content: { contains: searchTerm, mode: 'insensitive' },
      },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.message.count({
      where: {
        conversationId: parseInt(conversationId),
        content: { contains: searchTerm, mode: 'insensitive' },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      messages,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
});