const mongoose = require('mongoose');

const aiLogSchema = new mongoose.Schema({
  endpoint: {
    type: String,
    required: true,
    index: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
    index: true,
  },
  intent: {
    type: String,
    default: null,
    index: true,
  },
  inputTokensEstimate: {
    type: Number,
    default: 0,
  },
  outputLength: {
    type: Number,
    default: 0,
  },
  latencyMs: {
    type: Number,
    default: 0,
  },
  success: {
    type: Boolean,
    required: true,
    index: true,
  },
  errorMessage: {
    type: String,
    default: null,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

// TTL index: automatically delete entries after 30 days (2,592,000 seconds)
aiLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model('AiLog', aiLogSchema);

