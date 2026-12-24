import mongoose from 'mongoose';
import {
  ALL_QUEUE_SESSION_STATUSES,
  QUEUE_SESSION_STATUSES,
} from '../utils/constants.js';

const BUSINESS_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const queueSessionSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: [true, 'Organization reference is required'],
      index: true,
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: [true, 'Branch reference is required'],
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department reference is required'],
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service reference is required'],
      index: true,
    },
    businessDate: {
      type: String,
      required: [true, 'Business date is required'],
      match: [BUSINESS_DATE_PATTERN, 'Business date must use YYYY-MM-DD format'],
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: ALL_QUEUE_SESSION_STATUSES,
        message: 'Invalid queue session status',
      },
      default: QUEUE_SESSION_STATUSES.OPEN,
      index: true,
    },
    tokenPrefix: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 30,
    },
    lastTokenNumber: {
      type: Number,
      default: 0,
      min: 0,
    },
    openedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    pausedAt: {
      type: Date,
      default: null,
    },
    pausedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resumedAt: {
      type: Date,
      default: null,
    },
    resumedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reopenedAt: {
      type: Date,
      default: null,
    },
    reopenedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reopenCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentCalledTicket: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QueueTicket',
      default: null,
    },
    currentServingTicket: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QueueTicket',
      default: null,
    },
    currentServingAppointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    consecutiveAppointmentsServed: {
      type: Number,
      default: 0,
      min: 0,
    },
    selectionAudits: {
      type: [
        {
          targetType: { type: String, enum: ['ticket', 'appointment'], required: true },
          targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
          identifier: { type: String, required: true },
          selectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          selectedByRole: { type: String, required: true },
          selectedAt: { type: Date, default: Date.now },
          isPriorityOverride: { type: Boolean, default: false },
          reason: { type: String, trim: true, default: '', maxlength: 300 },
          counterLabel: { type: String, trim: true, default: null, maxlength: 40 },
        },
      ],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes cannot exceed 300 characters'],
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

// Enforce exactly one daily queue session per branch and service.
queueSessionSchema.index({ branch: 1, service: 1, businessDate: 1 }, { unique: true });
queueSessionSchema.index({ organization: 1, businessDate: 1, status: 1 });

export const QueueSession = mongoose.model('QueueSession', queueSessionSchema);
