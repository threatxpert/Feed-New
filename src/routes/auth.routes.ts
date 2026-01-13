import express from 'express';
import { 
  register, 
  login, 
  refreshToken, 
  logout, 
  getProfile, 
  changePassword,
  getFollowers,
  getFollowing,
  getMyPosts,
  getMyLikedPosts,
  getMyComments,
} from '../controllers/auth.controller';
import { authenticateToken } from '../middleware/auth';
import { validateBody } from '../middleware/validation';
import { authLimiter } from '../middleware/rateLimiter';
import { 
  registerSchema, 
  loginSchema,
  updateProfileSchema 
} from '../utils/validators';

const router = express.Router();

// Public routes
router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/refresh-token', refreshToken);

// Protected routes
router.post('/logout', authenticateToken, logout);
router.get('/profile', authenticateToken, getProfile);
router.patch('/change-password', authenticateToken, changePassword);
router.get('/followers', authenticateToken, getFollowers);
router.get('/following', authenticateToken, getFollowing);
router.get('/my-posts', authenticateToken, getMyPosts);
router.get('/my-liked-posts', authenticateToken, getMyLikedPosts);
router.get('/my-comments', authenticateToken, getMyComments);

export default router;