import { prisma } from '../config/database';
import { logger } from '../utils/logger';

export interface CreateNotificationData {
  type: 'like' | 'comment' | 'follow' | 'mention';
  message: string;
  senderId?: number;
  receiverId: number;
  postId?: number;
}

export const createNotification = async (data: CreateNotificationData) => {
  try {
    const notification = await prisma.notification.create({
      data,
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          }
        },
        post: {
          select: {
            id: true,
            content: true,
          }
        }
      }
    });

    logger.info(`Notification created: ${notification.type} for user ${notification.receiverId}`);
    
    // TODO: Implement real-time notification via WebSocket
    // io.to(`user_${notification.receiverId}`).emit('notification', notification);
    
    return notification;
  } catch (error) {
    logger.error('Error creating notification:', error);
    throw error;
  }
};

export const getNotifications = async (userId: number, page: number = 1, limit: number = 20) => {
  try {
    const skip = (page - 1) * limit;
    
    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where: { receiverId: userId },
        include: {
          sender: {
            select: {
              id: true,
              username: true,
              fullName: true,
              avatarUrl: true,
            }
          },
          post: {
            select: {
              id: true,
              content: true,
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.notification.count({
        where: { receiverId: userId }
      })
    ]);

    return {
      notifications,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      }
    };
  } catch (error) {
    logger.error('Error fetching notifications:', error);
    throw error;
  }
};

export const markNotificationAsRead = async (notificationId: number, userId: number) => {
  try {
    const notification = await prisma.notification.updateMany({
      where: {
        id: notificationId,
        receiverId: userId,
      },
      data: {
        isRead: true,
      }
    });

    return notification.count > 0;
  } catch (error) {
    logger.error('Error marking notification as read:', error);
    throw error;
  }
};

export const markAllNotificationsAsRead = async (userId: number) => {
  try {
    await prisma.notification.updateMany({
      where: {
        receiverId: userId,
        isRead: false,
      },
      data: {
        isRead: true,
      }
    });

    logger.info(`Marked all notifications as read for user ${userId}`);
  } catch (error) {
    logger.error('Error marking all notifications as read:', error);
    throw error;
  }
};