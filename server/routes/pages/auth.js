const express = require('express');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Enrollment = require('../../models/Enrollment');
const { analyzeSkillGaps } = require('../../utils/skillGapEngine');
const { recommendCoursesForGaps } = require('../../utils/recommendationEngine');
const { redirectIfLoggedIn } = require('../../middleware/sessionAuth');

const router = express.Router();

// GET /login
router.get('/login', redirectIfLoggedIn, (req, res) => {
  res.render('auth/login', {
    pageTitle: 'Sign In — iGOT Karmayogi OSS Platform',
  });
});

// POST /login
router.post('/login', redirectIfLoggedIn, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    req.flash('error', 'Please provide both email and password.');
    return res.redirect('/login');
  }

  try {
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      req.flash('error', 'Invalid official email or password.');
      return res.redirect('/login');
    }

    const match = await user.checkPassword(password);
    if (!match) {
      req.flash('error', 'Invalid official email or password.');
      return res.redirect('/login');
    }

    // Set user in session
    req.session.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      designation: user.designation,
      department: user.department,
      cadre: user.cadre,
    };

    req.flash('success', `Welcome back, ${user.name}!`);
    if (user.role === 'admin') {
      return res.redirect('/admin/dashboard');
    }
    return res.redirect('/learner/dashboard');
  } catch (err) {
    req.flash('error', `Authentication failed: ${err.message}`);
    res.redirect('/login');
  }
});

// GET /register
router.get('/register', redirectIfLoggedIn, (req, res) => {
  res.render('auth/register', {
    pageTitle: 'Official Registration — iGOT Karmayogi OSS Platform',
  });
});

// POST /register
router.post('/register', redirectIfLoggedIn, async (req, res) => {
  const {
    name,
    email,
    password,
    designation,
    department,
    cadre = 'Other',
    yearsExperience = 0,
  } = req.body;

  if (!name || !email || !password || !designation || !department) {
    req.flash('error', 'All fields marked with an asterisk (*) are mandatory.');
    return res.redirect('/register');
  }

  try {
    const existing = await User.findOne({ email: email.trim().toLowerCase() });
    if (existing) {
      req.flash('error', 'An account is already registered with this official email.');
      return res.redirect('/register');
    }

    const user = new User({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role: 'learner',
      designation: designation.trim(),
      department: department.trim(),
      cadre,
      yearsExperience: Number(yearsExperience) || 0,
      currentSkills: {
        statistical: 0,
        technical: 0,
        digitalGovernance: 0,
        managerial: 0,
      },
    });

    await user.setPassword(password);
    await user.save();

    // Generate initial competency profile and skill gaps
    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
    await CompetencyProfile.create({
      user: user._id,
      domainScores,
      targetProfile,
      skillGaps,
    });

    // Generate recommended courses
    const recs = await recommendCoursesForGaps(skillGaps, { limit: 2 });
    for (const rec of recs) {
      await Enrollment.updateOne(
        { user: user._id, course: rec.course._id },
        { $setOnInsert: { status: 'recommended', matchReason: rec.matchReason } },
        { upsert: true }
      );
    }

    req.session.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      designation: user.designation,
      department: user.department,
      cadre: user.cadre,
    };

    req.flash('success', 'Your official capacity building account has been created.');
    res.redirect('/learner/dashboard');
  } catch (err) {
    req.flash('error', `Registration error: ${err.message}`);
    res.redirect('/register');
  }
});

// GET /logout and POST /logout
const handleLogout = (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
};

router.get('/logout', handleLogout);
router.post('/logout', handleLogout);

module.exports = router;

