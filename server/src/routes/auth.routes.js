import { Router } from 'express';
import {
  changePassword,
  getMe,
  login,
  logout,
  refresh,
  register,
  resendVerification,
  updateProfile,
  verifyEmail,
} from '../controllers/auth.controller.js';
import {
  createRateLimiter,
  requireAuth,
  requireAuthAllowPendingPassword,
  validateRequest,
} from '../middleware/index.js';
import {
  validateChangePasswordBody,
  validateLoginBody,
  validateRegisterBody,
  validateUpdateProfileBody,
} from '../validators/auth.validator.js';

const router = Router();

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const registerLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 15,
  keyPrefix: 'auth-register',
  message: 'Too many registration attempts. Please try again later.',
});

const loginLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 20,
  keyPrefix: 'auth-login',
  message: 'Too many login attempts. Please try again later.',
});

const refreshLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 40,
  keyPrefix: 'auth-refresh',
  message: 'Too many session refresh requests. Please try again later.',
});

const passwordLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 10,
  keyPrefix: 'auth-password',
  message: 'Too many password change attempts. Please try again later.',
});

const verificationLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxRequests: 10,
  keyPrefix: 'auth-verify-email',
  message: 'Too many verification requests. Please try again later.',
});

router.post('/register', registerLimiter, validateRequest({ body: validateRegisterBody }), register);
router.post('/verify-email', verificationLimiter, verifyEmail);
router.post('/resend-verification', verificationLimiter, resendVerification);
router.post('/login', loginLimiter, validateRequest({ body: validateLoginBody }), login);
router.post('/logout', logout);
router.post('/refresh', refreshLimiter, refresh);

router.get('/me', requireAuthAllowPendingPassword, getMe);
router.patch(
  '/profile',
  requireAuth,
  validateRequest({ body: validateUpdateProfileBody }),
  updateProfile
);
router.patch(
  '/change-password',
  requireAuthAllowPendingPassword,
  passwordLimiter,
  validateRequest({ body: validateChangePasswordBody }),
  changePassword
);

export default router;
