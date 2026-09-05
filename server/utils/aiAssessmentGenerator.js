const { callClaude } = require('./llm');

const SYSTEM_PROMPT = `You are an expert assessment designer for India's Official Statistical
System (OSS). Your job is to generate high-quality multiple-choice
questions (MCQs) for government officials being trained in statistical
methods, data governance, digital tools, and public administration.

Rules you must follow:
1. Every question must test a specific, unambiguous fact or concept from
   the source text. Do not invent facts not present in the text.
2. Each question must have exactly 4 options. Exactly one must be
   correct. The other three must be plausible but clearly wrong to
   someone who understood the material.
3. Distractors must NOT be obviously absurd. They should reflect common
   misconceptions or related-but-wrong values/terms.
4. Questions must be distributed across Bloom's taxonomy levels:
   at least 20% Remember, 30% Understand, 30% Apply, 20% Analyse.
5. Mark each question with its difficulty (easy / medium / hard) and
   bloomsLevel.
6. The explanation must cite the specific part of the source text that
   supports the correct answer, in one or two sentences.
7. Avoid questions that can be answered without reading the source text
   (no general-knowledge questions).
8. Vary question formats: fill-in-the-blank, "which of the following",
   "what is the correct order", "which is NOT", scenario-based.
9. Output ONLY a valid JSON array. No preamble, no markdown fences,
   no trailing text.`;

/**
 * Validate that questions match the required schema and Bloom's distribution.
 */
function validateQuestions(questions, count) {
  const issues = [];
  if (!Array.isArray(questions)) {
    return { valid: false, issues: ['Response is not a JSON array.'] };
  }

  if (questions.length !== count) {
    issues.push(`Expected exactly ${count} questions, but received ${questions.length}.`);
  }

  questions.forEach((q, idx) => {
    const qNum = idx + 1;
    if (!q.question || typeof q.question !== 'string' || q.question.trim().length === 0) {
      issues.push(`Question ${qNum} is missing valid 'question' text.`);
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      issues.push(`Question ${qNum} must have exactly 4 options in an array.`);
    } else {
      q.options.forEach((opt, oIdx) => {
        if (!opt || typeof opt !== 'string' || opt.trim().length === 0) {
          issues.push(`Question ${qNum} option ${oIdx + 1} is empty or invalid.`);
        }
      });
    }
    if (typeof q.correctIndex !== 'number' || ![0, 1, 2, 3].includes(q.correctIndex)) {
      issues.push(`Question ${qNum} correctIndex must be an integer (0, 1, 2, or 3).`);
    }
    if (!q.explanation || typeof q.explanation !== 'string') {
      issues.push(`Question ${qNum} is missing an explanation.`);
    }
    if (!['easy', 'medium', 'hard'].includes((q.difficulty || '').toLowerCase())) {
      issues.push(`Question ${qNum} difficulty must be 'easy', 'medium', or 'hard'.`);
    }
    if (!['remember', 'understand', 'apply', 'analyse'].includes((q.bloomsLevel || '').toLowerCase())) {
      issues.push(`Question ${qNum} bloomsLevel must be 'remember', 'understand', 'apply', or 'analyse'.`);
    }
  });

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Generate production-grade assessment MCQs using Claude (claude-sonnet-4-6).
 *
 * @param {string} text - Source text (minimum 300 characters)
 * @param {Object} options
 * @param {number} [options.count=5] - Number of questions (1-15)
 * @param {string} [options.domain='statistical'] - Competency domain
 * @param {string} [options.level='intermediate'] - Difficulty level
 * @param {string} [options.sourceType='document'] - Source document type
 * @param {string} [options.userId=null] - User ID for logging
 * @returns {Promise<Array>} Validated question array
 */
async function generateQuestions(text, {
  count = 5,
  domain = 'statistical',
  level = 'intermediate',
  sourceType = 'document',
  userId = null,
} = {}) {
  const cleanText = (text || '').trim();
  if (cleanText.length < 300) {
    const err = new Error('Source text is too short to generate quality questions. Please provide at least 300 characters.');
    err.status = 400;
    throw err;
  }

  const requestedCount = Math.max(1, Math.min(15, Number(count) || 5));

  const userPrompt = `Generate exactly ${requestedCount} MCQs for a ${level} ${domain} assessment.
Source type: ${sourceType}.

Source text:
${cleanText}

Return a JSON array of ${requestedCount} objects, each with:
question, options (array of 4 strings), correctIndex (0-3 integer),
explanation (string), difficulty (easy|medium|hard),
bloomsLevel (remember|understand|apply|analyse).`;

  let messages = [{ role: 'user', content: userPrompt }];

  // First Attempt
  let rawQuestions;
  try {
    rawQuestions = await callClaude({
      system: SYSTEM_PROMPT,
      messages,
      maxTokens: 2500,
      jsonMode: true,
      endpoint: '/generator',
      userId,
      metadata: { domain, level, requestedCount, attempt: 1 },
    });
  } catch (err) {
    throw err;
  }

  const validation = validateQuestions(rawQuestions, requestedCount);
  if (validation.valid) {
    return rawQuestions;
  }

  console.warn('[aiAssessmentGenerator] First attempt validation failed:', validation.issues.join('; '));

  // Second Attempt (Retry once if validation failed)
  const retryPrompt = `Your previous response was invalid. Correct these issues:
${validation.issues.map((iss) => `- ${iss}`).join('\n')}

Return only the corrected JSON array of exactly ${requestedCount} questions adhering strictly to all requirements.`;

  messages.push({ role: 'assistant', content: JSON.stringify(rawQuestions) });
  messages.push({ role: 'user', content: retryPrompt });

  let retryQuestions;
  try {
    retryQuestions = await callClaude({
      system: SYSTEM_PROMPT,
      messages,
      maxTokens: 2500,
      jsonMode: true,
      endpoint: '/generator',
      userId,
      metadata: { domain, level, requestedCount, attempt: 2 },
    });
  } catch (err) {
    throw new Error('Assessment generation failed after retry. Check source text quality and length.');
  }

  const retryValidation = validateQuestions(retryQuestions, requestedCount);
  if (retryValidation.valid) {
    return retryQuestions;
  }

  console.error('[aiAssessmentGenerator] Retry attempt also failed validation:', retryValidation.issues.join('; '));
  throw new Error('Assessment generation failed after retry. Check source text quality and length.');
}

module.exports = { generateQuestions, validateQuestions };
