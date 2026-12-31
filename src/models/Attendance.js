import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workDate: {
      type: String,
      required: true,
    },
    checkIn: {
      type: Date,
      required: true,
    },
    checkOut: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
      required: true,
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    closedBy: {
      type: String,
      enum: ['employee', 'deactivation', null],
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
  }
);

attendanceSchema.index({ employee: 1, workDate: 1 });
// Guarantees an employee can have at most one open session even under concurrent requests
attendanceSchema.index(
  { employee: 1 },
  { unique: true, partialFilterExpression: { status: 'open' } }
);

export const Attendance = mongoose.model('Attendance', attendanceSchema);
