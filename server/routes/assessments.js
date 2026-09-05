const express = require('express');
const { Assessment, AssessmentAttempt } = require('../models/Assessment');
const { requireAuth, requireRole } = require('../middleware/auth');
const { generateQuestions } = require('../utils/aiAssessmentGenerator');
const { respond: assistantRespond } = require('../utils/virtualAssistant');
const CompetencyProfile = require('../models/CompetencyProfile');

const router = express.Router();

// POST /api/assessments/generate
// body: { title, domain, sourceType, sourceName, text, count }
// "text" is the extracted text of an uploaded document/slide-deck/video
// transcript — extraction itself happens client-side or in a separate
// pipeline; this endpoint focuses on turning text into an assessment.
router.post('/generate', requireAuth, requireRole('admin'), async (req, res) => {
  const { title, domain, sourceType, sourceName, text, count } = req.body;
  if (!title || !domain || !text) {
    return res.status(400).json({ error: 'title, domain, and text are required' });
  }

  const questions = generateQuestions(text, { count: count || 5, domain });
  if (!questions.length) {
    return res.status(422).json({
      error: 'Could not extract enough content to generate questions. Provide longer or clearer source text.',
    });
  }

  const assessment = await Assessment.create({
    title,
    domain,
    sourceType: sourceType || 'manual',
    sourceName: sourceName || '',
    questions,
    createdBy: req.user.id,
  });

  res.status(201).json(assessment);
});

// GET /api/assessments?domain=
router.get('/', requireAuth, async (req, res) => {
  const filter = {};
  if (req.query.domain) filter.domain = req.query.domain;
  const assessments = await Assessment.find(filter).select('-questions.correctIndex -questions.explanation');
  res.json(assessments);
});

// GET /api/assessments/:id - full detail including answers (admin) or
// question-only view (learner, taking the quiz)
router.get('/:id', requireAuth, async (req, res) => {
  const assessment = await Assessment.findById(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

  if (req.user.role === 'admin') return res.json(assessment);

  const safe = assessment.toObject();
  safe.questions = safe.questions.map(({ question, options }) => ({ question, options }));
  res.json(safe);
});

// POST /api/assessments/:id/attempt
// body: { answers: number[] }
router.post('/:id/attempt', requireAuth, async (req, res) => {
  const assessment = await Assessment.findById(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

  const { answers } = req.body;
  if (!Array.isArray(answers) || answers.length !== assessment.questions.length) {
    return res.status(400).json({ error: `answers must be an array of length ${assessment.questions.length}` });
  }

  let correct = 0;
  assessment.questions.forEach((q, i) => {
    if (answers[i] === q.correctIndex) correct += 1;
  });
  const score = Math.round((correct / assessment.questions.length) * 100);

  const attempt = await AssessmentAttempt.create({
    user: req.user.id,
    assessment: assessment._id,
    answers,
    score,
  });

  res.status(201).json({
    attempt,
    correct,
    total: assessment.questions.length,
    review: assessment.questions.map((q, i) => ({
      question: q.question,
      yourAnswer: q.options[answers[i]],
      correctAnswer: q.options[q.correctIndex],
      correct: answers[i] === q.correctIndex,
      explanation: q.explanation,
    })),
  });
});

// POST /api/assessments/assistant
// body: { message }
// Simple learner-support chat endpoint (see utils/virtualAssistant.js for
// how to upgrade this to a real LLM call).
router.post('/assistant', requireAuth, async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: 'message is required' });

  const profile = await CompetencyProfile.findOne({ user: req.user.id });
  const topGap = profile && profile.skillGaps && profile.skillGaps[0];

  const answer = assistantRespond(message, { topGap });
  res.json({ answer });
});

module.exports = router;
