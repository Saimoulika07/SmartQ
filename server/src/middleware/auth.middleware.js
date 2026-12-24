import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { USER_ROLES } from '../utils/constants.js';
import { verifyAccessToken } from '../utils/tokens.js';

const extractBearerToken = (authorizationHeader) => {
  if (!authorizationHeader || typeof authorizationHeader !== 'string') return null;
  const [scheme, token] = authorizationHeader.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  return token;
};

const createAuthMiddleware = ({ allowPendingPassword = false } = {}) =>
  asyncHandler(async (req, _res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      throw ApiError.unauthorized('Authentication token is required', 'AUTH_TOKEN_MISSING');
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error?.name === 'TokenExpiredError') {
        throw ApiError.unauthorized('Access token has expired', 'TOKEN_EXPIRED');
      }
      throw ApiError.unauthorized('Invalid access token', 'INVALID_TOKEN');
    }

    const user = await User.findById(decoded.sub).populate(
      'organization',
      'name slug status isActive rejectionReason suspensionReason'
    );

    if (!user) {
      throw ApiError.unauthorized(
        'Account associated with this token no longer exists',
        'INVALID_TOKEN'
      );
    }

    if (!user.isActive) {
      throw ApiError.forbidden(
        'Your account has been deactivated. Contact support.',
        'ACCOUNT_INACTIVE'
      );
    }

    if (!allowPendingPassword && user.mustChangePassword) {
      throw ApiError.forbidden(
        'You must change your temporary password before accessing this resource.',
        'PASSWORD_CHANGE_REQUIRED'
      );
    }

    req.user = user;
    req.auth = { userId: user._id.toString(), role: user.role };
    next();
  });

export const requireAuth = createAuthMiddleware({ allowPendingPassword: false });

export const requireAuthAllowPendingPassword = createAuthMiddleware({
  allowPendingPassword: true,
});

export const requireEmailVerified = (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized('Authentication required', 'AUTH_TOKEN_MISSING'));
  }

  // Enforce email verification on customer and organization_admin accounts only.
  // Staff (created by Org Admin) and Super Admin remain operational.
  if (
    (req.user.role === USER_ROLES.CUSTOMER ||
      req.user.role === USER_ROLES.ORGANIZATION_ADMIN) &&
    !req.user.isEmailVerified
  ) {
    return next(
      ApiError.forbidden(
        'Please verify your email address before performing this action.',
        'EMAIL_NOT_VERIFIED'
      )
    );
  }

  return next();
};

export const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED'));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      ApiError.forbidden(
        'You do not have permission to access this resource',
        'INSUFFICIENT_PERMISSIONS'
      )
    );
  }

  return next();
};
