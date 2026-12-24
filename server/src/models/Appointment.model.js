import mongoose from 'mongoose';
import {
  ACTIVE_APPOINTMENT_STATUSES,
  ALL_APPOINTMENT_STATUSES,
  APPOINTMENT_STATUSES,
} from '../utils/constants.js';

const appointmentStatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ALL_APPOINTMENT_STATUSES,
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
  },
  { _id: false }
);

const appointmentSchema = new mongoose.Schema(
  {
    appointmentReference: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    appointmentDate: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Appointment date must be YYYY-MM-DD'],
      index: true,
    },
    startTime: {
      type: String,
      required: true,
      match: [/^\d{2}:\d{2}$/, 'Start time must be HH:MM'],
    },
    endTime: {
      type: String,
      required: true,
      match: [/^\d{2}:\d{2}$/, 'End time must be HH:MM'],
    },
    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ALL_APPOINTMENT_STATUSES,
      default: APPOINTMENT_STATUSES.CONFIRMED,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    checkedInAt: {
      type: Date,
      default: null,
    },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    servingStartedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    noShowAt: {
      type: Date,
      default: null,
    },
    noShowBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    handledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    counterLabel: {
      type: String,
      trim: true,
      default: null,
      maxlength: 40,
    },
    capacityReleased: {
      type: Boolean,
      default: false,
    },
    statusHistory: {
      type: [appointmentStatusHistorySchema],
      default: [],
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

// Prevent duplicate active bookings for the same customer, service, date, and slot.
appointmentSchema.index(
  { customer: 1, service: 1, appointmentDate: 1, startTime: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    },
  }
);

appointmentSchema.index({ service: 1, appointmentDate: 1, startTime: 1, status: 1 });
appointmentSchema.index({ organization: 1, appointmentDate: 1, status: 1 });
appointmentSchema.index({ customer: 1, appointmentDate: -1, startTime: -1 });

export const Appointment = mongoose.model('Appointment', appointmentSchema);
