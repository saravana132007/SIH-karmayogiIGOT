const mongoose = require('mongoose');

const skillGapSchema = new mongoose.Schema(
  {
    domain: { type: String, required: true },
    currentLevel: { type: Number, required: true },
    targetLevel: { type: Number, required: true },
    gap: { type: Number, required: true },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  },
  { _id: false }
);

const competencyProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    domainScores: {
      statistical: { type: Number, default: 0 },
      technical: { type: Number, default: 0 },
      digitalGovernance: { type: Number, default: 0 },
      managerial: { type: Number, default: 0 },
    },
    targetProfile: {
      statistical: { type: Number, default: 0 },
      technical: { type: Number, default: 0 },
      digitalGovernance: { type: Number, default: 0 },
      managerial: { type: Number, default: 0 },
    },
    skillGaps: [skillGapSchema],
    lastAssessedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CompetencyProfile', competencyProfileSchema);
