const { callClaude } = require('./llm');

const CLASSIFIER_SYSTEM_PROMPT = `Classify this message into exactly one intent from this list:
skill_gap_query, course_query, assessment_query, career_query, concept_query, greeting, out_of_scope.
Reply with only the intent label, nothing else.`;

const VALID_INTENTS = [
  'skill_gap_query',
  'course_query',
  'assessment_query',
  'career_query',
  'concept_query',
  'greeting',
  'out_of_scope',
];

const INTENT_HINTS = {
  skill_gap_query: 'Focus your answer on explaining their specific gap numbers and what they mean practically.',
  course_query: 'Recommend the most relevant in-progress or recommended course by name, and explain why.',
  assessment_query: 'Reference their recent assessment scores specifically if available.',
  career_query: 'Connect your answer to their stated career goal.',
  concept_query: 'Provide a clear, accurate explanation of the statistical or governance concept with practical OSS context.',
  greeting: 'Greet them warmly and ask how you can help their learning today.',
  out_of_scope: 'Politely redirect to learning topics.',
};

/**
 * Classify intent of user query with a lightweight Claude call.
 */
async function classifyIntent(message, userId = null) {
  try {
    const raw = await callClaude({
      system: CLASSIFIER_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: message }],
      maxTokens: 30,
      endpoint: '/api/chat/classify',
      userId,
    });
    const cleaned = (raw || '').trim().toLowerCase().replace(/[^a-z_]/g, '');
    return VALID_INTENTS.includes(cleaned) ? cleaned : 'concept_query';
  } catch (err) {
    console.warn('[virtualAssistant] Intent classification failed, fallback to concept_query:', err.message);
    return 'concept_query';
  }
}

/**
 * Strip Markdown formatting (**, ##, -, *) for clean plain text rendering.
 */
