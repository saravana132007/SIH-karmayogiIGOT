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
 * Fast local rule-based intent classifier.
 */
function localClassify(msg) {
  const m = (msg || '').toLowerCase();
  if (/\b(hi|hello|hey|namaste|pranam|greetings|good\s*(morning|afternoon|evening)|who\s*are\s*you)\b/i.test(m)) {
    return 'greeting';
  }
  if (/\b(gap|gaps|skill\s*gap|competency|baseline|proficiency|score|scores|weak|weakness|improve|strengthen)\b/i.test(m)) {
    return 'skill_gap_query';
  }
  if (/\b(course|courses|recommend|recommendation|enrol|enroll|study|training|program|module|catalog)\b/i.test(m)) {
    return 'course_query';
  }
  if (/\b(assessment|assessments|quiz|mcq|test|exam|attempt|pass|question|questions|certif)\b/i.test(m)) {
    return 'assessment_query';
  }
  if (/\b(career|goal|promotion|posting|cadre|iss|sss|director|posting|future|deputy)\b/i.test(m)) {
    return 'career_query';
  }
  if (/\b(weather|cricket|movie|song|film|joke|recipe|crypto|bitcoin|medical|doctor)\b/i.test(m)) {
    return 'out_of_scope';
  }
  return 'concept_query';
}

/**
 * Classify intent of user query with Claude if available, falling back to local rule-based classification.
 */
async function classifyIntent(message, userId = null) {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey || apiKey === 'your_anthropic_api_key_here') {
    return localClassify(message);
  }

  try {
    const raw = await callClaude({
      system: CLASSIFIER_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: message }],
      maxTokens: 30,
      endpoint: '/api/chat/classify',
      userId,
    });
    const cleaned = (raw || '').trim().toLowerCase().replace(/[^a-z_]/g, '');
    return VALID_INTENTS.includes(cleaned) ? cleaned : localClassify(message);
  } catch (err) {
    return localClassify(message);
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

  // 4. Main Claude call with intelligent local advisory fallback
  let reply;
  const apiKey = process.env.LLM_API_KEY;
  const hasValidKey = apiKey && apiKey !== 'your_anthropic_api_key_here';

  if (hasValidKey) {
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
      console.warn('[virtualAssistant] Claude call failed, activating local advisory engine:', err.message);
      reply = generateLocalAdvisory(message, context, intent);
    }
  } else {
    // Zero-latency intelligent local advisory engine based on real DB context
    reply = generateLocalAdvisory(message, context, intent);
  }

  // 5. Guardrail: If reply > 150 words and Claude is active, summarize; else keep concise
  const words = reply.trim().split(/\s+/);
  if (words.length > 150 && hasValidKey) {
    try {
      const trimmed = await callClaude({
        system: "Summarise this in under 100 words, keeping the most useful advice for the government official.",
        messages: [{ role: 'user', content: reply }],
        maxTokens: 250,
        endpoint: '/api/chat/trim',
        userId,
        intent,
      });
      if (trimmed) reply = trimmed;
    } catch (e) {
      // Keep original response
    }
  }

  // 6. Guardrail: Strip markdown formatting for clean plain-text chat UI
  let cleanReply = stripMarkdown(reply);

  return {
    reply: cleanReply,
    intent,
  };
}

/**
 * Intelligent Local Advisory Engine
 * Generates personalized, accredited responses directly grounded in the official's
 * actual database records (domain scores, skill gaps, enrollments, and career goals).
 */
