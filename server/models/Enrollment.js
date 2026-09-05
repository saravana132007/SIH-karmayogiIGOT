const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
    status: {
      type: String,
      enum: ['recommended', 'enrolled', 'in-progress', 'completed'],
      default: 'recommended',
    },
    matchReason: { type: String, default: '' }, // e.g. "Closes gap in Digital Governance"
    progressPercent: { type: Number, default: 0 },
    enrolledAt: { type: Date },
    completedAt: { type: Date },
    certificateId: { type: String, default: '' },
  },
  { timestamps: true }
);

enrollmentSchema.index({ user: 1, course: 1 }, { unique: true });

module.exports = mongoose.model('Enrollment', enrollmentSchema);
