import mongoose from 'mongoose';
import {
  ALL_ORGANIZATION_STATUSES,
  DEFAULT_BUSINESS_TIMEZONE,
  ORGANIZATION_STATUSES,
} from '../utils/constants.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Organization name is required'],
      trim: true,
      minlength: [2, 'Organization name must be at least 2 characters'],
      maxlength: [150, 'Organization name cannot exceed 150 characters'],
    },
    slug: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
    },
    adminUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Organization admin reference is required'],
      unique: true,
    },
    contactEmail: {
      type: String,
      required: [true, 'Organization contact email is required'],
      trim: true,
      lowercase: true,
      match: [EMAIL_PATTERN, 'Please provide a valid contact email'],
    },
    contactPhone: {
      type: String,
      required: [true, 'Organization contact phone is required'],
      trim: true,
      maxlength: [20, 'Contact phone cannot exceed 20 characters'],
    },
    timezone: {
      type: String,
      trim: true,
      default: DEFAULT_BUSINESS_TIMEZONE,
      maxlength: [64, 'Timezone cannot exceed 64 characters'],
    },
    status: {
      type: String,
      enum: {
        values: ALL_ORGANIZATION_STATUSES,
        message: 'Invalid organization status',
      },
      default: ORGANIZATION_STATUSES.PENDING_APPROVAL,
      index: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: null,
      maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    suspendedAt: {
      type: Date,
      default: null,
    },
    suspensionReason: {
      type: String,
      trim: true,
      default: null,
      maxlength: [500, 'Suspension reason cannot exceed 500 characters'],
    },
    reactivatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reactivatedAt: {
      type: Date,
      default: null,
    },
    statusHistory: {
      type: [
        {
          status: {
            type: String,
            enum: ALL_ORGANIZATION_STATUSES,
            required: true,
          },
          changedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
          },
          reason: {
            type: String,
            trim: true,
            default: null,
            maxlength: 500,
          },
          changedAt: {
            type: Date,
            default: Date.now,
          },
        },
      ],
      default: [],
    },
    appointmentPolicy: {
      defaultDailyCapacity: { type: Number, default: 20, min: 1, max: 1000 },
      defaultSlotDurationMinutes: { type: Number, default: 30, min: 5, max: 240 },
      defaultMaxPerSlot: { type: Number, default: 2, min: 1, max: 50 },
      advanceBookingDays: { type: Number, default: 14, min: 1, max: 90 },
      minBookingNoticeMinutes: { type: Number, default: 30, min: 0, max: 1440 },
      cancellationDeadlineMinutes: { type: Number, default: 60, min: 0, max: 10080 },
      checkInWindowBeforeMinutes: { type: Number, default: 30, min: 5, max: 240 },
      gracePeriodMinutes: { type: Number, default: 15, min: 0, max: 120 },
      releaseCapacityOnNoShow: { type: Boolean, default: false },
      maxConsecutiveAppointmentsBeforeWalkIn: { type: Number, default: 2, min: 1, max: 10 },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const Organization = mongoose.model('Organization', organizationSchema);
