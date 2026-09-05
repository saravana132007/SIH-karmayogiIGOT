const path = require('path');
// Load environment variables from server/.env or root .env
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const cookieParser = require('cookie-parser');
const methodOverride = require('method-override');
const cors = require('cors');
const connectDB = require('./config/db');

// API Routes
const apiAuth = require('./routes/api/auth');
const apiCompetency = require('./routes/api/competency');
const apiCourses = require('./routes/api/courses');
const apiAssessments = require('./routes/api/assessments');
const apiDashboard = require('./routes/api/dashboard');
const apiChat = require('./routes/api/chat');

// Page Routes (Session-Cookie Auth)
const pageAuth = require('./routes/pages/auth');
const pageLearner = require('./routes/pages/learner');
const pageAdmin = require('./routes/pages/admin');
const pageCatalog = require('./routes/pages/catalog');
const pageAssessments = require('./routes/pages/assessments');
const pageGenerator = require('./routes/pages/generator');
const pageStatic = require('./routes/pages/static');

const app = express();

// Production: Trust proxy and enforce HTTPS behind reverse proxies like Render
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    if (req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') {
      return res.redirect('https://' + req.headers.host + req.url);
    }
    next();
  });
}

// Global Core Middleware
app.use(cors());
app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(methodOverride('_method'));

// Session Configuration (12-hour expiration, secure in production)
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'igot-karmayogi-session-secret-998877',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 12 * 60 * 60 * 1000, // 12 hours
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    },
  })
);

// Flash Messages
app.use(flash());

// Global template variables (Available across all EJS views)
app.use((req, res, next) => {
  res.locals.currentUser = req.session ? req.session.user : null;
  res.locals.flashSuccess = req.flash('success');
  res.locals.flashError = req.flash('error');
  res.locals.success = res.locals.flashSuccess;
  res.locals.error = res.locals.flashError;
  res.locals.currentPath = req.path;
  next();
});

// View Engine Setup (EJS)
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));

// Serve Static Assets
app.use(express.static(path.join(__dirname, '../public')));
app.use('/public', express.static(path.join(__dirname, '../public')));

// Health check endpoints (Public, required for Render health monitoring and wake-banner)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    time: new Date().toISOString(),
    env: process.env.NODE_ENV || 'development',
  });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Public Landing Page
app.get('/', (req, res) => {
  res.render('home', {
    pageTitle: "Skill Intelligence and Learning Platform — India's Official Statistical System",
  });
});

// Mount Page Routes
app.use('/', pageAuth);
app.use('/learner', pageLearner);
app.use('/admin', pageAdmin);
app.use('/', pageCatalog);
app.use('/', pageAssessments);
app.use('/', pageGenerator);
app.use('/', pageStatic);

// Mount API Routes (JWT Auth)
app.use('/api/auth', apiAuth);
app.use('/api/competency', apiCompetency);
app.use('/api/courses', apiCourses);
app.use('/api/assessments', apiAssessments);
app.use('/api/dashboard', apiDashboard);
app.use('/api/chat', apiChat);

// 404 Handler
app.use((req, res) => {
  res.status(404).render('404', {
    pageTitle: 'Page Not Found — iGOT Karmayogi',
  });
});

// Error Handler
app.use((err, req, res, next) => {
  console.error('[Unhandled Error]:', err);
  res.status(500).render('error', {
    pageTitle: 'System Error — iGOT Karmayogi',
    message: err.message || 'An unexpected internal error occurred.',
    error: process.env.NODE_ENV === 'production' ? {} : err,
  });
});

// Keep-alive self-ping for free tier Render hosting (prevents 15-min idle sleep)
if (process.env.NODE_ENV === 'production' && process.env.RENDER_EXTERNAL_HOSTNAME) {
  const https = require('https');
  setInterval(() => {
    https.get(`https://${process.env.RENDER_EXTERNAL_HOSTNAME}/health`, (res) => {
      console.log('[keepalive] ping', res.statusCode);
    }).on('error', () => {});
  }, 14 * 60 * 1000); // every 14 minutes
}

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('[app] SIGTERM received, shutting down gracefully...');
  const mongoose = require('mongoose');
  mongoose.connection.close(false, () => {
    console.log('[app] MongoDB connection closed.');
    process.exit(0);
  });
});

const PORT = process.env.PORT || 4000;

async function startServer() {
  // Strict AI system requirement: Anthropic Claude API key is mandatory
  if (!process.env.LLM_API_KEY) {
    console.error('\n❌ FATAL STARTUP ERROR: LLM_API_KEY is required. Set it in .env before starting the server.\n');
    throw new Error('LLM_API_KEY is required. Set it in .env before starting the server.');
  }

  try {
    await connectDB();
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`[app] OSSI Skill Platform running at http://localhost:${PORT}`);
      console.log(`\n===============================================================`);
      console.log(`🏛️  iGOT Karmayogi Skill Platform (OSS) Active on port ${PORT}`);
      console.log(`📄 View Engine: EJS (views/)`);
      console.log(`📁 Static Assets: public/`);
      console.log(`===============================================================\n`);
    });
    return server;
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
module.exports.startServer = startServer;
