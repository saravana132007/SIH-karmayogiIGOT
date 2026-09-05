const { callClaude } = require('./llm');
const { stripMarkdown } = require('./virtualAssistant');

/**
 * Generate a short, personalised learning path narrative (3–4 sentences).
 */
async function generateLearningPathNarrative({ user, skillGaps, recommendedCourses, userId = null }) {
  try {
    const titles = (recommendedCourses || []).map((c) => c.title || c.course?.title).filter(Boolean);
    const payload = {
      name: user.name,
      designation: user.designation,
      careerGoal: user.careerGoal || 'advance within the official statistical system',
      skillGaps: (skillGaps || []).map((g) => `${g.label || g.domain} (+${Number(g.gap).toFixed(1)})`),
      recommendedCourses: titles,
    };

    const text = await callClaude({
      system: `You are a career development advisor for Indian government officials in the statistical system. Write a short, personalised learning path narrative (3–4 sentences) based on the official's current competency gaps and recommended courses. Be specific, use their name, mention their career goal if set. Be motivating and practical. Plain text only, no bullet points.`,
      messages: [{ role: 'user', content: JSON.stringify(payload) }],
      maxTokens: 350,
      endpoint: '/learner/dashboard/narrative',
      userId,
    });

    return stripMarkdown(text);
  } catch (err) {
    console.warn('[aiAdvisory] Narrative generation failed silently:', err.message);
    return null; // Graceful skip
  }
}

/**
 * Generate 8 diagnostic interview questions (2 per domain) to evaluate 0–5 proficiency.
 */
async function generateDiagnosticInterview({ user, userId = null }) {
  const systemPrompt = `You are assessing the competency of an Indian government official. Generate 2 diagnostic questions per domain to determine their current proficiency level (0–5 scale). Questions should be practical and role-relevant, not academic. Return JSON:
[{"domain": "statistical", "question": "...", "options": [{"text": "...", "score": 1.5}, {"text": "...", "score": 2.5}, {"text": "...", "score": 3.5}, {"text": "...", "score": 4.5}]}]
where score is 0.0–5.0 reflecting that option's competency level. Exactly 8 questions total (2 for statistical, 2 for technical, 2 for digitalGovernance, 2 for managerial). Each question must have exactly 4 options.`;

  const userPrompt = `The official is a ${user.designation || 'Statistical Officer'} in ${user.department || 'Official Statistical System'} with ${user.yearsExperience || 2} years of experience. Domains: statistical, technical, digitalGovernance, managerial.`;

  const questions = await callClaude({
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    maxTokens: 3000,
    jsonMode: true,
    endpoint: '/api/competency/ai-assess/generate',
    userId,
  });

  if (!Array.isArray(questions) || questions.length < 4) {
    throw new Error('Claude returned an invalid question set for competency assessment.');
  }

  return questions;
}

/**
 * Generate course description and skillsCovered for administrative course creation.
 */
async function enrichCourseDescription({ title, domain, level = 'foundation', provider = 'iGOT Karmayogi', userId = null }) {
  const systemPrompt = `You are a training content expert for India's government learning platform. Generate a concise course description (2–3 sentences) and a list of 4–6 specific skills covered for a government training course.`;

  const userPrompt = `Course title: ${title}. Domain: ${domain}. Level: ${level}. Provider: ${provider}. Return JSON: { "description": String, "skillsCovered": String[] }`;

  return await callClaude({
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    maxTokens: 600,
    jsonMode: true,
    endpoint: '/admin/courses/enrich',
    userId,
  });
}

/**
 * Generate Socratic hint for an assessment question without revealing the answer.
 */
async function generateQuestionHint({ question, domain = 'statistical', userId = null, assessmentId = null, questionIndex = 0 }) {
  try {
    const systemPrompt = `You are a helpful tutor for Indian government officials taking a training assessment. Give a hint that guides the learner toward the correct answer without revealing it directly. Be encouraging and use a Socratic approach. One paragraph maximum.`;

    const userPrompt = `Question: ${question.question}
Options: ${(question.options || []).join(' | ')}
Domain: ${domain}`;

    const text = await callClaude({
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
      maxTokens: 250,
      endpoint: '/api/assessments/hint',
      userId,
      metadata: { assessmentId, questionIndex },
    });

    return stripMarkdown(text);
  } catch (err) {
    console.warn('[aiAdvisory] Hint generation failed, returning fallback:', err.message);
    return "Take your time with this one — re-read the question carefully and eliminate the options you're least confident about.";
  }
}

module.exports = {
  generateLearningPathNarrative,
  generateDiagnosticInterview,
  enrichCourseDescription,
  generateQuestionHint,
};

