import { env } from '../config/env.js';
import {
  EMAIL_DELIVERY_STATUSES,
  EmailNotification,
} from '../models/EmailNotification.model.js';
import { classifySmtpError, isEmailConfigured, sendEmail } from '../email/smtpProvider.js';
import { logger } from '../utils/logger.js';

let workerTimer = null;
let workerRunning = false;

const STALE_LOCK_MS = 2 * 60 * 1000;

export const computeBackoffMs = (attemptCount) => {
  const exp = env.emailRetryBaseMs * 2 ** Math.max(0, attemptCount - 1);
  return Math.min(exp, env.emailRetryMaxMs);
};

export const enqueueEmailNotification = async ({
  recipientEmail,
  recipientUser = null,
  organization = null,
  notificationType,
  relatedEntityType = null,
  relatedEntityId = null,
  relatedReference = null,
  idempotencyKey,
  subject,
  textBody,
  htmlBody,
  containsSensitiveLink = false,
  maxAttempts = env.emailMaxRetries,
}) => {
  if (!recipientEmail || !idempotencyKey || !subject) return null;

  try {
    const job = await EmailNotification.create({
      recipientEmail: recipientEmail.trim().toLowerCase(),
      recipientUser,
      organization,
      notificationType,
      channel: 'email',
      relatedEntityType,
      relatedEntityId,
      relatedReference,
      idempotencyKey,
      subject,
      textBody,
      htmlBody,
      containsSensitiveLink,
      status: EMAIL_DELIVERY_STATUSES.PENDING,
      attemptCount: 0,
      maxAttempts,
      nextRetryAt: new Date(),
    });
    return job;
  } catch (err) {
    // Idempotency: ignore duplicate key errors silently so retries never double-send.
    if (err?.code === 11000) {
      return null;
    }
    logger.warn('Failed to enqueue email notification', { message: err.message });
    return null;
  }
};

export const claimNextPendingEmailJob = async () => {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_LOCK_MS);

  return EmailNotification.findOneAndUpdate(
    {
      $or: [
        {
          status: { $in: [EMAIL_DELIVERY_STATUSES.PENDING, EMAIL_DELIVERY_STATUSES.RETRYING] },
          nextRetryAt: { $lte: now },
        },
        {
          status: EMAIL_DELIVERY_STATUSES.PROCESSING,
          lockedAt: { $lte: staleBefore },
        },
      ],
    },
    {
      $set: {
        status: EMAIL_DELIVERY_STATUSES.PROCESSING,
        lockedAt: now,
        lastAttemptedAt: now,
      },
      $inc: { attemptCount: 1 },
    },
    {
      sort: { nextRetryAt: 1, createdAt: 1 },
      returnDocument: 'after',
    }
  );
};

export const processEmailJob = async (job) => {
  try {
    const result = await sendEmail({
      to: job.recipientEmail,
      subject: job.subject,
      text: job.textBody,
      html: job.htmlBody,
    });

    const update = {
      status: EMAIL_DELIVERY_STATUSES.SENT,
      sentAt: new Date(),
      lockedAt: null,
      lastError: null,
      providerMessageId: result?.messageId || null,
    };
    // Scrub raw verification links after successful delivery.
    if (job.containsSensitiveLink) {
      update.textBody = '[scrubbed after send]';
      update.htmlBody = '[scrubbed after send]';
    }

    await EmailNotification.updateOne({ _id: job._id }, { $set: update });
    return { status: 'SENT', id: job._id };
  } catch (err) {
    const { permanent, message } = classifySmtpError(err);
    const exhausted = job.attemptCount >= job.maxAttempts;

    if (permanent || exhausted) {
      await EmailNotification.updateOne(
        { _id: job._id },
        {
          $set: {
            status: EMAIL_DELIVERY_STATUSES.FAILED,
            lockedAt: null,
            lastError: message,
          },
        }
      );
      return { status: 'FAILED', id: job._id, error: message };
    }

    const nextRetryAt = new Date(Date.now() + computeBackoffMs(job.attemptCount));
    await EmailNotification.updateOne(
      { _id: job._id },
      {
        $set: {
          status: EMAIL_DELIVERY_STATUSES.RETRYING,
          lockedAt: null,
          nextRetryAt,
          lastError: message,
        },
      }
    );
    return { status: 'RETRYING', id: job._id, nextRetryAt };
  }
};

export const processPendingEmailJobs = async ({ limit = 10 } = {}) => {
  const results = [];
  for (let i = 0; i < limit; i += 1) {
    const job = await claimNextPendingEmailJob();
    if (!job) break;
    results.push(await processEmailJob(job));
  }
  return results;
};

export const startEmailWorker = () => {
  if (workerTimer) return;
  if (!isEmailConfigured()) {
    logger.info('Email SMTP credentials not configured; email delivery worker running in standby mode.');
  }

  workerTimer = setInterval(async () => {
    if (workerRunning) return;
    workerRunning = true;
    try {
      await processPendingEmailJobs({ limit: 10 });
    } catch (err) {
      logger.warn('Email worker cycle error', { message: err.message });
    } finally {
      workerRunning = false;
    }
  }, env.emailWorkerIntervalMs);

  if (typeof workerTimer.unref === 'function') {
    workerTimer.unref();
  }
};

export const stopEmailWorker = () => {
  if (!workerTimer) return;
  clearInterval(workerTimer);
  workerTimer = null;
};
