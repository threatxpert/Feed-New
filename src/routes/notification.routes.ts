import express from 'express';
import { authenticateToken } from '../middleware/auth';
import { validateQuery } from '../middleware/validation';
import { paginationSchema } from '../utils/validators';
import { 
  getNotifications, 
  markNotificationAsRead, 
  markAllNotificationsAsRead 
} from '../services/notification';
import { asyncHandler } from '../middleware/errorHandler';

const router = express.Router();

router.get('/', 
  authenticateToken, 
  validateQuery(paginationSchema),
  asyncHandler(async (req: any, res) => {
    const { page, limit } = req.query;
    const userId = req.user.id;
    
    const result = await getNotifications(userId, page, limit);
    
    res.json({
      success: true,
      data: result,
    });
  })
);

router.patch('/:notificationId/read', 
  authenticateToken,
  asyncHandler(async (req: any, res) => {
    const { notificationId } = req.params;
    const userId = req.user.id;
    
    const success = await markNotificationAsRead(parseInt(notificationId), userId);
    
    if (!success) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }
    
    res.json({
      success: true,
      message: 'Notification marked as read',
    });
  })
);

router.patch('/read-all', 
  authenticateToken,
  asyncHandler(async (req: any, res) => {
    const userId = req.user.id;
    
    await markAllNotificationsAsRead(userId);
    
    res.json({
      success: true,
      message: 'All notifications marked as read',
    });
  })
);

export default router;