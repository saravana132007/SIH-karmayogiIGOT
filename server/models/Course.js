const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    provider: { type: String, enum: ['iGOT Karmayogi', 'NSSTA TPAC', 'Other'], required: true },
    externalId: { type: String }, // id on the source platform, for iGOT API sync
    domain: {
      type: String,
      enum: ['statistical', 'technical', 'digitalGovernance', 'managerial'],
      required: true,
    },
    skillsCovered: [{ type: String }],
    level: { type: String, enum: ['foundation', 'intermediate', 'advanced'], default: 'foundation' },
    durationHours: { type: Number, default: 4 },
    description: { type: String, default: '' },
    mode: { type: String, enum: ['self-paced', 'live', 'blended'], default: 'self-paced' },
    imageUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Course', courseSchema);
