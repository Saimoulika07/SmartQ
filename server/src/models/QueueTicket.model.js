import mongoose from 'mongoose';
import {
  ACTIVE_TICKET_STATUSES,
  ALL_QUEUE_TICKET_STATUSES,
  QUEUE_TICKET_STATUSES,
} from '../utils/constants.js';

const queueTicketSchema = new mongoose.Schema(
  {
    tokenSequence: {
      type: Number,
      required: [true, 'Token sequence number is required'],
      min: 1,
    },
    tokenNumber: {
      type: String,
      required: [true, 'Token number is required'],
      trim: true,
      uppercase: true,
    },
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
    queueSession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QueueSession',
      required: [true, 'Queue session reference is required'],
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Customer reference is required'],
      index: true,
    },
    status: {
      type: String,
      enum: {
        values: ALL_QUEUE_TICKET_STATUSES,
        message: 'Invalid queue ticket status',
      },
      default: QUEUE_TICKET_STATUSES.WAITING,
      index: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    lastRecalledAt: {
      type: Date,
      default: null,
    },
    recallCount: {
      type: Number,
      default: 0,
      min: 0,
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
    noShowAt: {
      type: Date,
      default: null,
    },
    requeuedFromTicket: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QueueTicket',
      default: null,
    },
    requeuedToTicket: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QueueTicket',
      default: null,
    },
    requeuedAt: {
      type: Date,
      default: null,
    },
    requeuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    servedBy: {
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

// Hard database guarantee: unique sequential token per queue session.
queueTicketSchema.index({ queueSession: 1, tokenSequence: 1 }, { unique: true });
queueTicketSchema.index({ queueSession: 1, tokenNumber: 1 }, { unique: true });

// Hard database guarantee: prevent duplicate active tickets for the same customer in a session.
queueTicketSchema.index(
  { queueSession: 1, customer: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_TICKET_STATUSES },
    },
  }
);

// Fast ordering & lookup indexes for position calculations and staff desk operations.
queueTicketSchema.index({ queueSession: 1, status: 1, tokenSequence: 1 });
queueTicketSchema.index({ customer: 1, status: 1, joinedAt: -1 });

// Hard database guarantee: a single NO_SHOW ticket can never be requeued more than once.
queueTicketSchema.index(
  { requeuedFromTicket: 1 },
  {
    unique: true,
    partialFilterExpression: {
      requeuedFromTicket: { $type: 'objectId' },
    },
  }
);

export const QueueTicket = mongoose.model('QueueTicket', queueTicketSchema);
