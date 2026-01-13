import express from 'express';
import {
  createAiPrompt,
  getAiPrompts,
  getAiPrompt,
  updateAiPrompt,
  deleteAiPrompt,
  generateContent,
  useAiPrompt,
  getAiPromptCategories,
  getPopularAiPrompts,
} from '../controllers/ai.controller';
import { authenticateToken, optionalAuth } from '../middleware/auth';
import { validateBody, validateQuery } from '../middleware/validation';
import { aiLimiter } from '../middleware/rateLimiter';
import { 
  createAiPromptSchema, 
  generateContentSchema,
  paginationSchema
} from '../utils/validators';

const router = express.Router();

// AI Prompt management
router.post('/prompts', 
  authenticateToken, 
  validateBody(createAiPromptSchema), 
  createAiPrompt
);

router.get('/prompts', 
  authenticateToken, 
  validateQuery(paginationSchema), 
  getAiPrompts
);

router.get('/prompts/categories', getAiPromptCategories);
router.get('/prompts/popular', getPopularAiPrompts);

router.get('/prompts/:promptId', authenticateToken, getAiPrompt);
router.patch('/prompts/:promptId', 
  authenticateToken, 
  validateBody(createAiPromptSchema), 
  updateAiPrompt
);
router.delete('/prompts/:promptId', authenticateToken, deleteAiPrompt);

// AI Content generation
router.post('/generate', 
  authenticateToken, 
  aiLimiter,
  validateBody(generateContentSchema), 
  generateContent
);

router.post('/prompts/:promptId/use', 
  authenticateToken, 
  aiLimiter,
  useAiPrompt
);

export default router;