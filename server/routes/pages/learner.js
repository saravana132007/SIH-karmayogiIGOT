const express = require('express');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const { requireLogin } = require('../../middleware/sessionAuth');
const { analyzeSkillGaps } = require('../../utils/skillGapEngine');
const { recommendCoursesForGaps, labelFor } = require('../../utils/recommendationEngine');
const { generateLearningPathNarrative, generateDiagnosticInterview } = require('../../utils/aiAdvisory');

const router = express.Router();

// GET /learner/dashboard
router.get('/dashboard', requireLogin, async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    if (!user) {
      req.session.destroy();
      return res.redirect('/login');
    }

    let profile = await CompetencyProfile.findOne({ user: user._id });
    if (!profile) {
      const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
      profile = await CompetencyProfile.create({
        user: user._id,
        domainScores,
        targetProfile,
        skillGaps,
      });
    }

    const enrollments = await Enrollment.find({ user: user._id })
      .populate('course')
      .sort({ updatedAt: -1 });

    const learningHours = enrollments
      .filter((e) => e.status === 'completed')
      .reduce((sum, e) => sum + (e.course?.durationHours || 0), 0);

    const recommended = enrollments.filter((e) => e.status === 'recommended');
    const inProgress = enrollments.filter((e) => e.status === 'in-progress' || e.status === 'enrolled');
    const completed = enrollments.filter((e) => e.status === 'completed');

    const formattedGaps = (profile.skillGaps || []).map((g) => ({
      domain: g.domain,
      label: labelFor(g.domain),
      currentLevel: g.currentLevel,
      targetLevel: g.targetLevel,
      gap: g.gap,
      priority: g.priority,
    }));

    // Personalised Learning Path Narrator (Cached in session for 60 minutes)
    const gapsHash = JSON.stringify(formattedGaps);
    const cachedNarrative = req.session.learningPathNarrative;
    let narrative = cachedNarrative?.text || null;

    if (
      !cachedNarrative ||
      !cachedNarrative.generatedAt ||
      Date.now() - cachedNarrative.generatedAt > 60 * 60 * 1000 ||
      cachedNarrative.gapsHash !== gapsHash
    ) {
      try {
        const freshNarrative = await generateLearningPathNarrative({
          user,
          skillGaps: formattedGaps,
          recommendedCourses: recommended,
          userId: user._id,
        });
        if (freshNarrative) {
          req.session.learningPathNarrative = {
            text: freshNarrative,
            generatedAt: Date.now(),
            gapsHash,
          };
          narrative = freshNarrative;
        }
      } catch (e) {
        // Graceful silent fallback
      }
    }

    res.render('learner/dashboard', {
      pageTitle: 'Learner Dashboard — iGOT Karmayogi',
      user: user.toSafeJSON(),
      domainScores: profile.domainScores || {},
      targetProfile: profile.targetProfile || {},
      skillGaps: formattedGaps,
      lastAssessedAt: profile.lastAssessedAt ? new Date(profile.lastAssessedAt).toLocaleDateString('en-IN') : 'Recently',
      recommended,
      inProgress,
      completed,
      learningHours,
      openGapsCount: formattedGaps.length,
      inProgressCount: inProgress.length,
      completedCount: completed.length,
      learningPathNarrative: narrative,
    });
  } catch (err) {
    console.error('Learner Dashboard error:', err);
    res.status(500).render('error', {
      pageTitle: 'Dashboard Error',
      message: 'Unable to load learner dashboard.',
      error: err,
    });
  }
});

// GET /learner/assess - dynamic 8-question AI competency assessment interview
router.get('/assess', requireLogin, async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    if (!user) return res.redirect('/login');

    if (!req.session.interviewQuestions || req.query.fresh === 'true') {
      const questions = await generateDiagnosticInterview({
        user,
        userId: user._id,
      });
      req.session.interviewQuestions = questions;
    }

    res.render('learner/assess', {
      pageTitle: 'AI Competency Diagnostic Interview — iGOT Karmayogi',
      user: user.toSafeJSON(),
      questions: req.session.interviewQuestions,
      labelFor,
    });
  } catch (err) {
    console.error('[AI Competency Interview Error]:', err);
    res.status(503).render('error', {
      pageTitle: 'AI Diagnostic Unavailable',
      message: 'The AI Competency Diagnostic Interview is temporarily unavailable. Please verify LLM_API_KEY in .env and try again.',
      error: err,
    });
  }
});

// GET /learner/profile
router.get('/profile', requireLogin, async (req, res) => {
  try {
    const user = await User.findById(req.session.user.id);
    if (!user) return res.redirect('/login');

    res.render('learner/profile', {
      pageTitle: 'My Career Profile — iGOT Karmayogi',
      user: user.toSafeJSON(),
    });
  } catch (err) {
    req.flash('error', `Error loading profile: ${err.message}`);
    res.redirect('/learner/dashboard');
  }
});

