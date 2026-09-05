const express = require('express');
const rateLimit = require('express-rate-limit');
const { Assessment } = require('../../models/Assessment');
const { requireLogin, requireAdmin } = require('../../middleware/sessionAuth');
const { generateQuestions } = require('../../utils/aiAssessmentGenerator');
const { labelFor } = require('../../utils/recommendationEngine');

const router = express.Router();

// Rate limiter: 5 requests per admin per minute
const generatorRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  keyGenerator: (req) => req.session?.user?.id || req.ip,
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    req.flash('error', 'Too many requests. Please wait a moment before trying again.');
    res.redirect('/generator');
  },
});

// GET /generator
router.get('/generator', requireLogin, requireAdmin, async (req, res) => {
  try {
    const recentAssessments = await Assessment.find()
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(6);

    const generatedReview = req.session.generatedReview || null;
    delete req.session.generatedReview;

    res.render('generator', {
      pageTitle: 'AI Assessment Generator — iGOT Karmayogi',
      recentAssessments,
      generatedReview,
      labelFor,
    });
  } catch (err) {
    console.error('Generator error:', err);
    res.status(500).render('error', {
      pageTitle: 'Generator Error',
      message: 'Failed to load question generator.',
      error: err,
    });
  }
});

// POST /generator - process text and generate MCQs using Claude
router.post('/generator', requireLogin, requireAdmin, generatorRateLimiter, async (req, res) => {
  const { title, domain, level, sourceType, sourceName, questionCount, sourceText } = req.body;

  if (!title || !domain || !sourceText) {
    req.flash('error', 'Assessment Title, Domain, and Source Text are required.');
    return res.redirect('/generator');
  }

  if (sourceText.trim().length < 300) {
    req.flash('error', 'Source text is too short to generate quality questions. Please provide at least 300 characters.');
    return res.redirect('/generator');
  }

  try {
    const count = Math.max(1, Math.min(15, Number(questionCount) || 5));
    const questions = await generateQuestions(sourceText, {
      count,
      domain,
      level: level || 'intermediate',
      sourceType: sourceType || 'document',
      userId: req.session.user.id,
    });

    if (!questions || questions.length === 0) {
      req.flash('error', 'Could not generate questions from the source text. Please try pasting a longer excerpt.');
      return res.redirect('/generator');
    }

    const assessment = await Assessment.create({
      title: title.trim(),
      domain,
      sourceType: sourceType || 'manual',
      sourceName: sourceName?.trim() || 'Direct Input',
      questions,
      createdBy: req.session.user.id,
    });

    // Store review in session for display after redirect
    req.session.generatedReview = {
      title: assessment.title,
      domain: assessment.domain,
      count: questions.length,
      questions,
    };

    req.flash('success', `Successfully generated ${questions.length} MCQs and saved assessment "${assessment.title}".`);
    res.redirect('/generator');
  } catch (err) {
    console.error('[Generator Route Error]:', err);
    const userMessage = err.message.includes('Claude API error')
      ? 'AI service temporarily unavailable. Please try again in a moment.'
      : err.message;
    req.flash('error', `Generation failed: ${userMessage}`);
    res.redirect('/generator');
  }
});

module.exports = router;
