const jwt = require('jsonwebtoken');
const express = require('express');
const { Assessment, AssessmentAttempt } = require('../../models/Assessment');
const CompetencyProfile = require('../../models/CompetencyProfile');
const { requireAuth, requireRole } = require('../../middleware/auth');
const rateLimit = require('express-rate-limit');
const { generateQuestionHint } = require('../../utils/aiAdvisory');

const router = express.Router();

// GET /api/assessments - list all assessments
router.get('/', requireAuth, async (req, res) => {
  try {
    const list = await Assessment.find().select('-questions.correctIndex').sort({ createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/assessments - admin creates manual or generated assessment
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { title, domain, sourceType, sourceName, questions } = req.body;
    if (!title || !domain || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ error: 'title, domain, and questions array are required' });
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
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/assessments/:id - fetch assessment for taking (excluding correctIndex)
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const assessment = await Assessment.findById(req.params.id);
    if (!assessment) return res.status(404).json({ error: 'Assessment not found' });
    
    // strip correctIndex and explanation if learner
    const safe = assessment.toObject();
    if (req.user.role !== 'admin') {
      safe.questions = safe.questions.map(q => {
        const { correctIndex, explanation, ...rest } = q;
        return rest;
      });
    }
    res.json(safe);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/assessments/:id/attempt - submit answers and score
router.post('/:id/attempt', requireAuth, async (req, res) => {
  try {
    const assessment = await Assessment.findById(req.params.id);
    if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

    const { answers } = req.body;
    if (!Array.isArray(answers)) {
      return res.status(400).json({ error: 'answers must be an array of numbers' });
    }

    let correctCount = 0;
    const review = assessment.questions.map((q, idx) => {
      const chosen = answers[idx] !== undefined ? Number(answers[idx]) : -1;
      const isCorrect = chosen === q.correctIndex;
      if (isCorrect) correctCount++;
      return {
        question: q.question,
        options: q.options,
        userAnswerIndex: chosen,
        userAnswer: chosen >= 0 ? q.options[chosen] : 'No answer provided',
        correctAnswerIndex: q.correctIndex,
        correctAnswer: q.options[q.correctIndex],
        isCorrect,
        explanation: q.explanation || '',
      };
    });

    const total = assessment.questions.length;
    const score = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    const attempt = await AssessmentAttempt.create({
      user: req.user.id,
      assessment: assessment._id,
      answers,
      score,
      takenAt: new Date(),
    });

    res.json({
      attemptId: attempt._id,
      totalQuestions: total,
      correctCount,
      score,
      passed: score >= 60,
      review,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rate limiter: 10 requests per user per minute for question hints
const hintRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.session?.user?.id || req.user?.id || req.ip,
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests. Please wait a moment before trying again.',
    });
  },
});

// POST /api/assessments/:id/hint - Socratic AI hint for questions during attempt
router.post('/:id/hint', hintRateLimiter, async (req, res) => {
  try {
    const userId = req.session?.user?.id || req.user?.id || null;
    const { questionIndex } = req.body;
    const qIdx = Number(questionIndex);

    const assessment = await Assessment.findById(req.params.id);
    if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

    if (isNaN(qIdx) || qIdx < 0 || qIdx >= assessment.questions.length) {
      return res.status(400).json({ error: 'Invalid questionIndex' });
    }

    const question = assessment.questions[qIdx];
    const hint = await generateQuestionHint({
      question,
      domain: assessment.domain,
      userId,
      assessmentId: assessment._id.toString(),
      questionIndex: qIdx,
    });

    res.json({ hint });
  } catch (err) {
    console.error('[Hint API Error]:', err);
    res.json({
      hint: "Take your time with this one — re-read the question carefully and eliminate the options you're least confident about.",
    });
  }
});

module.exports = router;