function generateLocalAdvisory(message, context, intent) {
  const user = context.user || {};
  const profile = context.profile || {};
  const isGuest = !!context.isGuest;
  const name = user.name || 'Official';
  const designation = user.designation || 'Statistical Officer';
  const department = user.department || 'Official Statistical System';
  const skillGaps = profile.skillGaps || [];
  const recommended = context.enrollments?.recommended || [];
  const inProgress = context.enrollments?.inProgress || [];
  const msgLower = (message || '').toLowerCase();

  switch (intent) {
    case 'greeting':
      return `Namaste ${name}! I am Karmayogi Saathi, your dedicated AI learning advisor for India's Official Statistical System. I'm here to support your capacity building under Mission Karmayogi. You can ask me about your competency gaps, recommended courses, or preparing for course MCQ assessments. How can I assist you today?`;

    case 'skill_gap_query': {
      if (isGuest) {
        return `Namaste! In the Official Statistical System, competencies are mapped across 4 core domains: Statistical Methods, Technical & Data Skills, Digital Governance, and Managerial & Leadership. To view your personalized skill gaps and baseline scores, please sign in with your official account (e.g. learner@ossi.gov.in).`;
      }
      if (skillGaps.length === 0) {
        return `Namaste ${name}! Excellent news — according to your current assessment profile, you have no active competency gaps! Your scores meet or exceed the benchmark requirements for a ${designation} across all 4 domains. You can continue taking elective courses and course MCQs in our catalog.`;
      }
      const topGap = skillGaps[0];
      const gapLines = skillGaps.map(
        (g) => `• ${g.label || g.domain}: Current ${Number(g.currentLevel || 0).toFixed(1)} / 5.0 → Target ${Number(g.targetLevel || 0).toFixed(1)} (Gap: +${Number(g.gap || 0).toFixed(1)}, ${g.priority} priority)`
      ).join('\n');
      return `Namaste ${name}. Based on your role as ${designation} in ${department}, here is your current competency gap profile:\n\n${gapLines}\n\nYour highest-priority focus area is ${topGap.label || topGap.domain}. Enrolling in targeted courses and passing their course MCQs will directly close this gap!`;
    }

    case 'course_query': {
      if (recommended.length > 0) {
        const list = recommended.slice(0, 3).map((e, idx) => {
          const c = e.course || {};
          return `${idx + 1}. "${c.title || 'Accredited Module'}" (${c.provider || 'iGOT Karmayogi'}) — ${e.matchReason || 'Recommended for your profile'}`;
        }).join('\n');
        return `Based on your competency profile, here are your top recommended courses:\n\n${list}\n\nEach course includes a 5-question accredited MCQ assessment. Passing with 60% or higher automatically awards an official certificate ID and boosts your competency score (+0.25)!`;
      }
      if (inProgress.length > 0) {
        const activeCourse = inProgress[0].course?.title || 'your enrolled module';
        return `You currently have "${activeCourse}" in progress. I suggest focusing on completing this module and taking its 5-question Course MCQ quiz to earn your accreditation and boost your domain competency!`;
      }
      return `I recommend exploring foundational courses in our catalog like "Foundations of Official Statistics" (NSSTA TPAC) or "e-Office and Digital File Management" (iGOT Karmayogi). Browse our full Course Catalog to enrol and take their accredited diagnostic MCQs.`;
    }

    case 'assessment_query': {
      return `Every accredited course in our platform features a 5-question diagnostic MCQ assessment aligned with MoSPI standards and Bloom's taxonomy.\n\nKey rules & benefits:\n• Passing Benchmark: 60% (at least 3 out of 5 correct)\n• Immediate Certification: Passing instantly marks your course as COMPLETED and generates an official Certificate ID\n• Competency Elevation: You earn an automatic +0.25 bump in that competency domain\n• Detailed Review: You receive full question-by-question explanations after submission\n\nTo test your knowledge, click "📝 Take Course MCQ" on any course card in the catalog or on your dashboard!`;
    }

    case 'career_query': {
      const goal = user.careerGoal ? `"${user.careerGoal}"` : 'advancing within the Official Statistical System';
      return `Regarding your career goal of ${goal} as a ${designation}:\n\nUnder Mission Karmayogi's FRAC framework, senior statistical postings require demonstrated proficiency (Level 3.0+) across both core Statistical Methods (sampling, estimation) and modern Technical & Digital Governance tools. By completing courses and passing their accredited MCQs, your verified competency scores increase, strengthening your civil service portfolio for promotions and leadership assignments.`;
    }

    case 'out_of_scope':
      return `That is outside my mandate as an Official Statistical System advisor. I am Karmayogi Saathi, focused on supporting your civil service capacity building, competency assessments, and course recommendations under Mission Karmayogi. Please let me know how I can guide your learning journey!`;

    case 'concept_query':
    default: {
      if (msgLower.includes('sample') || msgLower.includes('sampling') || msgLower.includes('nsso') || msgLower.includes('survey')) {
        return `In India's Official Statistical System, large-scale surveys conducted by NSSO rely on multi-stage stratified sampling designs. In rural areas, Census Villages typically serve as First Stage Units (FSUs), while in urban areas, Urban Frame Survey (UFS) blocks are used. Design weights and post-stratification adjustments ensure estimators reflect national demographic totals.`;
      }
      if (msgLower.includes('inflation') || msgLower.includes('cpi') || msgLower.includes('gdp') || msgLower.includes('nas') || msgLower.includes('index')) {
        return `Official macroeconomic statistics in India are compiled by MoSPI: National Accounts Statistics (NAS) estimate GDP via Production and Expenditure approaches, while Consumer Price Indices (CPI) track retail inflation using Laspeyres weighted formulas. Base years are periodically updated to capture evolving consumption patterns.`;
      }
      if (msgLower.includes('cyber') || msgLower.includes('security') || msgLower.includes('e-office') || msgLower.includes('dpdp') || msgLower.includes('governance')) {
        return `Digital Governance in the OSS adheres to CERT-In guidelines, the Digital Personal Data Protection (DPDP) Act 2023, and the National Data Governance Framework (NDGF). NIC e-Office ensures paperless, auditable file movements secured by Digital Signature Certificates (DSC) and e-Signatures.`;
      }
      if (msgLower.includes('r') || msgLower.includes('python') || msgLower.includes('data science') || msgLower.includes('sql')) {
        return `For official statistical computing, R (using packages like tidyverse and Thomas Lumley's 'survey') and Python (pandas, statsmodels) are standard. They facilitate reproducible survey weighting, automated imputation, and microdata anonymization in compliance with open government data standards.`;
      }
      return `In India's Official Statistical System, capacity building under Mission Karmayogi emphasizes roles-and-competency-based growth across Statistical Methods, Technical & Data Skills, Digital Governance, and Managerial Leadership. Feel free to ask about specific courses, competency gaps, or course MCQ assessments!`;
    }
  }
}

module.exports = { respond, classifyIntent, stripMarkdown, generateLocalAdvisory };
