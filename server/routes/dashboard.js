const express = require('express');
const User = require('../models/User');
const CompetencyProfile = require('../models/CompetencyProfile');
const Enrollment = require('../models/Enrollment');
const { requireAuth, requireRole } = require('../middleware/auth');
const { labelFor } = require('../utils/recommendationEngine');

const router = express.Router();

// GET /api/dashboard/learner
router.get('/learner', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  const profile = await CompetencyProfile.findOne({ user: req.user.id });
  const enrollments = await Enrollment.find({ user: req.user.id }).populate('course');

  const learningHours = enrollments
    .filter((e) => e.status === 'completed')
    .reduce((sum, e) => sum + (e.course?.durationHours || 0), 0);

  res.json({
    user: user.toSafeJSON(),
    domainScores: profile?.domainScores || null,
    targetProfile: profile?.targetProfile || null,
    skillGaps: (profile?.skillGaps || []).map((g) => ({ ...g.toObject(), label: labelFor(g.domain) })),
    lastAssessedAt: profile?.lastAssessedAt || null,
    courses: {
      recommended: enrollments.filter((e) => e.status === 'recommended'),
      inProgress: enrollments.filter((e) => e.status === 'in-progress' || e.status === 'enrolled'),
      completed: enrollments.filter((e) => e.status === 'completed'),
    },
    learningHours,
  });
});

// GET /api/dashboard/admin
router.get('/admin', requireAuth, requireRole('admin'), async (req, res) => {
  const [userCount, profiles, enrollments] = await Promise.all([
    User.countDocuments({ role: 'learner' }),
    CompetencyProfile.find(),
    Enrollment.find().populate('course'),
  ]);

  // Workforce competency distribution: average domain score across all learners
  const domainTotals = { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 };
  for (const p of profiles) {
    for (const domain of Object.keys(domainTotals)) {
      domainTotals[domain] += p.domainScores?.[domain] || 0;
    }
  }
  const workforceCompetency = {};
  for (const domain of Object.keys(domainTotals)) {
    workforceCompetency[domain] = profiles.length ? +(domainTotals[domain] / profiles.length).toFixed(2) : 0;
  }

  // Emerging skill requirements: domains with the most open (unresolved) gaps
  const gapCounts = { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 };
  for (const p of profiles) {
    for (const g of p.skillGaps || []) {
      gapCounts[g.domain] = (gapCounts[g.domain] || 0) + 1;
    }
  }
  const emergingSkillNeeds = Object.entries(gapCounts)
    .map(([domain, count]) => ({ domain, label: labelFor(domain), officialsWithGap: count }))
    .sort((a, b) => b.officialsWithGap - a.officialsWithGap);

  // Training effectiveness: completion rate by course
  const byCourse = new Map();
  for (const e of enrollments) {
    if (!e.course) continue;
    const key = String(e.course._id);
    if (!byCourse.has(key)) {
      byCourse.set(key, { title: e.course.title, provider: e.course.provider, total: 0, completed: 0 });
    }
    const entry = byCourse.get(key);
    entry.total += 1;
    if (e.status === 'completed') entry.completed += 1;
  }
  const trainingEffectiveness = [...byCourse.values()]
    .map((c) => ({ ...c, completionRate: c.total ? Math.round((c.completed / c.total) * 100) : 0 }))
    .sort((a, b) => b.total - a.total);

  // Simple predictive signal: domains trending toward larger gaps
  // (naive projection — flags any domain where >40% of officials have an
  // open gap as "rising risk"; swap for a real time-series model as
  // historical assessment data accumulates)
  const predictiveAlerts = emergingSkillNeeds
    .filter((d) => profiles.length > 0 && d.officialsWithGap / profiles.length > 0.4)
    .map((d) => ({
      domain: d.domain,
      label: d.label,
      message: `${Math.round((d.officialsWithGap / profiles.length) * 100)}% of officials show a gap in ${d.label} — consider expanding training capacity here.`,
    }));

  res.json({
    totalLearners: userCount,
    workforceCompetency,
    emergingSkillNeeds,
    trainingEffectiveness,
    predictiveAlerts,
  });
});

module.exports = router;
