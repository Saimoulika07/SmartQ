import mongoose from 'mongoose';

/**
 * Atomic shared daily capacity ledger per (service, businessDate).
 * Both walk-in queue joins and appointment bookings reserve from the same pool.
 */
const serviceDailyCapacitySchema = new mongoose.Schema(
  {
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
    businessDate: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Business date must be YYYY-MM-DD'],
      index: true,
    },
    totalCapacity: {
      type: Number,
      required: true,
      min: 1,
      max: 1000,
    },
    appointmentReservedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    walkInReservedCount: {
      type: Number,
      default: 0,
      min: 0,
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

serviceDailyCapacitySchema.index({ service: 1, businessDate: 1 }, { unique: true });
serviceDailyCapacitySchema.index({ organization: 1, businessDate: 1 });

export const ServiceDailyCapacity = mongoose.model(
  'ServiceDailyCapacity',
  serviceDailyCapacitySchema
);
