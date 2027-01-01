import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      default: '',
      trim: true,
    },
    designation: {
      type: String,
      default: '',
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['admin', 'employee'],
      required: true,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    temporaryExpiresAt: { type: Date, select: false },
    setupTokenHash: { type: String, select: false, index: true, sparse: true },
    attendanceRevision: { type: Number, select: false },
    isActive: {
      type: Boolean,
      default: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    // Hidden by default so only admin endpoints that explicitly select it can read or expose salary data
    hourlyRate: {
      type: Number,
      default: null,
      min: 0,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.temporaryExpiresAt;
        delete ret.setupTokenHash;
        delete ret.attendanceRevision;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.temporaryExpiresAt;
        delete ret.setupTokenHash;
        delete ret.attendanceRevision;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const User = mongoose.model('User', userSchema);
