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
import { authRateLimiter } from '../middleware/securityMiddleware.js';

const router = Router();

router.get('/config', getAuthConfig);
router.get('/google/redirect', authRateLimiter, googleOAuthRedirect);
router.get('/google/callback', googleOAuthCallback);
router.post('/google', authRateLimiter, googleConnect);
router.post('/login', authRateLimiter, login);
router.get('/me', requireAuth, getMe);

export default router;
