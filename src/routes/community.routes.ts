import express from 'express';
import { authenticateToken } from '../middleware/auth';
import {
  getAllCommunities,
  getFeaturedCommunities,
  getRecommendedCommunities,
  getUserCommunities,
  getCommunityCategories,
  joinCommunity,
  leaveCommunity,
  createCommunity,
  getCommunityPosts,
  getCommunityById
} from '../controllers/community.controller';

const router = express.Router();

router.get('/', authenticateToken, getAllCommunities);
router.get('/featured', authenticateToken, getFeaturedCommunities);
router.get('/recommended', authenticateToken, getRecommendedCommunities);
router.get('/my', authenticateToken, getUserCommunities);
router.get('/categories', authenticateToken, getCommunityCategories);
router.post('/', authenticateToken, createCommunity);
router.get('/:communityId', authenticateToken, getCommunityById);
router.get('/:communityId/posts', authenticateToken, getCommunityPosts);
router.post('/:communityId/join', authenticateToken, joinCommunity);
router.delete('/:communityId/leave', authenticateToken, leaveCommunity);

export default router;