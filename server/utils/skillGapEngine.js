const { DOMAINS } = require('../models/User');

/**
 * Target competency levels (0-5) by designation "band".
 * In a real deployment this would come from a competency framework
 * maintained by NSSTA / DGET (e.g. mapped to the Mission Karmayogi FRAC).
 * Here it's a compact heuristic so the platform is usable out of the box.
 */
// Order matters: more specific titles are checked before the generic
// patterns they'd otherwise be swallowed by (e.g. "Deputy Director" must
// be matched before the bare "director" senior-band pattern).
const DESIGNATION_BANDS = [
  {
    match: /investigator|field officer|enumerator/i,
    target: { statistical: 3, technical: 3, digitalGovernance: 3, managerial: 1 },
  },
  {
    match: /deputy director general|joint secretary|\bdg\b/i,
    target: { statistical: 4, technical: 3, digitalGovernance: 4, managerial: 5 },
  },
  {
    match: /deputy director|assistant director|jso|sso/i,
    target: { statistical: 4, technical: 4, digitalGovernance: 3, managerial: 3 },
  },
  {
    match: /director/i, // catches plain "Director" once the more specific bands above have had first refusal
    target: { statistical: 4, technical: 3, digitalGovernance: 4, managerial: 5 },
  },
];

const DEFAULT_TARGET = { statistical: 3, technical: 3, digitalGovernance: 3, managerial: 2 };

function targetProfileFor(designation) {
  const band = DESIGNATION_BANDS.find((b) => b.match.test(designation || ''));
  return band ? band.target : DEFAULT_TARGET;
}

function priorityFor(gap) {
  if (gap >= 2) return 'high';
  if (gap >= 1) return 'medium';
  return 'low';
}

/**
 * Computes domain scores and skill gaps for a user.
 * currentSkills: { statistical, technical, digitalGovernance, managerial } each 0-5
 * Returns { domainScores, targetProfile, skillGaps }
 */
function analyzeSkillGaps(user) {
  const targetProfile = targetProfileFor(user.designation);
  const domainScores = { ...user.currentSkills };

  const skillGaps = DOMAINS.map((domain) => {
    const currentLevel = domainScores[domain] ?? 0;
    const targetLevel = targetProfile[domain] ?? 0;
    const gap = Math.max(0, targetLevel - currentLevel);
    return { domain, currentLevel, targetLevel, gap, priority: priorityFor(gap) };
  })
    .filter((g) => g.gap > 0)
    .sort((a, b) => b.gap - a.gap);

  return { domainScores, targetProfile, skillGaps };
}

module.exports = { analyzeSkillGaps, targetProfileFor, DOMAINS };
