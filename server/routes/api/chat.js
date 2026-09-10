const express = require('express');
const rateLimit = require('express-rate-limit');
const User = require('../../models/User');
const CompetencyProfile = require('../../models/CompetencyProfile');
const Enrollment = require('../../models/Enrollment');
const { AssessmentAttempt } = require('../../models/Assessment');
const { requireLogin } = require('../../middleware/sessionAuth');
const { respond } = require('../../utils/virtualAssistant');

const router = express.Router();

// Rate limiter: 20 requests per user per minute
const chatRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  keyGenerator: (req) => req.session?.user?.id || req.ip,
  validate: { keyGeneratorIpFallback: false },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests. Please wait a moment before trying again.',
    });
  },
});

// POST /api/chat - conversational AI assistant with multi-turn session memory
router.post('/', chatRateLimiter, async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const sessionUser = req.session?.user;
    const userId = sessionUser?.id || null;

    let userDoc = null;
    let profileDoc = null;
    let enrollments = [];
    let attempts = [];

    if (userId) {
      [userDoc, profileDoc, enrollments, attempts] = await Promise.all([
        User.findById(userId),
        CompetencyProfile.findOne({ user: userId }),
        Enrollment.find({ user: userId }).populate('course'),
        AssessmentAttempt.find({ user: userId })
          .populate('assessment', 'title')
          .sort({ takenAt: -1 })
          .limit(3),
      ]);
    }

    const context = {
      isGuest: !userId,
      user: {
        name: userDoc?.name || sessionUser?.name || 'Official',
        designation: userDoc?.designation || sessionUser?.designation || 'Statistical Officer',
        department: userDoc?.department || sessionUser?.department || 'Official Statistical System',
        cadre: userDoc?.cadre || sessionUser?.cadre || 'Other',
        yearsExperience: userDoc?.yearsExperience || 0,
        careerGoal: userDoc?.careerGoal || '',
      },
      profile: {
        domainScores: profileDoc?.domainScores || { statistical: 0, technical: 0, digitalGovernance: 0, managerial: 0 },
        targetProfile: profileDoc?.targetProfile || { statistical: 3, technical: 3, digitalGovernance: 3, managerial: 2 },
        skillGaps: profileDoc?.skillGaps || [],
      },
      enrollments: {
        recommended: enrollments.filter((e) => e.status === 'recommended'),
        inProgress: enrollments.filter((e) => e.status === 'in-progress'),
        completed: enrollments.filter((e) => e.status === 'completed'),
      },
      recentAttempts: attempts.map((a) => ({
        assessmentTitle: a.assessment?.title || 'Diagnostic Evaluation',
        score: a.score,
        takenAt: a.takenAt,
      })),
    };

    // 2. Initialize or fetch session chat history (last 10 turns)
    if (req.session) {
      if (!Array.isArray(req.session.chatHistory)) {
        req.session.chatHistory = [];
      }
    }
    const history = req.session?.chatHistory || [];

    // 3. Call Karmayogi Saathi assistant
    const { reply, intent } = await respond(
      message.trim(),
      context,
      history,
      userId
    );

    // 4. Update session chat history
    if (req.session) {
      req.session.chatHistory.push({ role: 'user', content: message.trim() });
      req.session.chatHistory.push({ role: 'assistant', content: reply });

      // Keep only last 10 messages (5 turns) in session
      if (req.session.chatHistory.length > 10) {
        req.session.chatHistory = req.session.chatHistory.slice(-10);
      }
    }

    res.json({
      reply,
      intent,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    });
  } catch (err) {
    console.error('[Chat API Error]:', err);
    res.status(500).json({
      reply: "I'm having a little trouble right now. Please try again in a moment, or check your dashboard for course recommendations.",
      error: err.message,
    });
  }
});

// POST /api/chat/clear - reset session conversation memory
router.post('/clear', (req, res) => {
  if (req.session) {
    req.session.chatHistory = [];
  }
  res.json({ success: true, message: 'Conversation memory cleared.' });
});

module.exports = router;
