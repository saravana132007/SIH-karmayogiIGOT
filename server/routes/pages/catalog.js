const express = require('express');
const Course = require('../../models/Course');
const { labelFor } = require('../../utils/recommendationEngine');

const router = express.Router();

// GET /catalog
router.get('/catalog', async (req, res) => {
  try {
    const { domain, provider } = req.query;
    const filter = {};
    if (domain) filter.domain = domain;
    if (provider && provider !== 'all') {
      filter.provider = provider === 'igot' ? 'iGOT Karmayogi' : (provider === 'nssta' ? 'NSSTA TPAC' : provider);
    }

    const courses = await Course.find(filter).sort({ createdAt: -1 });

    res.render('catalog', {
      pageTitle: 'Course Catalog — iGOT Karmayogi',
      courses,
      selectedDomain: domain || '',
      selectedProvider: provider || 'all',
      labelFor,
    });
  } catch (err) {
    console.error('Catalog Error:', err);
    res.status(500).render('error', {
      pageTitle: 'Catalog Error',
      message: 'Failed to load course catalog.',
      error: err,
    });
  }
});

const { Assessment } = require('../../models/Assessment');

// GET /courses/:courseId/quiz - open course MCQ quiz directly
router.get('/courses/:courseId/quiz', async (req, res) => {
  try {
    const { courseId } = req.params;
    const course = await Course.findById(courseId);
    if (!course) {
      req.flash('error', 'Course not found.');
      return res.redirect('/catalog');
    }

    // Find assessment specifically linked to this course
    let assessment = await Assessment.findOne({ linkedCourse: course._id });
    if (!assessment) {
      assessment = await Assessment.findOne({ title: new RegExp(course.title, 'i') });
    }
    if (!assessment) {
      assessment = await Assessment.findOne({ domain: course.domain });
    }

    if (!assessment) {
      req.flash('error', `No diagnostic MCQ assessment currently configured for "${course.title}".`);
      return res.redirect('/catalog');
    }

    return res.redirect(`/assessments/${assessment._id}/attempt`);
  } catch (err) {
    console.error('[Course Quiz Route Error]:', err);
    req.flash('error', 'Unable to open course quiz.');
    res.redirect('/catalog');
  }
});

module.exports = router;

