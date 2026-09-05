const express = require('express');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const AiLog = require('../../models/AiLog');
const { Assessment } = require('../../models/Assessment');
const { requireLogin, requireAdmin } = require('../../middleware/sessionAuth');
const { labelFor } = require('../../utils/recommendationEngine');
const { enrichCourseDescription } = require('../../utils/aiAdvisory');

const router = express.Router();

// GET /admin/dashboard
router.get('/dashboard', requireLogin, requireAdmin, async (req, res) => {
  try {
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      userCount,
      profiles,
      enrollments,
      courses,
      totalCallsToday,
      totalCallsWeek,
      totalCallsAll,
      failedCallsAll,
      avgLatencyByEndpoint,
      topIntentsRaw,
      topHintsRaw,
    ] = await Promise.all([
      User.countDocuments({ role: 'learner' }),
      CompetencyProfile.find(),
      Enrollment.find().populate('course'),
      Course.find(),
      AiLog.countDocuments({ timestamp: { $gte: todayStart } }),
      AiLog.countDocuments({ timestamp: { $gte: weekStart } }),
      AiLog.countDocuments(),
      AiLog.countDocuments({ success: false }),
      AiLog.aggregate([
        {
          $group: {
            _id: '$endpoint',
            avgLatency: { $avg: '$latencyMs' },
            callCount: { $sum: 1 },
          },
        },
        { $sort: { callCount: -1 } },
      ]),
      AiLog.aggregate([
        { $match: { endpoint: { $regex: /chat/i }, intent: { $ne: null } } },
        { $group: { _id: '$intent', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
      AiLog.aggregate([
        { $match: { endpoint: { $regex: /hint/i }, 'metadata.assessmentId': { $ne: null } } },
        {
          $group: {
            _id: {
              assessmentId: '$metadata.assessmentId',
              questionIndex: '$metadata.questionIndex',
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]),
    ]);

    // Format top hints with assessment titles
    const topHints = await Promise.all(
      topHintsRaw.map(async (h) => {
        let title = 'Diagnostic Assessment';
        try {
          const a = await Assessment.findById(h._id.assessmentId);
          if (a) title = a.title;
        } catch (e) {}
        return {
          assessmentTitle: title,
          questionIndex: (h._id.questionIndex !== undefined ? h._id.questionIndex : 0) + 1,
          hintCount: h.count,
        };
      })
    );

    // AI Observability Metrics
    const errorRate = totalCallsAll > 0 ? ((failedCallsAll / totalCallsAll) * 100).toFixed(1) : '0.0';
    const aiMetrics = {
      totalToday: totalCallsToday,
      totalWeek: totalCallsWeek,
      totalAll: totalCallsAll,
      errorRate,
      latencyByEndpoint: avgLatencyByEndpoint.map((l) => ({
        endpoint: l._id || '/api/llm',
        avgLatency: Math.round(l.avgLatency || 0),
        callCount: l.callCount,
      })),
      topIntents: topIntentsRaw.map((i) => ({
        intent: i._id,
        count: i.count,
      })),
      topHints,
    };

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

    // Predictive alerts: red alert boxes for any domain where >40% of officials have an open gap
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

    // Training effectiveness table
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

    res.render('admin/dashboard', {
      pageTitle: 'Workforce Overview — iGOT Karmayogi Admin',
      totalOfficials: userCount,
      profilesAssessed: profiles.length,
      alerts,
      workforceCompetency,
      emergingSkillNeeds: Object.entries(gapCounts).map(([domain, count]) => ({
        domain,
        label: labelFor(domain),
        officialsWithGap: count,
      })).sort((a, b) => b.officialsWithGap - a.officialsWithGap),
      trainingEffectiveness,
      aiMetrics,
    });
  } catch (err) {
    console.error('Admin Dashboard error:', err);
    res.status(500).render('error', {
      pageTitle: 'Admin Dashboard Error',
      message: 'Failed to load workforce intelligence data.',
      error: err,
    });
  }
});

// POST /admin/courses/enrich - AI course metadata generation
router.post('/courses/enrich', requireLogin, requireAdmin, async (req, res) => {
  try {
    const { title, domain, level, provider } = req.body;
    if (!title || !domain) {
      return res.status(400).json({ error: 'Title and domain are required.' });
    }
    const result = await enrichCourseDescription({
      title,
      domain,
      level,
      provider,
      userId: req.session.user.id,
    });
    res.json(result);
  } catch (err) {
    console.error('[Course Enricher Error]:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
