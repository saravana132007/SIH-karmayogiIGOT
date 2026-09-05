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

module.exports = router;