// POST /learner/profile - update career profile & self-reported skills
router.post('/profile', requireLogin, async (req, res) => {
  try {
    const {
      designation,
      department,
      cadre,
      yearsExperience,
      careerGoal,
      degree,
      field,
      institution,
      year,
      skill_statistical,
      skill_technical,
      skill_digitalGovernance,
      skill_managerial,
    } = req.body;

    const currentSkills = {
      statistical: Math.max(0, Math.min(5, Number(skill_statistical) || 0)),
      technical: Math.max(0, Math.min(5, Number(skill_technical) || 0)),
      digitalGovernance: Math.max(0, Math.min(5, Number(skill_digitalGovernance) || 0)),
      managerial: Math.max(0, Math.min(5, Number(skill_managerial) || 0)),
    };

    const updateDoc = {
      designation: designation?.trim(),
      department: department?.trim(),
      cadre: cadre || 'Other',
      yearsExperience: Number(yearsExperience) || 0,
      careerGoal: careerGoal?.trim() || '',
      currentSkills,
    };

    if (degree && degree.trim()) {
      updateDoc.education = [{
        degree: degree.trim(),
        field: (field || '').trim(),
        institution: (institution || '').trim(),
        year: Number(year) || new Date().getFullYear(),
      }];
    }

    const user = await User.findByIdAndUpdate(
      req.session.user.id,
      updateDoc,
      { new: true }
    );

    // Update session
    req.session.user.designation = user.designation;
    req.session.user.department = user.department;
    req.session.user.cadre = user.cadre;

    // Recalculate competency profile and skill gaps
    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
    await CompetencyProfile.findOneAndUpdate(
      { user: user._id },
      { domainScores, targetProfile, skillGaps, lastAssessedAt: new Date() },
      { upsert: true }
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

    req.flash('success', 'Your career profile and competency baseline have been updated.');
    res.redirect('/learner/dashboard');
  } catch (err) {
    req.flash('error', `Update failed: ${err.message}`);
    res.redirect('/learner/profile');
  }
});

// POST /learner/enroll/:courseId - enroll in course
router.post('/enroll/:courseId', requireLogin, async (req, res) => {
  try {
    const course = await Course.findById(req.params.courseId);
    if (!course) {
      req.flash('error', 'Course not found.');
      return res.redirect('/catalog');
    }

    let enrollment = await Enrollment.findOne({ user: req.session.user.id, course: course._id });
    if (enrollment) {
      enrollment.status = 'in-progress';
      if (!enrollment.enrolledAt) enrollment.enrolledAt = new Date();
      await enrollment.save();
    } else {
      enrollment = await Enrollment.create({
        user: req.session.user.id,
        course: course._id,
        status: 'in-progress',
        progressPercent: 0,
        enrolledAt: new Date(),
      });
    }

    req.flash('success', `Enrolled in "${course.title}". Start learning below.`);
    res.redirect('/learner/dashboard');
  } catch (err) {
    req.flash('error', `Enrollment failed: ${err.message}`);
    res.redirect('/learner/dashboard');
  }
});

// POST /learner/complete/:enrollmentId - adaptive learning mark course complete
router.post('/complete/:enrollmentId', requireLogin, async (req, res) => {
  try {
    const enrollment = await Enrollment.findOne({
      _id: req.params.enrollmentId,
      user: req.session.user.id,
    }).populate('course');

    if (!enrollment) {
      req.flash('error', 'Enrollment record not found.');
      return res.redirect('/learner/dashboard');
    }

    enrollment.status = 'completed';
    enrollment.progressPercent = 100;
    enrollment.completedAt = new Date();
    if (!enrollment.certificateId) {
      const hex = enrollment.course._id.toString().slice(-6).toUpperCase();
      enrollment.certificateId = `IGOT-CBP-${hex}-${Math.floor(1000 + Math.random() * 9000)}`;
    }
    await enrollment.save();

    // ADAPTIVE LEARNING:
    // Query all completed Enrollments for the user. For each completed course,
    // nudge that domain score +0.25 (cap at 5). Re-run analyzeSkillGaps() with the
    // adjusted scores. Persist to CompetencyProfile.
    const user = await User.findById(req.session.user.id);
    const completedList = await Enrollment.find({ user: user._id, status: 'completed' }).populate('course');
    
    const domainBumps = { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 };
    for (const item of completedList) {
      if (item.course?.domain) {
        domainBumps[item.course.domain] = (domainBumps[item.course.domain] || 0) + 0.25;
      }
    }

    const currentSkills = user.currentSkills ? user.currentSkills.toObject() : {};
    const adjustedSkills = { ...currentSkills };
    for (const d of Object.keys(domainBumps)) {
      adjustedSkills[d] = Math.min(5, (adjustedSkills[d] || 0) + domainBumps[d]);
    }

    user.currentSkills = adjustedSkills;
    await user.save();

    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps({
      designation: user.designation,
      currentSkills: adjustedSkills,
    });

    await CompetencyProfile.findOneAndUpdate(
      { user: user._id },
      { domainScores, targetProfile, skillGaps, lastAssessedAt: new Date() },
      { upsert: true }
    );

    req.flash('success', `Course completed! Competency in ${labelFor(enrollment.course.domain)} bumped by +0.25.`);
    res.redirect('/learner/dashboard');
  } catch (err) {
    req.flash('error', `Error completing course: ${err.message}`);
    res.redirect('/learner/dashboard');
  }
});

module.exports = router;

