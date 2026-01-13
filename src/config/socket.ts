import { Server, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { prisma } from './database';
import { logger } from '../utils/logger';

interface AuthenticatedSocket extends Socket {
  userId?: number;
  username?: string;
}

export const initializeSocket = (server: HttpServer) => {
  const io = new Server(server, {
    cors: {
      origin: process.env.NODE_ENV === 'production' 
        ? ['https://yourdomain.com'] 
        : ['http://localhost:3000', 'http://localhost:5173'],
      credentials: true,
    },
  });

  // Authentication middleware for Socket.IO
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      
      // Verify user exists and is active
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: {
          id: true,
          username: true,
          isActive: true,
        }
      });

      if (!user || !user.isActive) {
        return next(new Error('Authentication error'));
      }

      socket.userId = user.id;
      socket.username = user.username;
      next();
    } catch (error) {
      logger.error('Socket authentication error:', error);
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', async (socket: AuthenticatedSocket) => {
    const userId = socket.userId!;
    const username = socket.username!;

    logger.info(`User connected: ${username} (${userId})`);

    // Join user to their personal room
    socket.join(`user_${userId}`);

    // Update user online status
    await prisma.user.update({
      where: { id: userId },
      data: { 
        isOnline: true,
        lastSeenAt: new Date(),
      },
    });

    // Broadcast online status to friends
    const friends = await getUserFriends(userId);
    friends.forEach(friendId => {
      socket.to(`user_${friendId}`).emit('user_online', {
        userId,
        username,
        isOnline: true,
      });
    });

    // Handle joining conversation rooms
    socket.on('join_conversation', async (conversationId: number) => {
      try {
        // Verify user is part of this conversation
        const conversation = await prisma.conversation.findFirst({
          where: {
            id: conversationId,
            OR: [
              { user1Id: userId },
              { user2Id: userId },
            ],
          },
        });

        if (conversation) {
          socket.join(`conversation_${conversationId}`);
          logger.info(`User ${username} joined conversation ${conversationId}`);
        }
      } catch (error) {
        logger.error('Error joining conversation:', error);
      }
    });

    // Handle leaving conversation rooms
    socket.on('leave_conversation', (conversationId: number) => {
      socket.leave(`conversation_${conversationId}`);
      logger.info(`User ${username} left conversation ${conversationId}`);
    });

    // Handle sending messages
    socket.on('send_message', async (data: {
      conversationId: number;
      content: string;
      receiverId: number;
    }) => {
      try {
        const { conversationId, content, receiverId } = data;

        // Verify conversation exists and user is part of it
        const conversation = await prisma.conversation.findFirst({
          where: {
            id: conversationId,
            OR: [
              { user1Id: userId },
              { user2Id: userId },
            ],
          },
        });

        if (!conversation) {
          socket.emit('error', { message: 'Conversation not found' });
          return;
        }

        // Create message
        const message = await prisma.message.create({
          data: {
            content,
            conversationId,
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
          where: { id: conversationId },
          data: { lastMessageAt: new Date() },
        });

        // Emit message to conversation room
        io.to(`conversation_${conversationId}`).emit('new_message', message);

        // Send notification to receiver if they're not in the conversation room
        const receiverSockets = await io.in(`user_${receiverId}`).fetchSockets();
        const receiverInConversation = receiverSockets.some(s => 
          s.rooms.has(`conversation_${conversationId}`)
        );

        if (!receiverInConversation) {
          io.to(`user_${receiverId}`).emit('message_notification', {
            conversationId,
            message: {
              id: message.id,
              content: message.content,
              sender: message.sender,
              createdAt: message.createdAt,
            },
          });
        }

        logger.info(`Message sent from ${username} to user ${receiverId}`);
      } catch (error) {
        logger.error('Error sending message:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Handle typing indicators
    socket.on('typing_start', (data: { conversationId: number; receiverId: number }) => {
      socket.to(`conversation_${data.conversationId}`).emit('user_typing', {
        userId,
        username,
        isTyping: true,
      });
    });

    socket.on('typing_stop', (data: { conversationId: number; receiverId: number }) => {
      socket.to(`conversation_${data.conversationId}`).emit('user_typing', {
        userId,
        username,
        isTyping: false,
      });
    });

    // Handle message read status
    socket.on('mark_messages_read', async (data: { conversationId: number }) => {
      try {
        await prisma.message.updateMany({
          where: {
            conversationId: data.conversationId,
            receiverId: userId,
            isRead: false,
          },
          data: { isRead: true },
        });

        // Notify sender that messages were read
        socket.to(`conversation_${data.conversationId}`).emit('messages_read', {
          conversationId: data.conversationId,
          readBy: userId,
        });
      } catch (error) {
        logger.error('Error marking messages as read:', error);
      }
    });

    // Handle disconnect
    socket.on('disconnect', async () => {
      logger.info(`User disconnected: ${username} (${userId})`);

      // Update user offline status
      await prisma.user.update({
        where: { id: userId },
        data: { 
          isOnline: false,
          lastSeenAt: new Date(),
        },
      });

      // Broadcast offline status to friends
      const friends = await getUserFriends(userId);
      friends.forEach(friendId => {
        socket.to(`user_${friendId}`).emit('user_online', {
          userId,
          username,
          isOnline: false,
          lastSeenAt: new Date(),
        });
      });
    });
  });

  return io;
};

// Helper function to get user's friends (followers + following)
const getUserFriends = async (userId: number): Promise<number[]> => {
  const [followers, following] = await Promise.all([
    prisma.follow.findMany({
      where: { followingId: userId },
      select: { followerId: true },
    }),
    prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    }),
  ]);

  const friendIds = new Set([
    ...followers.map(f => f.followerId),
    ...following.map(f => f.followingId),
  ]);

  return Array.from(friendIds);
};

export { AuthenticatedSocket };