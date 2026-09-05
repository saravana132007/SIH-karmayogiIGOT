const { logAiCall } = require('./aiLogger');

/**
 * Primary interface for all LLM calls using Anthropic Claude API (claude-sonnet-4-6).
 *
 * @param {Object} params
 * @param {string} params.system - System prompt
 * @param {Array<{role: string, content: string}>} params.messages - Conversation messages
 * @param {number} [params.maxTokens=1500] - Max output tokens
 * @param {boolean} [params.jsonMode=false] - If true, strips markdown codeblocks and parses JSON
 * @param {string} [params.endpoint='/api/llm'] - Logical endpoint calling Claude for observability
 * @param {string} [params.userId=null] - User ID for logging
 * @param {string} [params.intent=null] - Optional intent (for chat)
 * @param {Object} [params.metadata={}] - Additional metadata for logging
 * @returns {Promise<string|Object>} Text or parsed JSON
 */
async function callClaude({
  system,
  messages,
  maxTokens = 1500,
  jsonMode = false,
  endpoint = '/api/llm',
  userId = null,
  intent = null,
  metadata = {},
}) {
  if (!process.env.LLM_API_KEY) {
    throw new Error('LLM_API_KEY is required. Set it in .env before starting the server.');
  }

  const startTime = Date.now();
  const inputChars = (system || '').length + messages.reduce((acc, m) => acc + (m.content || '').length, 0);
  const inputTokensEstimate = Math.ceil(inputChars / 4);

  try {
    // 30-second timeout on all Claude API requests
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.LLM_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: maxTokens,
        system,
        messages,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const errMsg = `Claude API error ${res.status}: ${err.error?.message || res.statusText}`;
      const latencyMs = Date.now() - startTime;
      await logAiCall({
        endpoint,
        userId,
        intent,
        inputTokensEstimate,
        outputLength: 0,
        latencyMs,
        success: false,
        errorMessage: errMsg,
        metadata,
      });
      throw new Error(errMsg);
    }

    const data = await res.json();
    const text = (data.content || [])
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('');

    const latencyMs = Date.now() - startTime;
    await logAiCall({
      endpoint,
      userId,
      intent,
      inputTokensEstimate,
      outputLength: text.length,
      latencyMs,
      success: true,
      errorMessage: null,
      metadata,
    });

    if (jsonMode) {
      const clean = text.replace(/```json\n?|```\n?/g, '').trim();
      try {
        return JSON.parse(clean);
      } catch (parseErr) {
        throw new Error(`Failed to parse Claude JSON response: ${parseErr.message}. Output was: ${clean}`);
      }
    }

    return text;
  } catch (error) {
    const latencyMs = Date.now() - startTime;
    await logAiCall({
      endpoint,
      userId,
      intent,
      inputTokensEstimate,
      outputLength: 0,
      latencyMs,
      success: false,
      errorMessage: error.message,
      metadata,
    });
    throw error;
  }
}

module.exports = { callClaude };

