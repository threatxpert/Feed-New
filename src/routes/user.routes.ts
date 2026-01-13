import express from 'express';
import {
  updateProfile,
  getUserByUsername,
  getUserPosts,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
  searchUsers,
  getOnlineUsers,
  getRecommendedUsers,
} from '../controllers/user.controller';
import { authenticateToken, optionalAuth } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validation';
import { uploadMiddleware, handleUploadError } from '../middleware/upload';
import { updateProfileSchema, paginationSchema, searchSchema } from '../utils/validators';

const router = express.Router();

// Profile management
router.patch('/profile', 
  authenticateToken, 
  uploadMiddleware, 
  handleUploadError,
  validateBody(updateProfileSchema), 
  updateProfile
);

// User lookup - IMPORTANT: search route must come before /:username route
router.get('/search', optionalAuth, validateQuery(searchSchema), searchUsers);
router.get('/online', optionalAuth, getOnlineUsers);
router.get('/recommended', optionalAuth, getRecommendedUsers);
router.get('/:username', optionalAuth, getUserByUsername);
router.get('/:username/posts', validateQuery(paginationSchema), getUserPosts);
router.get('/:username/followers', validateQuery(paginationSchema), getFollowers);
router.get('/:username/following', validateQuery(paginationSchema), getFollowing);

// Follow/Unfollow
router.post('/:userId/follow', authenticateToken, followUser);
router.delete('/:userId/follow', authenticateToken, unfollowUser);

export default router;