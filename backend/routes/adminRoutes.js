import { Router } from 'express';
import {
  getAdminStats,
  listUsers,
  updateUserLimit,
  updateUserStatus,
} from '../controllers/adminController.js';
import { requireAuth, requireAdmin } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requireAdmin);

router.get('/stats', getAdminStats);
router.get('/users', listUsers);
router.patch('/users/:id/limit', updateUserLimit);
router.patch('/users/:id/status', updateUserStatus);

export default router;

