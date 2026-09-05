const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const CompetencyProfile = require('../models/CompetencyProfile');
const { analyzeSkillGaps } = require('../utils/skillGapEngine');

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: '12h' }
  );
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, designation, department, cadre, yearsExperience, role } = req.body;
    if (!name || !email || !password || !designation || !department) {
      return res.status(400).json({ error: 'name, email, password, designation, department are required' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const user = new User({
      name,
      email,
      designation,
      department,
      cadre,
      yearsExperience,
      role: role === 'admin' ? 'admin' : 'learner',
    });
    await user.setPassword(password);
    await user.save();

    // Seed an initial competency profile from self-reported (default 0) skills
    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
    await CompetencyProfile.create({ user: user._id, domainScores, targetProfile, skillGaps });

    const token = signToken(user);
    res.status(201).json({ token, user: user.toSafeJSON() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: (email || '').toLowerCase() });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await user.checkPassword(password || '');
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const token = signToken(user);
    res.json({ token, user: user.toSafeJSON() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
