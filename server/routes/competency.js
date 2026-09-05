const express = require('express');
const User = require('../models/User');
const CompetencyProfile = require('../models/CompetencyProfile');
const Enrollment = require('../models/Enrollment');
const { requireAuth } = require('../middleware/auth');
const { analyzeSkillGaps } = require('../utils/skillGapEngine');
const { recommendCoursesForGaps } = require('../utils/recommendationEngine');

const router = express.Router();

// POST /api/competency/reassess
// Recomputes domain scores / gaps from the user's current profile
// (self-reported skills, adjusted by completed-course evidence) and
// refreshes course recommendations.
router.post('/reassess', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  // Adaptive learning: nudge a domain score up slightly for each completed
  // course in that domain, capped at 5, so finishing training is reflected
  // in the competency profile without waiting for a fresh self-report.
  const completed = await Enrollment.find({ user: user._id, status: 'completed' }).populate('course');
  const bump = { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 };
  for (const e of completed) {
    if (e.course) bump[e.course.domain] = (bump[e.course.domain] || 0) + 0.25;
  }
  const adjustedSkills = { ...user.currentSkills.toObject() };
  for (const domain of Object.keys(bump)) {
    adjustedSkills[domain] = Math.min(5, adjustedSkills[domain] + bump[domain]);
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
});

// GET /api/competency/me
router.get('/me', requireAuth, async (req, res) => {
  const profile = await CompetencyProfile.findOne({ user: req.user.id });
  if (!profile) return res.status(404).json({ error: 'No competency profile yet — call POST /reassess first' });
  res.json(profile);
});

module.exports = router;
