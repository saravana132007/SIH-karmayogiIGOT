const AiLog = require('../models/AiLog');

/**
 * Log an AI invocation to MongoDB for observability.
 * Non-blocking and never throws errors that could disrupt the main application.
 */
async function logAiCall({
  endpoint,
  userId = null,
  intent = null,
  inputTokensEstimate = 0,
  outputLength = 0,
  latencyMs = 0,
  success = true,
  errorMessage = null,
  metadata = {},
}) {
  try {
    await AiLog.create({
      endpoint,
      userId,
      intent,
      inputTokensEstimate: Math.max(0, Math.round(inputTokensEstimate)),
      outputLength: Math.max(0, outputLength),
      latencyMs: Math.max(0, Math.round(latencyMs)),
      success,
      errorMessage,
      metadata,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error('[aiLogger] Warning: Failed to persist AI log:', err.message);
  }
}

module.exports = { logAiCall };

