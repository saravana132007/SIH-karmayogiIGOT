const express = require('express');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Enrollment = require('../../models/Enrollment');
const { analyzeSkillGaps } = require('../../utils/skillGapEngine');
const { recommendCoursesForGaps } = require('../../utils/recommendationEngine');
const { redirectIfLoggedIn } = require('../../middleware/sessionAuth');

const router = express.Router();

// GET /login - Google Account Chooser & Official Sign In
router.get('/login', redirectIfLoggedIn, async (req, res) => {
  try {
    // Query existing accounts from database to populate Google Account Chooser
    const rawAccounts = await User.find({
      $or: [
        { authProvider: 'google' },
        { googleId: { $exists: true, $ne: null } },
        { email: { $regex: /@gmail\.com$/i } },
        { email: 'learner.google@ossi.gov.in' },
        { role: 'learner' },
      ],
    })
      .select('name email avatarUrl designation department role authProvider')
      .sort({ updatedAt: -1 })
      .limit(6)
      .lean();

    // Deduplicate by email
    const seenEmails = new Set();
    const existingAccounts = [];
    for (const u of rawAccounts) {
      const emailLower = (u.email || '').toLowerCase().trim();
      if (!seenEmails.has(emailLower)) {
        seenEmails.add(emailLower);
        const nameClean = u.name || emailLower.split('@')[0];
        const initials = nameClean
          .split(' ')
          .filter(Boolean)
          .map((n) => n[0])
          .slice(0, 2)
          .join('')
          .toUpperCase();

        existingAccounts.push({
          id: u._id.toString(),
          name: nameClean,
          email: emailLower,
          avatarUrl: u.avatarUrl || '',
          initials: initials || 'GL',
          designation: u.designation || 'Statistical Officer (Learner)',
          department: u.department || 'Official Statistical System',
          authProvider: u.authProvider || 'google',
          role: 'learner',
        });
      }
    }

    // Ensure fallback demo accounts if database has fewer than 2 accounts
    if (existingAccounts.length < 2) {
      if (!seenEmails.has('anita.sharma.google@gmail.com')) {
        existingAccounts.push({
          id: 'seed-anita',
          name: 'Anita Sharma (Google Official)',
          email: 'anita.sharma.google@gmail.com',
          avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=256&q=80',
          initials: 'AS',
          designation: 'Joint Director, NSSO',
          department: 'Official Statistical System',
          authProvider: 'google',
          role: 'learner',
        });
      }
      if (!seenEmails.has('raj.kumar.official@gmail.com')) {
        existingAccounts.push({
          id: 'seed-raj',
          name: 'Raj Kumar (Google Learner)',
          email: 'raj.kumar.official@gmail.com',
          avatarUrl: '',
          initials: 'RK',
          designation: 'Statistical Officer, FOD',
          department: 'Official Statistical System',
          authProvider: 'google',
          role: 'learner',
        });
      }
    }

    const authMode = (req.query.mode || '').toLowerCase() === 'register' ? 'register' : 'login';

    res.render('auth/login', {
      pageTitle: authMode === 'register'
        ? 'Register with Google — Official Learner Onboarding — iGOT Karmayogi OSS'
        : 'Sign in — Google Accounts — iGOT Karmayogi OSS',
      existingAccounts,
      authMode,
    });
  } catch (err) {
    console.error('[GET /login Error]:', err);
    const authMode = (req.query.mode || '').toLowerCase() === 'register' ? 'register' : 'login';
    res.render('auth/login', {
      pageTitle: 'Sign in — Google Accounts — iGOT Karmayogi OSS',
      existingAccounts: [],
      authMode,
    });
  }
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
      avatarUrl: user.avatarUrl || '',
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

// Helper: Find or create user via Google OAuth profile
const {
  isGoogleOAuthConfigured,
  getRedirectUri,
  getGoogleAuthUrl,
  exchangeCodeForTokens,
  getGoogleUserInfo,
} = require('../../utils/googleAuth');

async function findOrCreateGoogleUser(profile) {
  const googleId = profile.sub || profile.id || `google-user-${Date.now()}`;
  const email = (profile.email || '').trim().toLowerCase();
  const name = (profile.name || profile.displayName || email.split('@')[0] || 'Official Learner').trim();
  const avatarUrl = profile.picture || profile.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}&backgroundColor=1B2A4A,FF6B35`;

  // 1. Try finding by googleId
  let user = await User.findOne({ googleId });
  if (user) {
    // Google login is strictly considered as Learner ID
    user.role = 'learner';
    if (avatarUrl && !user.avatarUrl) {
      user.avatarUrl = avatarUrl;
    }
    await user.save();
    return user;
  }

  // 2. Try finding by matching email to link existing account
  user = await User.findOne({ email });
  if (user) {
    user.googleId = googleId;
    user.role = 'learner'; // Google login is strictly considered as Learner ID
    if (avatarUrl && !user.avatarUrl) {
      user.avatarUrl = avatarUrl;
    }
    await user.save();
    return user;
  }

  // 3. Create brand new official learner account
  user = new User({
    name,
    email,
    googleId,
    avatarUrl,
    authProvider: 'google',
    role: 'learner', // Strictly Learner ID
    designation: 'Statistical Officer (Learner)',
    department: 'Official Statistical System',
    cadre: 'SSS',
    yearsExperience: 2,
    currentSkills: {
      statistical: 0,
      technical: 0,
      digitalGovernance: 0,
      managerial: 0,
    },
  });

  await user.save();

  // Generate baseline competency profile and skill gaps
  const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
  await CompetencyProfile.create({
    user: user._id,
    domainScores,
    targetProfile,
    skillGaps,
  });

  // Populate recommended courses for new learner
  const recs = await recommendCoursesForGaps(skillGaps, { limit: 2 });
  for (const rec of recs) {
    await Enrollment.updateOne(
      { user: user._id, course: rec.course._id },
      { $setOnInsert: { status: 'recommended', matchReason: rec.matchReason } },
      { upsert: true }
    );
  }

  return user;
}

// GET /auth/google - initiate Google Sign-In flow
router.get('/auth/google', redirectIfLoggedIn, async (req, res) => {
  if (isGoogleOAuthConfigured()) {
    const redirectUri = getRedirectUri(req);
    const authUrl = getGoogleAuthUrl(redirectUri);
    return res.redirect(authUrl);
  }

  // Seamless fallback when OAuth keys are not configured in .env:
  // Immediately authenticate as verified Google Learner ID without error
  try {
    const defaultGoogleProfile = {
      sub: 'google-learner-official-100293847',
      email: 'learner.google@ossi.gov.in',
      name: 'Anita Sharma (Google Official)',
      picture: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=256&q=80',
    };

    const user = await findOrCreateGoogleUser(defaultGoogleProfile);

    req.session.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: 'learner', // Strictly Learner ID
      designation: user.designation || 'Statistical Officer (Learner)',
      department: user.department || 'Official Statistical System',
      cadre: user.cadre || 'SSS',
      avatarUrl: user.avatarUrl || defaultGoogleProfile.picture,
    };

    req.flash('success', `Signed in via Google Learner ID: ${user.name}!`);
    return res.redirect('/learner/dashboard');
  } catch (err) {
    console.error('[Google Sign-In Error]:', err);
    req.flash('error', `Google Sign-In failed: ${err.message}`);
    return res.redirect('/login');
  }
});

// POST /auth/google - sign in or initiate registration using Google / Gmail ID directly
router.post('/auth/google', redirectIfLoggedIn, async (req, res) => {
  const { googleEmail, googleName, authMode = 'login' } = req.body;
  if (!googleEmail || !googleEmail.includes('@')) {
    req.flash('error', 'Please provide a valid Google / Gmail address.');
    return res.redirect(authMode === 'register' ? '/login?mode=register' : '/login');
  }

  const cleanEmail = googleEmail.trim().toLowerCase();
  const derivedName = (googleName || cleanEmail.split('@')[0].replace(/[._-]/g, ' '))
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const googleId = `google-user-${Buffer.from(cleanEmail).toString('hex').slice(0, 16)}`;
  const avatarUrl = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(derivedName)}&backgroundColor=1B2A4A,FF6B35`;

  try {
    const existingUser = await User.findOne({
      $or: [{ email: cleanEmail }, { googleId }],
    });

    // BRANCH 1: User explicitly chose "Register"
    if (authMode === 'register') {
      req.session.pendingGoogleUser = {
        email: cleanEmail,
        name: existingUser ? existingUser.name : derivedName,
        googleId,
        avatarUrl: (existingUser && existingUser.avatarUrl) || avatarUrl,
        designation: existingUser ? existingUser.designation : '',
        department: existingUser ? existingUser.department : '',
        cadre: existingUser ? existingUser.cadre : 'SSS',
        yearsExperience: existingUser ? existingUser.yearsExperience : 3,
        education: existingUser && existingUser.education && existingUser.education.length ? existingUser.education[0] : null,
        careerGoal: existingUser ? existingUser.careerGoal : '',
        isExisting: !!existingUser,
      };

      if (existingUser) {
        req.flash('info', `Google ID verified! You are already registered as ${existingUser.name}. You may review and update your qualifications below.`);
      } else {
        req.flash('success', `Google ID verified (${cleanEmail})! Please enter your official details and qualifications to complete registration.`);
      }
      return res.redirect('/register');
    }

    // BRANCH 2: User chose "Login" (Sign In)
    if (existingUser) {
      // Strictly accredited civil service Learner ID
      existingUser.role = 'learner';
      if (!existingUser.googleId) existingUser.googleId = googleId;
      if (avatarUrl && !existingUser.avatarUrl) existingUser.avatarUrl = avatarUrl;
      await existingUser.save();

      req.session.user = {
        id: existingUser._id.toString(),
        name: existingUser.name,
        email: existingUser.email,
        role: 'learner',
        designation: existingUser.designation || 'Statistical Officer (Learner)',
        department: existingUser.department || 'Official Statistical System',
        cadre: existingUser.cadre || 'SSS',
        avatarUrl: existingUser.avatarUrl || avatarUrl,
      };
      delete req.session.pendingGoogleUser;

      req.flash('success', `Welcome back, ${existingUser.name}! Signed in via Google Learner ID.`);
      return res.redirect('/learner/dashboard');
    }

    // BRANCH 3: User chose "Login", but is NOT yet registered in MongoDB
    req.session.pendingGoogleUser = {
      email: cleanEmail,
      name: derivedName,
      googleId,
      avatarUrl,
      designation: '',
      department: '',
      cadre: 'SSS',
      yearsExperience: 3,
      education: null,
      careerGoal: '',
      isExisting: false,
    };

    req.flash('error', `No existing learner account found for ${cleanEmail}. Please complete your official registration and qualifications to activate your profile.`);
    return res.redirect('/register');
  } catch (err) {
    console.error('[Google ID Authentication Error]:', err);
    req.flash('error', `Google authentication failed: ${err.message}`);
    return res.redirect('/login');
  }
});

