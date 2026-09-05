const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    options: [{ type: String, required: true }],
    correctIndex: { type: Number, required: true },
    explanation: { type: String, default: '' },
  },
  { _id: false }
);

const assessmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    domain: {
      type: String,
      enum: ['statistical', 'technical', 'digitalGovernance', 'managerial'],
      required: true,
    },
    sourceType: { type: String, enum: ['document', 'presentation', 'video', 'manual'], default: 'manual' },
    sourceName: { type: String, default: '' }, // original filename, if generated from an upload
    questions: [questionSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    linkedCourse: { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
  },
  { timestamps: true }
);

const attemptSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assessment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assessment', required: true },
    answers: [{ type: Number }], // index chosen per question
    score: { type: Number, required: true }, // percent
    takenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = {
  Assessment: mongoose.model('Assessment', assessmentSchema),
  AssessmentAttempt: mongoose.model('AssessmentAttempt', attemptSchema),
};
