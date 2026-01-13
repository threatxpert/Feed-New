import express from 'express';
import { authenticateToken } from '../middleware/auth';
import { getAllTags, getTrendingTags, followTag, unfollowTag } from '../controllers/tag.controller';

const router = express.Router();

router.get('/', authenticateToken, getAllTags);
router.get('/trending', authenticateToken, getTrendingTags);
router.post('/:tagId/follow', authenticateToken, followTag);
router.delete('/:tagId/unfollow', authenticateToken, unfollowTag);

export default router;