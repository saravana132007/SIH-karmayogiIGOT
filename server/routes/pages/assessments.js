const express = require('express');
const { Assessment, AssessmentAttempt } = require('../../models/Assessment');
const { requireLogin } = require('../../middleware/sessionAuth');
const { labelFor } = require('../../utils/recommendationEngine');

const router = express.Router();

// GET /assessments - list all assessments
router.get('/assessments', async (req, res) => {
  try {
    const assessments = await Assessment.find().sort({ createdAt: -1 });

    res.render('assessments', {
      pageTitle: 'Skill Assessments — iGOT Karmayogi',
      assessments,
      labelFor,
    });
  } catch (err) {
    console.error('Assessments list error:', err);
    res.status(500).render('error', {
      pageTitle: 'Assessments Error',
      message: 'Failed to load assessments list.',
      error: err,
    });
  }
});

// GET /assessments/:id/attempt - take assessment quiz view
router.get('/assessments/:id/attempt', requireLogin, async (req, res) => {
  try {
    const assessment = await Assessment.findById(req.params.id);
    if (!assessment) {
      req.flash('error', 'Assessment not found.');
      return res.redirect('/assessments');
    }

    res.render('assessments/attempt', {
      pageTitle: `Taking Assessment: ${assessment.title}`,
      assessment,
      labelFor,
    });
  } catch (err) {
    req.flash('error', `Unable to load assessment: ${err.message}`);
    res.redirect('/assessments');
  }
});

// POST /assessments/:id/attempt - submit answers and score
router.post('/assessments/:id/attempt', requireLogin, async (req, res) => {
  try {
    const assessment = await Assessment.findById(req.params.id);
    if (!assessment) {
      req.flash('error', 'Assessment not found.');
      return res.redirect('/assessments');
    }

    // Answers come in from form as req.body['q_0'], req.body['q_1'], etc.
    const answers = [];
    let correctCount = 0;

    const review = assessment.questions.map((q, idx) => {
      const fieldVal = req.body[`q_${idx}`];
      const chosen = fieldVal !== undefined ? Number(fieldVal) : -1;
      answers.push(chosen);

      const isCorrect = chosen === q.correctIndex;
      if (isCorrect) correctCount++;

      return {
        question: q.question,
        options: q.options,
        userAnswerIndex: chosen,
        userAnswer: chosen >= 0 ? q.options[chosen] : 'Not answered',
        correctAnswerIndex: q.correctIndex,
        correctAnswer: q.options[q.correctIndex],
        isCorrect,
        explanation: q.explanation || '',
      };
    });

    const total = assessment.questions.length;
    const score = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const passed = score >= 60;

    const attempt = await AssessmentAttempt.create({
      user: req.session.user.id,
      assessment: assessment._id,
      answers,
      score,
      takenAt: new Date(),
    });

    res.render('assessments/result', {
      pageTitle: `Assessment Result: ${assessment.title}`,
      assessment,
      score,
      correctCount,
      total,
      passed,
      review,
      attempt,
    });
  } catch (err) {
    req.flash('error', `Assessment submission error: ${err.message}`);
    res.redirect('/assessments');
  }
});

module.exports = router;

