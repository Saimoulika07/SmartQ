import {
  changeUserPassword,
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshSession,
  registerUser,
  updateUserProfile,
} from '../services/auth.service.js';
import {
  issueAndQueueVerificationEmail,
  resendVerificationEmail,
  verifyEmailByToken,
} from '../services/emailVerification.service.js';
import { isEmailConfigured } from '../email/smtpProvider.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  clearRefreshTokenCookie,
  getRefreshTokenFromRequest,
  setRefreshTokenCookie,
} from '../utils/cookies.js';

const getClientMeta = (req) => ({
  userAgent: req.headers['user-agent'] || null,
  ipAddress: req.ip || req.socket?.remoteAddress || null,
});

export const register = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await registerUser(req.body, getClientMeta(req));
  setRefreshTokenCookie(res, refreshToken);
  return ApiResponse.created(res, 'Registration successful', { user, accessToken });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await verifyEmailByToken(req.body?.token);
  return ApiResponse.ok(res, 'Email verified successfully.', { user });
});

export const resendVerification = asyncHandler(async (req, res) => {
  await resendVerificationEmail(req.body?.email || req.user?.email);
  return ApiResponse.ok(
    res,
    'If an unverified account exists for that email, a verification link has been sent.',
    null
  );
});

export const login = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await loginUser(req.body, getClientMeta(req));
  setRefreshTokenCookie(res, refreshToken);
  return ApiResponse.ok(res, 'Login successful', { user, accessToken });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = getRefreshTokenFromRequest(req);
  try {
    const { user, accessToken, refreshToken } = await refreshSession(
      rawRefreshToken,
      getClientMeta(req)
    );
    setRefreshTokenCookie(res, refreshToken);
    return ApiResponse.ok(res, 'Session refreshed', { user, accessToken });
  } catch (error) {
    clearRefreshTokenCookie(res);
    throw error;
  }
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = getRefreshTokenFromRequest(req);
  await logoutUser(rawRefreshToken);
  clearRefreshTokenCookie(res);
  return ApiResponse.ok(res, 'Logout successful', null);
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.user._id);
  return ApiResponse.ok(res, 'Authenticated user retrieved', { user });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await updateUserProfile(req.user._id, req.body);
  return ApiResponse.ok(res, 'Profile updated successfully', { user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await changeUserPassword(
    req.user._id,
    req.body,
    getClientMeta(req)
  );
  setRefreshTokenCookie(res, refreshToken);
  return ApiResponse.ok(res, 'Password updated successfully', { user, accessToken });
});
