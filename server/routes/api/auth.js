const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Enrollment = require('../../models/Enrollment');
const { analyzeSkillGaps } = require('../../utils/skillGapEngine');
const { recommendCoursesForGaps } = require('../../utils/recommendationEngine');
const { requireAuth } = require('../../middleware/auth');

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      designation,
      department,
      cadre = 'Other',
      yearsExperience = 0,
      currentSkills,
    } = req.body;

    if (!name || !email || !password || !designation || !department) {
      return res.status(400).json({ error: 'name, email, password, designation, and department are required' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }

    const user = new User({
      name,
      email,
      role: 'learner',
      designation,
      department,
      cadre,
      yearsExperience: Number(yearsExperience) || 0,
      currentSkills: currentSkills || {
        statistical: 0,
        technical: 0,
        digitalGovernance: 0,
        managerial: 0,
      },
    });

    await user.setPassword(password);
    await user.save();

    // Initial competency profile seeded from self-reported skills and designation
    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
    await CompetencyProfile.create({
      user: user._id,
      domainScores,
      targetProfile,
      skillGaps,
    });

    // Seed initial recommended enrollments for open gaps
    const recs = await recommendCoursesForGaps(skillGaps, { limit: 2 });
    for (const rec of recs) {
      await Enrollment.updateOne(
        { user: user._id, course: rec.course._id },
        { $setOnInsert: { status: 'recommended', matchReason: rec.matchReason } },
        { upsert: true }
      );
    }

    const token = signToken(user);
    res.status(201).json({ token, user: user.toSafeJSON() });
  } catch (err) {
    console.error('API Register Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const ok = await user.checkPassword(password);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signToken(user);
    res.json({ token, user: user.toSafeJSON() });
  } catch (err) {
    console.error('API Login Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user.toSafeJSON());
});

module.exports = router;

