import mongoose from 'mongoose';

/**
 * Atomic per-slot capacity counter for (service, appointmentDate, startTime).
 * Prevents concurrent bookings from exceeding maxAppointmentsPerSlot.
 */
const serviceSlotCapacitySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      index: true,
    },
    appointmentDate: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Appointment date must be YYYY-MM-DD'],
    },
    startTime: {
      type: String,
      required: true,
      match: [/^\d{2}:\d{2}$/, 'Start time must be HH:MM'],
    },
    maxAppointments: {
      type: Number,
      required: true,
      min: 1,
      max: 50,
    },
    bookedCount: {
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

serviceSlotCapacitySchema.index(
  { service: 1, appointmentDate: 1, startTime: 1 },
  { unique: true }
);

export const ServiceSlotCapacity = mongoose.model(
  'ServiceSlotCapacity',
  serviceSlotCapacitySchema
);
