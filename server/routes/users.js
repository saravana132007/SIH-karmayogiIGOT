const express = require('express');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/users/me
router.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user.toSafeJSON());
});

// PUT /api/users/me - update career profile (education, trainings, self-reported skills)
router.put('/me', requireAuth, async (req, res) => {
  const allowed = [
    'name',
    'designation',
    'department',
    'cadre',
    'yearsExperience',
    'education',
    'previousTrainings',
    'currentSkills',
    'careerGoal',
  ];
  const updates = {};
  for (const key of allowed) {
    if (key in req.body) updates[key] = req.body[key];
  }

  const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true, runValidators: true });
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user.toSafeJSON());
});

// POST /api/users/:id/enroll - backward compatibility route
router.post('/:id/enroll', requireAuth, async (req, res) => {
  const courseId = req.body.courseId || req.params.id;
  if (!courseId) return res.status(400).json({ error: 'courseId is required' });

  const Course = require('../models/Course');
  const Enrollment = require('../models/Enrollment');
  const course = await Course.findById(courseId);
  if (!course) return res.status(404).json({ error: 'Course not found' });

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

module.exports = router;
