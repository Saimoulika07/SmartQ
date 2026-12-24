import mongoose from 'mongoose';

export const EMAIL_DELIVERY_STATUSES = Object.freeze({
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  SENT: 'SENT',
  RETRYING: 'RETRYING',
  FAILED: 'FAILED',
});

export const ALL_EMAIL_DELIVERY_STATUSES = Object.freeze(
  Object.values(EMAIL_DELIVERY_STATUSES)
);

const emailNotificationSchema = new mongoose.Schema(
  {
    recipientEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true,
    },
    notificationType: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    channel: {
      type: String,
      enum: ['email'],
      default: 'email',
    },
    relatedEntityType: {
      type: String,
      enum: ['user', 'organization', 'appointment', 'queue_ticket', 'queue_session', null],
      default: null,
    },
    relatedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    relatedReference: {
      type: String,
      trim: true,
      default: null,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    textBody: {
      type: String,
      required: true,
    },
    htmlBody: {
      type: String,
      required: true,
    },
    containsSensitiveLink: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ALL_EMAIL_DELIVERY_STATUSES,
      default: EMAIL_DELIVERY_STATUSES.PENDING,
      index: true,
    },
    attemptCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxAttempts: {
      type: Number,
      default: 4,
      min: 1,
      max: 10,
    },
    lastAttemptedAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    providerMessageId: {
      type: String,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.textBody;
        delete ret.htmlBody;
        delete ret.__v;
        return ret;
      },
    },
  }
);

emailNotificationSchema.index({ status: 1, nextRetryAt: 1 });
emailNotificationSchema.index({ recipientUser: 1, createdAt: -1 });
emailNotificationSchema.index({ organization: 1, status: 1, createdAt: -1 });
emailNotificationSchema.index({ relatedEntityType: 1, relatedEntityId: 1 });

export const EmailNotification = mongoose.model('EmailNotification', emailNotificationSchema);
