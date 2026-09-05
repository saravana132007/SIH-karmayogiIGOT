const Course = require('../models/Course');

const LEVEL_FOR_GAP = (gap) => {
  if (gap >= 3) return 'foundation';
  if (gap >= 1.5) return 'intermediate';
  return 'advanced';
};

/**
 * Given a user's skill gaps, find and rank the most relevant courses
 * from the local catalog (mirrors what would otherwise come live from
 * the iGOT Karmayogi / NSSTA TPAC APIs — see routes/courses.js for the
 * sync stub).
 */
async function recommendCoursesForGaps(skillGaps, { limit = 3 } = {}) {
  const recommendations = [];

  for (const gap of skillGaps) {
    const preferredLevel = LEVEL_FOR_GAP(gap.gap);
    const candidates = await Course.find({ domain: gap.domain })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const ranked = candidates
      .map((course) => {
        let score = 0;
        if (course.level === preferredLevel) score += 3;
        if (course.provider === 'NSSTA TPAC') score += 1; // official in-cadre training gets a nudge
        return { course, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    for (const { course } of ranked) {
      recommendations.push({
        course,
        matchReason: `Closes a ${gap.priority}-priority gap in ${labelFor(gap.domain)} (level ${gap.currentLevel} → ${gap.targetLevel})`,
      });
    }
  }

  // de-duplicate by course id, keep first (highest-priority gap) reason
  const seen = new Set();
  return recommendations.filter(({ course }) => {
    const id = String(course._id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function labelFor(domain) {
  const labels = {
    statistical: 'Statistical Methods',
    technical: 'Technical & Data Skills',
    digitalGovernance: 'Digital Governance',
    managerial: 'Managerial & Leadership',
  };
  return labels[domain] || domain;
}

module.exports = { recommendCoursesForGaps, labelFor };
