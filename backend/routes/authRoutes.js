import { Router } from 'express';
import {
  getAuthConfig,
  googleOAuthRedirect,
  googleOAuthCallback,
  googleConnect,
  login,
  getMe,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/config', getAuthConfig);
router.get('/google/redirect', googleOAuthRedirect);
router.get('/google/callback', googleOAuthCallback);
router.post('/google', googleConnect);
router.post('/login', login);
router.get('/me', requireAuth, getMe);

export default router;
