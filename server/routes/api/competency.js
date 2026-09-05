const express = require('express');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Enrollment = require('../../models/Enrollment');
const { requireAuth } = require('../../middleware/auth');
const { analyzeSkillGaps } = require('../../utils/skillGapEngine');
const { recommendCoursesForGaps } = require('../../utils/recommendationEngine');

const router = express.Router();

// POST /api/competency/reassess
router.post('/reassess', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Adaptive learning: nudge a domain score up slightly (+0.25) for each completed course in that domain
    const completed = await Enrollment.find({ user: user._id, status: 'completed' }).populate('course');
    const bump = { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 };
    for (const e of completed) {
      if (e.course && e.course.domain) {
        bump[e.course.domain] = (bump[e.course.domain] || 0) + 0.25;
      }
    }

    const currentSkills = user.currentSkills ? user.currentSkills.toObject() : {};
    const adjustedSkills = { ...currentSkills };
    for (const domain of Object.keys(bump)) {
      adjustedSkills[domain] = Math.min(5, (adjustedSkills[domain] || 0) + bump[domain]);
    }

    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps({
      designation: user.designation,
      currentSkills: adjustedSkills,
    });

    const profile = await CompetencyProfile.findOneAndUpdate(
      { user: user._id },
      { domainScores, targetProfile, skillGaps, lastAssessedAt: new Date() },
      { upsert: true, new: true }
    );

    // Refresh recommendations
    const recs = await recommendCoursesForGaps(skillGaps, { limit: 2 });
    for (const rec of recs) {
      await Enrollment.updateOne(
        { user: user._id, course: rec.course._id },
        { $setOnInsert: { status: 'recommended', matchReason: rec.matchReason } },
        { upsert: true }
      );
    }

    res.json({ profile, recommendedCount: recs.length });
  } catch (err) {
    console.error('Competency Reassess Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/competency/ai-assess - process 8 diagnostic questions and calibrate competency profile
router.post('/ai-assess', async (req, res) => {
  try {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) {
      if (req.headers.accept?.includes('json') && !req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      return res.redirect('/login');
    }

    const user = await User.findById(userId);
    if (!user) {
      if (req.headers.accept?.includes('json') && !req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
        return res.status(404).json({ error: 'User not found' });
      }
      return res.redirect('/login');
    }

    const domainScoresAccum = {
      statistical: [],
      technical: [],
      digitalGovernance: [],
      managerial: [],
    };

    if (Array.isArray(req.body.answers)) {
      req.body.answers.forEach((a) => {
        if (domainScoresAccum[a.domain]) {
          domainScoresAccum[a.domain].push(Number(a.score) || 0);
        }
      });
    } else {
      for (let i = 0; i < 8; i++) {
        const domain = req.body[`domain_${i}`];
        const scoreVal = req.body[`q_${i}`];
        if (domain && domainScoresAccum[domain] && scoreVal !== undefined) {
          domainScoresAccum[domain].push(Number(scoreVal));
        }
      }
    }

    const newCurrentSkills = user.currentSkills ? user.currentSkills.toObject() : {};
    for (const [domain, scores] of Object.entries(domainScoresAccum)) {
      if (scores.length > 0) {
        const sum = scores.reduce((a, b) => a + b, 0);
        newCurrentSkills[domain] = +(sum / scores.length).toFixed(1);
      }
    }

    user.currentSkills = newCurrentSkills;
    await user.save();

    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);

    const profile = await CompetencyProfile.findOneAndUpdate(
      { user: user._id },
      { domainScores, targetProfile, skillGaps, lastAssessedAt: new Date() },
      { upsert: true, new: true }
    );

    const recs = await recommendCoursesForGaps(skillGaps, { limit: 2 });
    for (const rec of recs) {
      await Enrollment.updateOne(
        { user: user._id, course: rec.course._id },
        { $setOnInsert: { status: 'recommended', matchReason: rec.matchReason } },
        { upsert: true }
      );
    }

    if (req.session) {
      delete req.session.interviewQuestions;
      delete req.session.learningPathNarrative;
      req.flash('success', 'Your competency profile has been updated based on your responses.');
    }

    if (req.headers.accept?.includes('json') && !req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
      return res.json({
        domainScores,
        skillGaps,
        recommendedCount: recs.length,
      });
    }

    res.redirect('/learner/dashboard');
  } catch (err) {
    console.error('AI Competency Assessment Submission Error:', err);
    if (req.headers.accept?.includes('json') && !req.headers['content-type']?.includes('application/x-www-form-urlencoded')) {
      return res.status(500).json({ error: err.message });
    }
    if (req.session) {
      req.flash('error', `Assessment evaluation failed: ${err.message}`);
    }
    res.redirect('/learner/assess');
  }
});

// GET /api/competency/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const profile = await CompetencyProfile.findOne({ user: req.user.id });
    if (!profile) {
      return res.status(404).json({ error: 'No competency profile found. Call /reassess first.' });
    }
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
