import { Router } from 'express';
import {
  processLesson,
  getAllLessons,
  getLessonById,
  deleteLesson,
} from '../controllers/lessonController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { lessonProcessLimiter } from '../middleware/securityMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/process', lessonProcessLimiter, processLesson);
router.get('/', getAllLessons);
router.get('/:id', getLessonById);
router.delete('/:id', deleteLesson);

export default router;