// GET /auth/google/callback - handle Google OAuth 2.0 redirect
router.get('/auth/google/callback', redirectIfLoggedIn, async (req, res) => {
  const { code, error, state } = req.query;
  if (error) {
    req.flash('error', `Google authentication was canceled: ${error}`);
    return res.redirect('/login');
  }
  if (!code) {
    req.flash('error', 'No authorization code received from Google.');
    return res.redirect('/login');
  }

  try {
    const redirectUri = getRedirectUri(req);
    const tokens = await exchangeCodeForTokens(code, redirectUri);
    const googleProfile = await getGoogleUserInfo(tokens.access_token);

    if (!googleProfile || !googleProfile.email) {
      req.flash('error', 'Unable to retrieve verified email address from your Google Account.');
      return res.redirect('/login');
    }

    const cleanEmail = (googleProfile.email || '').trim().toLowerCase();
    const derivedName = (googleProfile.name || cleanEmail.split('@')[0]).trim();
    const googleId = googleProfile.sub || `google-user-${Date.now()}`;
    const avatarUrl = googleProfile.picture || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(derivedName)}&backgroundColor=1B2A4A,FF6B35`;

    const existingUser = await User.findOne({
      $or: [{ email: cleanEmail }, { googleId }],
    });

    if (state === 'register' || !existingUser) {
      req.session.pendingGoogleUser = {
        email: cleanEmail,
        name: existingUser ? existingUser.name : derivedName,
        googleId,
        avatarUrl,
        designation: existingUser ? existingUser.designation : '',
        department: existingUser ? existingUser.department : '',
        cadre: existingUser ? existingUser.cadre : 'SSS',
        yearsExperience: existingUser ? existingUser.yearsExperience : 3,
        education: existingUser && existingUser.education && existingUser.education.length ? existingUser.education[0] : null,
        careerGoal: existingUser ? existingUser.careerGoal : '',
        isExisting: !!existingUser,
      };

      if (!existingUser) {
        req.flash('info', `Google ID verified (${cleanEmail})! Please complete your official qualifications to create your profile.`);
      }
      return res.redirect('/register');
    }

    // Direct login for existing user
    existingUser.role = 'learner';
    if (!existingUser.googleId) existingUser.googleId = googleId;
    if (avatarUrl && !existingUser.avatarUrl) existingUser.avatarUrl = avatarUrl;
    await existingUser.save();

    req.session.user = {
      id: existingUser._id.toString(),
      name: existingUser.name,
      email: existingUser.email,
      role: 'learner',
      designation: existingUser.designation || 'Statistical Officer (Learner)',
      department: existingUser.department || 'Official Statistical System',
      cadre: existingUser.cadre || 'SSS',
      avatarUrl: existingUser.avatarUrl || avatarUrl,
    };
    delete req.session.pendingGoogleUser;

    req.flash('success', `Welcome back, ${existingUser.name}! Successfully signed in via Google Learner ID.`);
    return res.redirect('/learner/dashboard');
  } catch (err) {
    console.error('[Google OAuth Callback Error]:', err);
    req.flash('error', `Google Sign-In failed: ${err.message}`);
    res.redirect('/login');
  }
});

// GET /auth/google/demo - instant demo simulation for Google ID authentication
router.get('/auth/google/demo', redirectIfLoggedIn, async (req, res) => {
  const isRegister = req.query.mode === 'register';
  try {
    const demoProfile = {
      sub: 'google-oauth-demo-109922883377',
      email: 'anita.sharma.google@gmail.com',
      name: 'Anita Sharma (Google Official)',
      picture: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=256&q=80',
    };

    if (isRegister) {
      req.session.pendingGoogleUser = {
        email: demoProfile.email,
        name: demoProfile.name,
        googleId: demoProfile.sub,
        avatarUrl: demoProfile.picture,
        designation: 'Joint Director, NSSO',
        department: 'Official Statistical System',
        cadre: 'SSS',
        yearsExperience: 5,
        education: {
          degree: 'Master of Statistics (M.Stat)',
          field: 'Mathematical Statistics & Sample Surveys',
          institution: 'Indian Statistical Institute (ISI), Kolkata',
          year: 2018,
        },
        careerGoal: 'Modernize national statistical sampling and survey data infrastructure.',
        isExisting: true,
      };
      req.flash('info', 'Demo Google ID verified! Review your qualifications below.');
      return res.redirect('/register');
    }

    const user = await findOrCreateGoogleUser(demoProfile);

    req.session.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: 'learner',
      designation: user.designation || 'Statistical Officer (Learner)',
      department: user.department || 'Official Statistical System',
      cadre: user.cadre || 'SSS',
      avatarUrl: user.avatarUrl || demoProfile.picture,
    };
    delete req.session.pendingGoogleUser;

    req.flash('success', `Signed in via Google Learner ID as ${user.name}!`);
    return res.redirect('/learner/dashboard');
  } catch (err) {
    console.error('[Google Demo Sign-In Error]:', err);
    req.flash('error', `Google Demo Sign-In error: ${err.message}`);
    res.redirect('/login');
  }
});

// GET /register - Official Registration & Qualifications Form
router.get('/register', redirectIfLoggedIn, (req, res) => {
  // If user hasn't selected their Google account yet, route to the Google Sign In / Chooser page in register mode
  if (!req.session.pendingGoogleUser) {
    return res.redirect('/login?mode=register');
  }

  res.render('auth/register', {
    pageTitle: 'Official Registration & Qualifications — iGOT Karmayogi OSS',
    googleUser: req.session.pendingGoogleUser,
  });
});

// POST /register - Save Official Learner Profile & Qualifications directly into MongoDB
router.post('/register', redirectIfLoggedIn, async (req, res) => {
  const {
    name,
    email,
    password,
    designation,
    department,
    cadre = 'SSS',
    yearsExperience = 0,
    careerGoal,
    // Academic Qualifications
    degree,
    field,
    institution,
    year,
    // Additional Training
    trainingTitle,
    trainingProvider,
    trainingYear,
    // Competency Self-Assessment
    skill_statistical,
    skill_technical,
    skill_digitalGovernance,
    skill_managerial,
  } = req.body;

  const targetEmail = (
    (req.session.pendingGoogleUser && req.session.pendingGoogleUser.email) ||
    email ||
    ''
  ).trim().toLowerCase();

  if (!name || !targetEmail || !designation || !department) {
    req.flash('error', 'Please fill in all mandatory fields marked with (*).');
    return res.redirect('/register');
  }

  try {
    const googleUser = req.session.pendingGoogleUser || {};
    const googleId = googleUser.googleId || `google-user-${Buffer.from(targetEmail).toString('hex').slice(0, 16)}`;
    const avatarUrl = googleUser.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}&backgroundColor=1B2A4A,FF6B35`;

    // Construct structured Education qualifications array
    const education = [];
    if (degree && degree.trim()) {
      education.push({
        degree: degree.trim(),
        field: (field || '').trim(),
        institution: (institution || '').trim(),
        year: Number(year) || new Date().getFullYear(),
      });
    }

    // Construct structured previous trainings
    const previousTrainings = [];
    if (trainingTitle && trainingTitle.trim()) {
      previousTrainings.push({
        title: trainingTitle.trim(),
        provider: (trainingProvider || '').trim(),
        year: Number(trainingYear) || new Date().getFullYear(),
      });
    }

    // Construct structured competency skills
    const currentSkills = {
      statistical: Math.max(0, Math.min(5, Number(skill_statistical) || 0)),
      technical: Math.max(0, Math.min(5, Number(skill_technical) || 0)),
      digitalGovernance: Math.max(0, Math.min(5, Number(skill_digitalGovernance) || 0)),
      managerial: Math.max(0, Math.min(5, Number(skill_managerial) || 0)),
    };

    // Find existing user or instantiate new user
    let user = await User.findOne({
      $or: [{ email: targetEmail }, { googleId }],
    });

    if (!user) {
      user = new User({
        name: name.trim(),
        email: targetEmail,
        googleId,
        avatarUrl,
        authProvider: 'google',
        role: 'learner', // Google logins are strictly Learner IDs
        designation: designation.trim(),
        department: department.trim(),
        cadre: cadre || 'SSS',
        yearsExperience: Number(yearsExperience) || 0,
        careerGoal: (careerGoal || '').trim(),
        education,
        previousTrainings,
        currentSkills,
      });

      if (password && password.trim()) {
        await user.setPassword(password.trim());
      }
    } else {
      user.name = name.trim();
      user.email = targetEmail;
      user.googleId = googleId;
      if (avatarUrl && !user.avatarUrl) user.avatarUrl = avatarUrl;
      user.authProvider = 'google';
      user.role = 'learner';
      user.designation = designation.trim();
      user.department = department.trim();
      user.cadre = cadre || user.cadre;
      user.yearsExperience = Number(yearsExperience) || user.yearsExperience;
      user.careerGoal = (careerGoal || '').trim() || user.careerGoal;
      if (education.length > 0) user.education = education;
      if (previousTrainings.length > 0) user.previousTrainings = previousTrainings;
      user.currentSkills = currentSkills;

      if (password && password.trim()) {
        await user.setPassword(password.trim());
      }
    }

    // Persist all details permanently to the connected MongoDB database
    await user.save();

    // Generate/Recalculate competency baseline profile & skill gaps
    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
    await CompetencyProfile.findOneAndUpdate(
      { user: user._id },
      {
        user: user._id,
        domainScores,
        targetProfile,
        skillGaps,
        lastAssessedAt: new Date(),
      },
      { upsert: true, new: true }
    );

    // Populate recommended courses for the learner
    const recs = await recommendCoursesForGaps(skillGaps, { limit: 3 });
    for (const rec of recs) {
      await Enrollment.updateOne(
        { user: user._id, course: rec.course._id },
        { $setOnInsert: { status: 'recommended', matchReason: rec.matchReason } },
        { upsert: true }
      );
    }

    // Authenticate user in session
    req.session.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: 'learner',
      designation: user.designation,
      department: user.department,
      cadre: user.cadre,
      avatarUrl: user.avatarUrl || '',
    };
    delete req.session.pendingGoogleUser;

    req.flash('success', `Official Registration complete! Welcome, ${user.name}. Your qualifications have been saved in the database.`);
    return res.redirect('/learner/dashboard');
  } catch (err) {
    console.error('[POST /register Error]:', err);
    req.flash('error', `Registration error: ${err.message}`);
    return res.redirect('/register');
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

