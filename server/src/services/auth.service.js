import crypto from 'node:crypto';
import { User } from '../models/User.model.js';
import { Organization } from '../models/Organization.model.js';
import { RefreshToken } from '../models/RefreshToken.model.js';
import { ApiError } from '../utils/ApiError.js';
import {
  ORGANIZATION_STATUSES,
  PUBLIC_REGISTRATION_ROLES,
  USER_ROLES,
} from '../utils/constants.js';
import {
  generateTokenFamily,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokens.js';

const buildSlug = (name) => {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'organization'}-${suffix}`;
};

const USER_POPULATE_SPEC = [
  { path: 'organization', select: 'name slug status isActive rejectionReason suspensionReason timezone' },
  { path: 'assignedBranches', select: 'name branchCode city isActive' },
  { path: 'assignedDepartments', select: 'name departmentCode branch isActive' },
];

const hydrateUserQuery = (query) => query.populate(USER_POPULATE_SPEC);

const extractClientMeta = (reqMeta = {}) => ({
  userAgent: typeof reqMeta.userAgent === 'string' ? reqMeta.userAgent.slice(0, 500) : null,
  ipAddress: typeof reqMeta.ipAddress === 'string' ? reqMeta.ipAddress.slice(0, 100) : null,
});

const sanitizeUser = (user) => {
  if (!user) return null;
  const plain = typeof user.toJSON === 'function' ? user.toJSON() : { ...user };
  delete plain.password;
  delete plain.__v;
  return plain;
};

const issueSessionTokens = async (user, reqMeta = {}, family = null) => {
  const tokenFamily = family || generateTokenFamily();
  const accessToken = signAccessToken(user);
  const { token: refreshToken, expiresAt } = signRefreshToken(user, tokenFamily);
  const tokenHash = hashToken(refreshToken);

  await RefreshToken.create({
    user: user._id,
    tokenHash,
    family: tokenFamily,
    expiresAt,
    ...extractClientMeta(reqMeta),
  });

  return { accessToken, refreshToken, tokenHash, expiresAt };
};

const revokeTokenFamily = async (family, reason) => {
  await RefreshToken.updateMany(
    { family, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } }
  );
};

const revokeAllUserTokens = async (userId, reason) => {
  await RefreshToken.updateMany(
    { user: userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: reason } }
  );
};

export const registerUser = async (payload, reqMeta = {}) => {
  const { name, email, phone, password, role, organizationName } = payload;

  // Strictly block public registration for privileged roles.
  if (!PUBLIC_REGISTRATION_ROLES.includes(role)) {
    throw ApiError.forbidden(
      'Public registration is only allowed for customer and organization_admin accounts',
      'ROLE_NOT_ALLOWED'
    );
  }

  const existing = await User.findOne({ email }).select('_id').lean();
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_ALREADY_EXISTS');
  }

  const user = await User.create({
    name,
    email,
    phone,
    password,
    role,
    isActive: true,
    isEmailVerified: false,
    lastLogin: new Date(),
  });

  let organization = null;

  if (role === USER_ROLES.ORGANIZATION_ADMIN) {
    try {
      organization = await Organization.create({
        name: organizationName,
        slug: buildSlug(organizationName),
        adminUser: user._id,
        contactEmail: email,
        contactPhone: phone,
        status: ORGANIZATION_STATUSES.PENDING_APPROVAL,
        statusHistory: [
          {
            status: ORGANIZATION_STATUSES.PENDING_APPROVAL,
            changedBy: user._id,
            reason: 'Initial organization registration',
            changedAt: new Date(),
          },
        ],
        isActive: true,
      });

      user.organization = organization._id;
      await user.save();
    } catch (error) {
      // Roll back the user record if organization creation fails.
      await User.findByIdAndDelete(user._id);
      throw error;
    }
  }

  const hydratedUser = organization
    ? await User.findById(user._id).populate('organization', 'name slug status isActive rejectionReason suspensionReason')
    : user;

  const { accessToken, refreshToken } = await issueSessionTokens(hydratedUser, reqMeta);

  return {
    user: sanitizeUser(hydratedUser),
    accessToken,
    refreshToken,
  };
};

export const loginUser = async ({ email, password }, reqMeta = {}) => {
  const user = await hydrateUserQuery(User.findOne({ email }).select('+password'));

  if (!user) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const passwordMatches = await user.comparePassword(password);
  if (!passwordMatches) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw ApiError.forbidden(
      'Your account has been deactivated. Contact support.',
      'ACCOUNT_INACTIVE'
    );
  }

  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  const { accessToken, refreshToken } = await issueSessionTokens(user, reqMeta);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
};

export const refreshSession = async (rawRefreshToken, reqMeta = {}) => {
  if (!rawRefreshToken) {
    throw ApiError.unauthorized('Refresh token is missing', 'REFRESH_TOKEN_MISSING');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Refresh token has expired', 'REFRESH_TOKEN_EXPIRED');
    }
    throw ApiError.unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const presentedHash = hashToken(rawRefreshToken);
  const storedToken = await RefreshToken.findOne({ tokenHash: presentedHash });

  if (!storedToken) {
    // Unknown token with valid signature: revoke its family defensively.
    await revokeTokenFamily(decoded.family, 'unrecognized_token');
    throw ApiError.unauthorized('Invalid or revoked refresh token', 'INVALID_REFRESH_TOKEN');
  }

  if (storedToken.revokedAt) {
    // Reuse of a rotated/revoked refresh token indicates possible theft: revoke entire family.
    await revokeTokenFamily(storedToken.family, 'reuse_detected');
    throw ApiError.unauthorized(
      'Refresh token reuse detected. Please log in again.',
      'TOKEN_REUSE_DETECTED'
    );
  }

  if (storedToken.expiresAt.getTime() <= Date.now()) {
    storedToken.revokedAt = new Date();
    storedToken.revokedReason = 'expired';
    await storedToken.save();
    throw ApiError.unauthorized('Refresh token has expired', 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await hydrateUserQuery(User.findById(storedToken.user));

  if (!user) {
    await revokeTokenFamily(storedToken.family, 'user_missing');
    throw ApiError.unauthorized('Account associated with this session no longer exists', 'INVALID_REFRESH_TOKEN');
  }

  if (!user.isActive) {
    await revokeAllUserTokens(user._id, 'account_inactive');
    throw ApiError.forbidden(
      'Your account has been deactivated. Contact support.',
      'ACCOUNT_INACTIVE'
    );
  }

  const { accessToken, refreshToken, tokenHash: newHash } = await issueSessionTokens(
    user,
    reqMeta,
    storedToken.family
  );

  storedToken.revokedAt = new Date();
  storedToken.revokedReason = 'rotated';
  storedToken.replacedByTokenHash = newHash;
  await storedToken.save();

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
};

export const logoutUser = async (rawRefreshToken) => {
  if (!rawRefreshToken) return;

  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await RefreshToken.findOne({ tokenHash });

  if (storedToken && !storedToken.revokedAt) {
    storedToken.revokedAt = new Date();
    storedToken.revokedReason = 'logout';
    await storedToken.save();
  }
};

export const getCurrentUser = async (userId) => {
  const user = await hydrateUserQuery(User.findById(userId));
  if (!user) {
    throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
};

export const updateUserProfile = async (userId, updates) => {
  const user = await hydrateUserQuery(User.findById(userId));
  if (!user) {
    throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  }

  // Explicitly allow-list mutable profile fields to prevent role/status escalation.
  if (typeof updates.name === 'string') {
    user.name = updates.name;
  }
  if (typeof updates.phone === 'string') {
    user.phone = updates.phone;
  }

  await user.save();
  return sanitizeUser(user);
};

export const changeUserPassword = async (
  userId,
  { currentPassword, newPassword },
  reqMeta = {}
) => {
  const user = await hydrateUserQuery(User.findById(userId).select('+password'));

  if (!user) {
    throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  }

  const matches = await user.comparePassword(currentPassword);
  if (!matches) {
    throw ApiError.badRequest('Current password is incorrect', null, 'INVALID_CURRENT_PASSWORD');
  }

  user.password = newPassword;
  user.mustChangePassword = false;
  await user.save();

  // Revoke every existing session so old refresh tokens cannot be reused.
  await revokeAllUserTokens(user._id, 'password_changed');

  // Issue a fresh session for the current device.
  const { accessToken, refreshToken } = await issueSessionTokens(user, reqMeta);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
};
