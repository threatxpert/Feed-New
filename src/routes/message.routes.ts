import express from 'express';
import {
  getConversations,
  getOrCreateConversation,
  getMessages,
  sendMessage,
  markMessagesAsRead,
  deleteMessage,
  searchMessages,
} from '../controllers/message.controller';
import { authenticateToken } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validation';
import { uploadMiddleware, handleUploadError } from '../middleware/upload';
import { commentLimiter } from '../middleware/rateLimiter';
import { 
  sendMessageSchema,
  paginationSchema,
  searchSchema
} from '../middleware/validation';

const router = express.Router();

// Conversation management
router.get('/conversations', 
  authenticateToken, 
  validateQuery(paginationSchema), 
  getConversations
);

router.get('/conversations/:otherUserId', 
  authenticateToken, 
  getOrCreateConversation
);

// Message management
router.get('/conversations/:conversationId/messages', 
  authenticateToken, 
  validateQuery(paginationSchema), 
  getMessages
);

router.post('/conversations/:conversationId/messages', 
  authenticateToken, 
  commentLimiter,
  uploadMiddleware,
  handleUploadError,
  validateBody(sendMessageSchema), 
  sendMessage
);

router.patch('/conversations/:conversationId/read', 
  authenticateToken, 
  markMessagesAsRead
);

router.delete('/messages/:messageId', 
  authenticateToken, 
  deleteMessage
);

// Message search
router.get('/conversations/:conversationId/search', 
  authenticateToken, 
  validateQuery(searchSchema), 
  searchMessages
);

export default router;