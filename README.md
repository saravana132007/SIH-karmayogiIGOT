# Skill Intelligence and Learning Platform — India's Official Statistical System (OSS)

An AI-enabled competency diagnostics and capacity building portal inspired by **[iGOT Karmayogi](https://www.igotkarmayogi.gov.in/)**, purpose-built for officials serving in India's **Official Statistical System (OSS)**, including the **Indian Statistical Service (ISS)**, **Subordinate Statistical Service (SSS)**, and **State Directorates of Economics & Statistics (DES)** under the Ministry of Statistics and Programme Implementation (MoSPI).

---

## Tech Stack & Architecture

- **Backend**: Node.js + Express (`app.js` as the entry point)
- **Database**: MongoDB with Mongoose (`mongodb://127.0.0.1:27017/ossi_skill_platform`)
- **Templating Engine**: EJS (`.ejs`) — zero `.html` files in `views/`
- **Frontend**: Plain CSS + Vanilla JS adhering to the iGOT Karmayogi design system:
  - Header: Dark Navy (`#1B2A4A`) with 24-spoke Ashoka Chakra emblem
  - Primary CTAs: Saffron / Orange (`#FF6B35`)
  - Accent / Badges: Gold (`#F4A300`) and Teal (`#0D9488`)
  - Background: Light Grey (`#F5F7FA`)
  - Typography: Google Font `Inter` with `IBM Plex Mono` for metric readouts
- **Dual Authentication**:
  - **Session-Cookie Auth** (`express-session` + `connect-flash`) for server-rendered page routes (`/login`, `/register`, `/learner/*`, `/admin/*`, `/catalog`, `/assessments`, `/generator`).
  - **JWT Bearer Auth** for client-side API requests (`/api/*`).

---

## Directory Structure

```
skill-platform/
├── server/
│   ├── app.js                       # Primary Express entry point
│   ├── config/
│   │   └── db.js                    # Mongoose database connection
│   ├── models/
│   │   ├── User.js                  # User schema with bcrypt password hashing
│   │   ├── Course.js                # Course schema (iGOT & NSSTA TPAC)
│   │   ├── Enrollment.js            # Enrollment schema with progress & completion
│   │   ├── CompetencyProfile.js     # Assessed vs target scores & skill gaps
│   │   └── Assessment.js            # Assessment & AssessmentAttempt schemas
│   ├── middleware/
│   │   ├── auth.js                  # JWT bearer token verification
│   │   └── sessionAuth.js           # Session-cookie guards (requireLogin, requireAdmin)
│   ├── routes/
│   │   ├── api/                     # JSON REST endpoints (JWT auth)
│   │   │   ├── auth.js              # /api/auth (register, login, me)
│   │   │   ├── competency.js        # /api/competency (reassess, profile)
│   │   │   ├── courses.js           # /api/courses (catalog, enroll, progress, sync stub)
│   │   │   ├── assessments.js       # /api/assessments (MCQs, attempts, AI assistant)
│   │   │   └── dashboard.js         # /api/dashboard (learner & admin workforce stats)
│   │   └── pages/                   # Server-rendered EJS routes (Session auth)
│   │       ├── auth.js              # /login, /register, /logout
│   │       ├── learner.js           # /learner/dashboard, /learner/profile, /learner/enroll, /learner/complete
│   │       ├── admin.js             # /admin/dashboard (predictive alerts & workforce stats)
│   │       ├── catalog.js           # /catalog (filter by domain & provider)
│   │       ├── assessments.js       # /assessments, /assessments/:id/attempt
│   │       └── generator.js         # /generator (AI question generator)
│   ├── utils/
│   │   ├── skillGapEngine.js        # Ordered regex bands & gap analysis
│   │   ├── recommendationEngine.js  # Course-to-gap scoring (+3 domain, +1 level)
│   │   ├── aiAssessmentGenerator.js # Sentence parsing, keyword & distractor MCQ generator
│   │   └── virtualAssistant.js     # Rule-based FAQ & contextual gap advisor
│   └── seed/
│       └── seed.js                  # Database seeder (10 courses, 3 users, enrollments, assessment)
├── views/                           # 100% EJS Templates
│   ├── partials/
│   │   ├── head.ejs                 # Fonts, CSS links, meta tags
│   │   ├── navbar.ejs               # Navy header, Ashoka SVG, user role chip
│   │   ├── sidebar.ejs              # 240px white sidebar, active indicators
│   │   ├── footer.ejs               # Tricolor strip, MoSPI & NIC attribution
│   │   └── flash.ejs                # Success and error alert banners
│   ├── home.ejs                     # Public landing page with navy hero & feature cards
│   ├── auth/
│   │   ├── login.ejs                # 420px card, Ashoka emblem, demo credentials box
│   │   └── register.ejs             # Registration form with designation & cadre
│   ├── learner/
│   │   ├── dashboard.ejs            # Competency bars, saffron markers, gaps, courses, AI chat
│   │   └── profile.ejs              # Self-reported 0-5 sliders & career aspirations
│   ├── admin/
│   │   └── dashboard.ejs            # Predictive alerts (>40%), workforce bars, emerging skills
│   ├── catalog.ejs                  # 3-column course grid with domain & provider filters
│   ├── assessments.ejs              # Diagnostic assessments list
│   ├── assessments/
│   │   ├── attempt.ejs              # 4-option radio quiz runner
│   │   └── result.ejs               # Scoring banner, per-question green/red review
│   ├── generator.ejs                # Form to generate MCQs from source documents
│   ├── 404.ejs                      # Custom 404 page
│   └── error.ejs                    # Custom 500 error page
├── public/
│   ├── css/style.css                # iGOT Karmayogi design system stylesheet
│   └── js/
│       ├── api.js                   # Client-side API fetch client
│       └── nav.js                   # Navigation & alert auto-dismiss helpers
├── app.js                           # Root entry point wrapper
├── package.json                     # Root dependencies & npm scripts
└── .env                             # Environment configuration
```

---

## Quick Start Guide

### 1. Prerequisites
- **Node.js**: v18 or later
- **MongoDB**: Running locally at `mongodb://127.0.0.1:27017` (or via MongoDB Compass)

### 2. Environment Configuration
Verify that `.env` in the root (and `server/.env`) contains:
```env
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/ossi_skill_platform
JWT_SECRET=supersecretjwtkey_change_in_production
SESSION_SECRET=igot-karmayogi-session-secret-998877
NODE_ENV=development
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Seed the Database
Populates 10 courses across all 4 domains, 3 pre-configured users with competency profiles, initial course recommendations, and a sample diagnostic assessment:
```bash
npm run seed
```

### 5. Launch the Platform
```bash
npm start
```
Open your browser to: **[http://localhost:4000](http://localhost:4000)**

---

## Pre-seeded Demo Credentials

| Role | Official Email | Password | Designation | Initial Recommended Courses |
|---|---|---|---|---|
| **Admin** | `admin@ossi.gov.in` | `admin123` | Deputy Director General, NSSTA | — (Full Admin Access) |
| **Learner A** | `learner@ossi.gov.in` | `learner123` | Deputy Director, NSSO | 8 Courses |
| **Learner B** | `ravi@ossi.gov.in` | `learner123` | Investigator, Field Operations Division | 8 Courses |

> **Tip**: On the `/login` page, you can click on the quick demo credential chips to auto-populate the email and password fields.

---

## Key Platform Features

### 1. Role-Based Target Competency Profiles
In `server/utils/skillGapEngine.js`, target competency baselines (0–5 scale) are calibrated using ordered regular expressions:
1. `investigator|field officer|enumerator` -> `{ statistical:3, technical:3, digitalGovernance:3, managerial:1 }`
2. `deputy director general|joint secretary|\bdg\b` -> `{ statistical:4, technical:3, digitalGovernance:4, managerial:5 }`
3. `deputy director|assistant director|jso|sso` -> `{ statistical:4, technical:4, digitalGovernance:3, managerial:3 }`
4. `director` -> `{ statistical:4, technical:3, digitalGovernance:4, managerial:5 }`
*Default fallback*: `{ statistical:3, technical:3, digitalGovernance:3, managerial:2 }`

### 2. Intelligent Recommendation Engine
In `server/utils/recommendationEngine.js`, courses from **iGOT Karmayogi** and **NSSTA TPAC** are matched against open skill gaps:
- Gap > 2.0 -> Level `foundation`
- Gap > 1.0 -> Level `intermediate`
- Gap ≤ 1.0 -> Level `advanced`
- Scored with +3 points for matching the open gap domain, +1 point for matching recommended level.

### 3. Adaptive Learning Loops
When an official completes a course (`POST /learner/complete/:enrollmentId`):
1. All completed enrollments for the user are queried.
2. For each completed course, that domain score is nudged by **+0.25** (capped at 5.0).
3. `analyzeSkillGaps()` re-evaluates the profile against target levels.
4. The updated scores and resolved gaps are persisted to `CompetencyProfile`.

### 4. Admin Workforce Intelligence & Predictive Alerts
- Displays total registered civil servants, profiles evaluated, and active alerts.
- **Predictive Alerts**: Automatically flags any competency domain where **>40%** of officials have an open skill gap with urgent cadre-level training advisories.
- **Training Effectiveness Table**: Real-time enrolment tracking and completion percentages per course.

### 5. AI Assessment Generator (`/generator`)
- Instructors paste text from circulars, survey manuals, or training transcripts.
- Sentence-level semantic parsing extracts key phrases and creates 4-option multiple-choice questions with plausible distractors and explanations.
- Validates the assessment schema and saves it directly to MongoDB.

---

## Tier-2 LLM Upgrade Path

The platform is designed with a two-tier architecture:
- **Tier 1 (Implemented & Self-Contained)**: Fast, deterministic heuristic generation and FAQ matching requiring zero external API keys.
- **Tier 2 (Documented Upgrade)**: To activate full generative LLM capabilities:

### `server/utils/aiAssessmentGenerator.js`:
Set `LLM_API_KEY` in `.env`. Replace or wrap `generateQuestions()` with an Anthropic Messages API or Gemini 1.5 Flash call:
```javascript
const response = await anthropic.messages.create({
  model: "claude-3-5-sonnet-20241022",
  max_tokens: 1500,
  messages: [{
    role: "user",
    content: `Generate ${count} MCQs with 4 options, correctIndex, and explanation from this text:\n\n${sourceText}`
  }]
});
```

### `server/utils/virtualAssistant.js`:
Set `LLM_API_KEY` in `.env`. When rule-based FAQ patterns don't match with high confidence, route the user's question, along with their `context.topGap` and `context.completedCourses`, to an LLM completion endpoint for personalized career mentoring.

---

## MongoDB Compass Verification

1. Open **MongoDB Compass** and connect to: `mongodb://127.0.0.1:27017`
2. Open database **`ossi_skill_platform`**.
3. View collections:
   - `users`: User profiles with hashed credentials and designations.
   - `courses`: 10 pre-seeded accredited courses across all 4 domains.
   - `competencyprofiles`: Domain scores (0–5) and calculated skill gaps.
   - `enrollments`: Course enrollments, match reasons, progress %, and completion records.
   - `assessments`: Diagnostic MCQ assessments with answer keys.
   - `assessmentattempts`: Historical quiz attempt records with score calculations.

---

## License & Attribution

Designed and developed in accordance with the Guidelines for Indian Government Websites (GIGW) for the Ministry of Statistics & Programme Implementation (MoSPI), Government of India. Aligned with Mission Karmayogi (National Programme for Civil Services Capacity Building).
