import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      minlength: [2, 'Service name must be at least 2 characters'],
      maxlength: [120, 'Service name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    serviceCode: {
      type: String,
      required: [true, 'Service code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Service code must be at least 2 characters'],
      maxlength: [30, 'Service code cannot exceed 30 characters'],
    },
    estimatedDuration: {
      type: Number,
      required: [true, 'Estimated duration (minutes) is required'],
      min: [1, 'Estimated duration must be at least 1 minute'],
      max: [480, 'Estimated duration cannot exceed 480 minutes'],
    },
    bufferTime: {
      type: Number,
      default: 0,
      min: [0, 'Buffer time cannot be negative'],
      max: [120, 'Buffer time cannot exceed 120 minutes'],
    },
    price: {
      type: Number,
      default: null,
      min: [0, 'Price cannot be negative'],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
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

serviceSchema.index({ organization: 1, department: 1, serviceCode: 1 }, { unique: true });
serviceSchema.index({ organization: 1, branch: 1, isActive: 1 });

export const Service = mongoose.model('Service', serviceSchema);
