const express = require('express');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const User = require('../models/User');
const CompetencyProfile = require('../models/CompetencyProfile');
const { requireAuth, requireRole, optionalAuth } = require('../middleware/auth');
const { analyzeSkillGaps } = require('../utils/skillGapEngine');

const router = express.Router();

// Helper: bump competency when a course is completed
async function handleCourseCompletion(userId, course) {
  try {
    const user = await User.findById(userId);
    if (!user || !course) return;

    const currentSkills = user.currentSkills ? user.currentSkills.toObject() : {};
    const domain = course.domain || 'statistical';
    currentSkills[domain] = Math.min(5.0, (currentSkills[domain] || 2.5) + 0.25);

    // Persist updated skill in user
    await User.findByIdAndUpdate(userId, { currentSkills });

    // Recalculate gaps
    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps({
      designation: user.designation,
      currentSkills,
    });

    await CompetencyProfile.findOneAndUpdate(
      { user: userId },
      { domainScores, targetProfile, skillGaps, lastAssessedAt: new Date() },
      { upsert: true }
    );
  } catch (err) {
    console.error('Error updating competency on course completion:', err);
  }
}

// GET /api/courses - browse catalog (optional auth: guests can browse)
router.get('/', optionalAuth, async (req, res) => {
  const filter = {};
  if (req.query.domain) filter.domain = req.query.domain;
  const courses = await Course.find(filter).sort({ createdAt: -1 });
  res.json(courses);
});

// GET /api/courses/my/enrollments
router.get('/my/enrollments', requireAuth, async (req, res) => {
  const enrollments = await Enrollment.find({ user: req.user.id })
    .populate('course')
    .sort({ updatedAt: -1 });
  res.json(enrollments);
});

// GET /api/courses/:id - single course details
router.get('/:id', optionalAuth, async (req, res) => {
  const course = await Course.findById(req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });
  res.json(course);
});

// GET /api/courses/:id/enrollment - check user's enrollment
router.get('/:id/enrollment', requireAuth, async (req, res) => {
  const enrollment = await Enrollment.findOne({
    user: req.user.id,
    course: req.params.id,
  }).populate('course');
  res.json(enrollment || null);
});

// POST /api/courses - admin adds course
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const course = await Course.create(req.body);
  res.status(201).json(course);
});

// POST /api/courses/sync-igot - sync stub
router.post('/sync-igot', requireAuth, requireRole('admin'), async (req, res) => {
  res.json({ message: 'iGOT sync completed for accredited courses.' });
});

// POST /api/courses/:id/enroll - enroll current user in course
router.post('/:id/enroll', requireAuth, async (req, res) => {
  const course = await Course.findById(req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found' });

  // If already enrolled, return existing
  let enrollment = await Enrollment.findOne({ user: req.user.id, course: course._id });
  if (enrollment) {
    if (enrollment.status === 'recommended') {
      enrollment.status = 'in-progress';
      enrollment.enrolledAt = new Date();
      await enrollment.save();
    }
  } else {
    enrollment = await Enrollment.create({
      user: req.user.id,
      course: course._id,
      status: 'in-progress',
      progressPercent: 0,
      enrolledAt: new Date(),
    });
  }

  await enrollment.populate('course');
  res.json(enrollment);
});

// Helper function to update progress
async function applyProgress(userId, identifier, progressPercent) {
  if (typeof progressPercent !== 'number' || progressPercent < 0 || progressPercent > 100) {
    throw new Error('progressPercent must be a number between 0 and 100');
  }

  // Look up by enrollment _id OR by course _id
  let enrollment = await Enrollment.findOne({ _id: identifier, user: userId }).populate('course');
  if (!enrollment) {
    enrollment = await Enrollment.findOne({ course: identifier, user: userId }).populate('course');
  }
  if (!enrollment) {
    throw new Error('Enrollment not found for this course');
  }

  enrollment.progressPercent = progressPercent;
  if (progressPercent >= 100) {
    enrollment.status = 'completed';
    enrollment.completedAt = new Date();
    if (!enrollment.certificateId) {
      const hex = (enrollment.course?._id || identifier).toString().slice(-6).toUpperCase();
      enrollment.certificateId = `IGOT-CBP-${hex}-${Math.floor(1000 + Math.random() * 9000)}`;
    }
    await handleCourseCompletion(userId, enrollment.course);
  } else {
    enrollment.status = 'in-progress';
  }

  await enrollment.save();
  return enrollment;
}

// POST /api/courses/:id/progress - update progress by course ID
router.post('/:id/progress', requireAuth, async (req, res) => {
  try {
    const enrollment = await applyProgress(req.user.id, req.params.id, Number(req.body.progressPercent));
    res.json(enrollment);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/courses/enrollments/:id/progress - update progress by enrollment ID
router.patch('/enrollments/:id/progress', requireAuth, async (req, res) => {
  try {
    const enrollment = await applyProgress(req.user.id, req.params.id, Number(req.body.progressPercent));
    res.json(enrollment);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
