import express from 'express';
import {
  createPost,
  getFeed,
  getPost,
  updatePost,
  deletePost,
  likePost,
  unlikePost,
  getPostComments,
  createComment,
  deleteComment,
  searchPosts,
  savePost,
  unsavePost,
  getSavedPosts,
} from '../controllers/post.controller';
import { authenticateToken, optionalAuth } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validation';
import { postLimiter, commentLimiter } from '../middleware/rateLimiter';
import { uploadMiddleware, handleUploadError } from '../middleware/upload';
import { 
  createPostSchema, 
  updatePostSchema, 
  createCommentSchema,
  paginationSchema,
  searchSchema
} from '../utils/validators';

const router = express.Router();

// Post CRUD
router.post('/', 
  authenticateToken, 
  postLimiter,
  uploadMiddleware,
  handleUploadError,
  validateBody(createPostSchema), 
  createPost
);

router.get('/feed', 
  authenticateToken, 
  validateQuery(paginationSchema), 
  getFeed
);

router.get('/search', 
  validateQuery(searchSchema), 
  searchPosts
);

router.get('/:postId', optionalAuth, getPost);
router.patch('/:postId', 
  authenticateToken, 
  validateBody(updatePostSchema), 
  updatePost
);
router.delete('/:postId', authenticateToken, deletePost);

// Post interactions
router.post('/:postId/like', authenticateToken, likePost);
router.delete('/:postId/like', authenticateToken, unlikePost);

// Comments
router.get('/:postId/comments', 
  validateQuery(paginationSchema), 
  getPostComments
);
router.post('/:postId/comments', 
  authenticateToken, 
  commentLimiter,
  validateBody(createCommentSchema), 
  createComment
);
router.delete('/comments/:commentId', authenticateToken, deleteComment);

// Saved Posts
router.get('/saved', authenticateToken, validateQuery(paginationSchema), getSavedPosts);
router.post('/:postId/save', authenticateToken, savePost);
router.delete('/:postId/save', authenticateToken, unsavePost);

export default router;