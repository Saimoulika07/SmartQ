import mongoose from 'mongoose';

const blockedSlotSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Blocked slot date must be YYYY-MM-DD'],
    },
    startTime: {
      type: String,
      required: true,
      match: [/^\d{2}:\d{2}$/, 'Blocked slot startTime must be HH:MM'],
    },
    reason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
  },
  { _id: false }
);

const serviceScheduleSchema = new mongoose.Schema(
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
      unique: true,
    },
    workingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5, 6],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) &&
          arr.length > 0 &&
          arr.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        message: 'workingDays must contain integers between 0 (Sun) and 6 (Sat)',
      },
    },
    openTime: {
      type: String,
      default: '09:00',
      match: [/^\d{2}:\d{2}$/, 'openTime must be HH:MM'],
    },
    closeTime: {
      type: String,
      default: '17:00',
      match: [/^\d{2}:\d{2}$/, 'closeTime must be HH:MM'],
    },
    slotDurationMinutes: {
      type: Number,
      default: 30,
      min: 5,
      max: 240,
    },
    maxAppointmentsPerSlot: {
      type: Number,
      default: 2,
      min: 1,
      max: 50,
    },
    dailyCapacity: {
      type: Number,
      default: 20,
      min: 1,
      max: 1000,
    },
    adminMaxDailyCapacity: {
      type: Number,
      default: null,
      min: 1,
      max: 1000,
    },
    advanceBookingDays: {
      type: Number,
      default: 14,
      min: 1,
      max: 90,
    },
    minBookingNoticeMinutes: {
      type: Number,
      default: 30,
      min: 0,
      max: 1440,
    },
    cancellationDeadlineMinutes: {
      type: Number,
      default: 60,
      min: 0,
      max: 10080,
    },
    checkInWindowBeforeMinutes: {
      type: Number,
      default: 30,
      min: 5,
      max: 240,
    },
    gracePeriodMinutes: {
      type: Number,
      default: 15,
      min: 0,
      max: 120,
    },
    releaseCapacityOnNoShow: {
      type: Boolean,
      default: false,
    },
    isAcceptingAppointments: {
      type: Boolean,
      default: true,
      index: true,
    },
    blockedDates: {
      type: [String],
      default: [],
    },
    blockedSlots: {
      type: [blockedSlotSchema],
      default: [],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

serviceScheduleSchema.index({ organization: 1, branch: 1, department: 1 });

export const ServiceSchedule = mongoose.model('ServiceSchedule', serviceScheduleSchema);
