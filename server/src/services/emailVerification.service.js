import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { buildVerificationEmail } from '../email/templates.js';
import { ApiError } from '../utils/ApiError.js';
import { enqueueEmailNotification } from './emailNotification.service.js';

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export const hashVerificationToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

export const issueAndQueueVerificationEmail = async (user) => {
  if (!user?._id || !user?.email) return null;

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);

  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: expiresAt,
        emailVerificationSentAt: new Date(),
      },
    }
  );

  const clientBase = (env.clientUrl || 'http://localhost:5173').replace(/\/+$/, '');
  const verifyUrl = `${clientBase}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const content = buildVerificationEmail({ name: user.name, verifyUrl });

  return enqueueEmailNotification({
    recipientEmail: user.email,
    recipientUser: user._id,
    organization: user.organization?._id || user.organization || null,
    notificationType: 'email_verification',
    relatedEntityType: 'user',
    relatedEntityId: user._id,
    idempotencyKey: `verify:${String(user._id)}:${tokenHash.slice(0, 16)}`,
    subject: content.subject,
    textBody: content.text,
    htmlBody: content.html,
    containsSensitiveLink: true,
  });
};

export const verifyEmailByToken = async (rawToken) => {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.trim().length < 16) {
    throw ApiError.badRequest('Invalid verification token', 'INVALID_VERIFICATION_TOKEN');
  }

  const tokenHash = hashVerificationToken(rawToken.trim());
  const now = new Date();

  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
  }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

  if (!user) {
    throw ApiError.badRequest(
      'This verification link is invalid or has already been used.',
      'INVALID_VERIFICATION_TOKEN'
    );
  }

  if (!user.emailVerificationExpiresAt || user.emailVerificationExpiresAt <= now) {
    throw ApiError.badRequest(
      'This verification link has expired. Please request a new one.',
      'EXPIRED_VERIFICATION_TOKEN'
    );
  }

  user.isEmailVerified = true;
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpiresAt = null;
  await user.save();

  return user;
};

export const resendVerificationEmail = async (email) => {
  if (!email || typeof email !== 'string') {
    return { queued: false };
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (!user || !user.isActive || user.isEmailVerified) {
    // Non-enumerating response.
    return { queued: false };
  }

  await issueAndQueueVerificationEmail(user);
  return { queued: true };
};
