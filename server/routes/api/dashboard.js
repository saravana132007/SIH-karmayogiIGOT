const express = require('express');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Enrollment = require('../../models/Enrollment');
const Course = require('../../models/Course');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { labelFor } = require('../../utils/recommendationEngine');

const router = express.Router();

async function getLearnerDashboardData(userId) {
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');

  const profile = await CompetencyProfile.findOne({ user: userId });
  const enrollments = await Enrollment.find({ user: userId }).populate('course');

  const learningHours = enrollments
    .filter((e) => e.status === 'completed')
    .reduce((sum, e) => sum + (e.course?.durationHours || 0), 0);

  return {
    user: user.toSafeJSON(),
    domainScores: profile?.domainScores || null,
    targetProfile: profile?.targetProfile || null,
    skillGaps: (profile?.skillGaps || []).map((g) => ({
      ...g.toObject(),
      label: labelFor(g.domain),
    })),
    lastAssessedAt: profile?.lastAssessedAt || null,
    courses: {
      recommended: enrollments.filter((e) => e.status === 'recommended'),
      inProgress: enrollments.filter((e) => e.status === 'in-progress' || e.status === 'enrolled'),
      completed: enrollments.filter((e) => e.status === 'completed'),
    },
    learningHours,
  };
}

// GET /api/dashboard/learner
router.get('/learner', requireAuth, async (req, res) => {
  try {
    const data = await getLearnerDashboardData(req.user.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/dashboard/learner/:userId
router.get('/learner/:userId', requireAuth, async (req, res) => {
  try {
    // If not admin and requesting another user, forbid
    if (req.user.role !== 'admin' && req.user.id !== req.params.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const data = await getLearnerDashboardData(req.params.userId);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/dashboard/admin
router.get('/admin', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const [userCount, profiles, enrollments, courses] = await Promise.all([
      User.countDocuments({ role: 'learner' }),
      CompetencyProfile.find(),
      Enrollment.find().populate('course'),
      Course.find(),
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
      workforceCompetency[domain] = profiles.length
        ? +(domainTotals[domain] / profiles.length).toFixed(2)
        : 0;
    }

    // Emerging skill requirements: count officials with an open gap in each domain
    const gapCounts = { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 };
    for (const p of profiles) {
      for (const g of p.skillGaps || []) {
        gapCounts[g.domain] = (gapCounts[g.domain] || 0) + 1;
      }
    }

    // Predictive alerts: triggers if >40% of officials have an open gap in a domain
    const alerts = [];
    for (const [domain, count] of Object.entries(gapCounts)) {
      const pct = userCount > 0 ? Math.round((count / userCount) * 100) : 0;
      if (pct > 40) {
        alerts.push({
          domain,
          label: labelFor(domain),
          affectedCount: count,
          percentage: pct,
          message: `Predictive Alert: ${pct}% of officials have an open competency gap in ${labelFor(domain)}. Immediate cadre-level training intervention recommended.`,
        });
      }
    }

    // Training effectiveness per course
    const courseStatsMap = {};
    for (const c of courses) {
      courseStatsMap[c._id.toString()] = {
        course: c,
        enrolled: 0,
        completed: 0,
      };
    }
    for (const e of enrollments) {
      if (e.course && courseStatsMap[e.course._id.toString()]) {
        if (e.status !== 'recommended') {
          courseStatsMap[e.course._id.toString()].enrolled++;
        }
        if (e.status === 'completed') {
          courseStatsMap[e.course._id.toString()].completed++;
        }
      }
    }

    const trainingEffectiveness = Object.values(courseStatsMap).map((stat) => ({
      title: stat.course.title,
      provider: stat.course.provider,
      domain: stat.course.domain,
      enrolled: stat.enrolled,
      completed: stat.completed,
      completionRate: stat.enrolled > 0 ? Math.round((stat.completed / stat.enrolled) * 100) : 0,
    }));

    res.json({
      totalOfficials: userCount,
      assessedProfilesCount: profiles.length,
      alerts,
      workforceCompetency,
      emergingSkillNeeds: Object.entries(gapCounts).map(([domain, count]) => ({
        domain,
        label: labelFor(domain),
        officialsWithGap: count,
      })).sort((a, b) => b.officialsWithGap - a.officialsWithGap),
      trainingEffectiveness,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