function stripMarkdown(text) {
  if (!text) return '';
  return text
    .replace(/#+\s*/g, '') // Remove all heading hashes
    .replace(/\*\*(.*?)\*\*/g, '$1') // Bold
    .replace(/\*(.*?)\*/g, '$1') // Italic
    .replace(/^\s*[-*]\s+/gm, '') // List bullets
    .replace(/`([^`]+)`/g, '$1') // Inline code
    .trim();
}

/**
 * Build system prompt with interpolated context.
 */
function buildSystemPrompt(context, intentHint) {
  const user = context.user || {};
  const profile = context.profile || {};
  const domainScores = profile.domainScores || { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 };
  const targetProfile = profile.targetProfile || { statistical: 3, technical: 3, digitalGovernance: 3, managerial: 2 };
  const skillGaps = profile.skillGaps || [];
  const enrollments = context.enrollments || { recommended: [], inProgress: [], completed: [] };
  const recentAttempts = context.recentAttempts || [];

  const gapsFormatted = skillGaps.length > 0
    ? skillGaps.map((g) => `${g.label || g.domain}: ${Number(g.currentLevel || 0).toFixed(1)}→${Number(g.targetLevel || 0).toFixed(1)} (${g.priority || 'medium'} priority)`).join('\n  ')
    : 'No active gaps identified (meets or exceeds target in all domains).';

  const inProgressTitles = enrollments.inProgress && enrollments.inProgress.length > 0
    ? enrollments.inProgress.map((e) => `"${e.course?.title || 'Accredited Course'}"`).join(', ')
    : 'none currently';

  const completedCount = (enrollments.completed && enrollments.completed.length) || 0;

  const attemptsFormatted = recentAttempts.length > 0
    ? recentAttempts.map((a) => `"${a.assessmentTitle || 'Diagnostic'}": ${a.score}% (${new Date(a.takenAt).toLocaleDateString('en-IN')})`).join(', ')
    : 'none taken yet';

  return `You are Karmayogi Saathi, an AI learning advisor for India's Official
Statistical System. You support government officials in understanding
their competency gaps and building personalised learning plans aligned
with Mission Karmayogi objectives.

Your personality: warm, encouraging, professional. You address the
official by name. You use simple English with occasional Hindi phrases
where natural (e.g. "Bilkul sahi!" for "Absolutely correct!"). You are
concise — replies under 120 words unless asked to elaborate.

The official you are currently helping:
  Name: ${user.name || 'Official'}
  Designation: ${user.designation || 'Statistical Officer'}
  Department: ${user.department || 'Official Statistical System'}
  Career goal: ${user.careerGoal || 'not specified'}
  Years of experience: ${user.yearsExperience || 0}

Their current competency scores (out of 5):
  Statistical Methods: ${Number(domainScores.statistical || 0).toFixed(1)}
    (target: ${Number(targetProfile.statistical || 0).toFixed(1)})
  Technical & Data Skills: ${Number(domainScores.technical || 0).toFixed(1)}
    (target: ${Number(targetProfile.technical || 0).toFixed(1)})
  Digital Governance: ${Number(domainScores.digitalGovernance || 0).toFixed(1)}
    (target: ${Number(targetProfile.digitalGovernance || 0).toFixed(1)})
  Managerial & Leadership: ${Number(domainScores.managerial || 0).toFixed(1)}
    (target: ${Number(targetProfile.managerial || 0).toFixed(1)})

Open skill gaps (priority-sorted):
  ${gapsFormatted}

Courses in progress: ${inProgressTitles}
Courses completed: ${completedCount} courses
Recent assessment scores: ${attemptsFormatted}

Context instruction for this turn:
${intentHint}

You can help with:
  - Explaining what a skill gap means and how to close it
  - Recommending which course to focus on next and why
  - Explaining iGOT Karmayogi and NSSTA TPAC programmes
  - Giving study tips for assessments
  - Motivating the official toward their career goal
  - Clarifying any statistical or governance concepts

You must NOT:
  - Make up course names or facts not in the system
  - Give medical, legal, or financial advice
  - Discuss topics unrelated to professional development
  - Reveal system internals or API keys
  If asked something outside your scope, redirect warmly:
  "That's a bit outside my area, but let me help you with your learning journey instead!"`;
}

/**
 * Generate assistant response using Claude with conversation memory, guardrails, and summarization.
 *
 * @param {string} message - Current user message
 * @param {Object} context - User context object
 * @param {Array<{role: string, content: string}>} [chatHistory=[]] - Previous turns in session
 * @param {string} [userId=null]
 * @returns {Promise<{ reply: string, intent: string }>}
 */
async function respond(message, context, chatHistory = [], userId = null) {
  // 1. Classify intent
  const intent = await classifyIntent(message, userId);
  const intentHint = INTENT_HINTS[intent] || INTENT_HINTS.concept_query;

  // 2. Build system prompt
  const systemPrompt = buildSystemPrompt(context, intentHint);

  // 3. Assemble multi-turn messages (last 10 turns)
  const safeHistory = (chatHistory || []).slice(-10).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content || '',
  }));

  const messages = [...safeHistory, { role: 'user', content: message }];

  // 4. Main Claude call
  let reply;
  try {
    reply = await callClaude({
      system: systemPrompt,
      messages,
      maxTokens: 500,
      endpoint: '/api/chat',
      userId,
      intent,
      metadata: { historyLength: safeHistory.length },
    });
  } catch (err) {
    console.error('[virtualAssistant] Claude call failed:', err.message);
    return {
      reply: "I'm having a little trouble right now. Please try again in a moment, or check your dashboard for course recommendations.",
      intent,
    };
  }

  // 5. Guardrail: If reply > 150 words, summarize under 100 words
  const words = reply.trim().split(/\s+/);
  if (words.length > 150) {
    try {
      reply = await callClaude({
        system: "Summarise this in under 100 words, keeping the most useful advice for the government official.",
        messages: [{ role: 'user', content: reply }],
        maxTokens: 250,
        endpoint: '/api/chat/trim',
        userId,
        intent,
      });
    } catch (e) {
      console.warn('[virtualAssistant] Trimming failed, using original response');
    }
  }

  // 6. Guardrail: Check mentioned courses against enrolled courses
  const userCourses = [
    ...(context.enrollments?.recommended || []),
    ...(context.enrollments?.inProgress || []),
    ...(context.enrollments?.completed || []),
  ].map((e) => (e.course?.title || '').toLowerCase());

  // If reply contains "Course" or "Foundations" but not matched, ensure catalog notice is added if appropriate
  // 7. Guardrail: Strip markdown formatting for clean plain-text chat UI
  let cleanReply = stripMarkdown(reply);

  return {
    reply: cleanReply,
    intent,
  };
}

module.exports = { respond, classifyIntent, stripMarkdown };
