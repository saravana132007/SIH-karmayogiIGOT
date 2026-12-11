# Skill Intelligence and Learning Platform (OSS)

### AI-Assisted Competency Assessment and Learning Recommendation System

An intelligent learning and skill development platform designed for India's Official Statistical System (OSS).

The platform aims to identify employee competency gaps, recommend relevant learning courses, generate assessments from learning materials, and monitor learning progress.

Developed as a Smart India Hackathon (SIH) project, inspired by the iGOT Karmayogi learning ecosystem.

---

##  Project Overview

The Skill Intelligence and Learning Platform helps employees identify their existing skill levels and understand which competencies they need to improve.

Based on competency assessments and role-based requirements, the platform identifies skill gaps and recommends suitable learning courses.

It also provides assessment generation, learner dashboards, and administrative insights to support continuous learning and professional development.

##  Key Features

### 1. Competency Gap Analysis
- Evaluates employee competencies across multiple domains.
- Identifies differences between current and target skill levels.
- Uses role-based competency profiles.
- <img width="1916" height="873" alt="image" src="https://github.com/user-attachments/assets/517f3034-d08e-4a94-b864-ccd82a5a772a" />


### 2. Intelligent Course Recommendations
- Recommends courses based on identified skill gaps.
- Categorizes recommendations by learning level.
- Matches courses with relevant competency domains.
- <img width="1918" height="871" alt="image" src="https://github.com/user-attachments/assets/37089bf0-e0d9-4deb-9fa9-a97c0c526b6d" />


### 3. AI-Assisted Assessment Generator
- Generates multiple-choice questions from supplied learning materials.
- Provides four answer options and explanations.
- Validates generated questions before saving assessments.
- <img width="1912" height="876" alt="image" src="https://github.com/user-attachments/assets/ac39dd2b-8d6c-4fac-99fd-6e9f364180fe" />


### 4. Learner Dashboard
- Displays competency scores and identified skill gaps.
- Shows recommended courses.
- Tracks course enrolment and learning progress.

### 5. Admin Dashboard
- Displays workforce competency statistics.
- Highlights areas with significant skill gaps.
- Provides training and course completion insights.
- <img width="1918" height="876" alt="image" src="https://github.com/user-attachments/assets/267e43aa-df29-4c82-9af4-fea23726f70d" />


### 6. User Authentication
- Supports learner and administrator roles.
- Uses session-based authentication for website pages.
- Uses JWT authentication for API requests.

##  Technology Stack

| Category | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Templating | EJS |
| Backend | Node.js, Express.js |
| Database | MongoDB |
| ODM | Mongoose |
| Authentication | Express Session, JWT |
| Password Security | bcryptjs |
| AI Integration | Anthropic Claude API |
| Development Tools | VS Code, Git, GitHub |

##  System Architecture

The application follows a client-server architecture.

```text
       User Interface
              |
       EJS / HTML / CSS
              |
       Node.js + Express
              |
       -----------------
       |               |
   REST APIs       Page Routes
       |               |
       JWT          Sessions
       |               |
       -----------------
              |
       Business Logic
              |
       -----------------
       |               |
  Skill Gap       Recommendation
   Engine             Engine
       |               |
       -----------------
              |
           MongoDB
              |
       AI Integration
       (Claude API)
```

##  Project Structure

```text
SIH-karmayogiIGOT/
│
├── public/
│   ├── css/
│   └── js/
│
├── server/
│   ├── config/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   │   ├── api/
│   │   └── pages/
│   ├── seed/
│   └── utils/
│
├── views/
│   ├── admin/
│   ├── auth/
│   ├── learner/
│   └── partials/
│
├── .env.example
├── .gitignore
├── app.js
├── package.json
├── render.yaml
└── README.md
```

##  Installation and Setup

Follow these steps to run the project locally.

### Prerequisites

- Node.js (version 18 or later)
- MongoDB
- Git
- Anthropic API key for the AI-powered features and application startup

### 1. Clone the Repository

```bash
git clone https://github.com/saravana132007/SIH-karmayogiIGOT.git
```

### 2. Navigate to the Project Directory

```bash
cd SIH-karmayogiIGOT
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory using `.env.example` as a reference.

Configure the following variables:

```env
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/ossi_skill_platform

JWT_SECRET=your_own_random_secret
SESSION_SECRET=your_own_random_secret

LLM_API_KEY=your_anthropic_api_key

NODE_ENV=development
```

Keep your actual `.env` file private. Never upload API keys or passwords to GitHub.

### 5. Start MongoDB

Make sure your MongoDB server is running.

### 6. Seed the Database

```bash
npm run seed
```

This command inserts sample courses, learner accounts, competency profiles, recommendations, and assessments.

**Note:** The seed script is intended for demo data. Do not force reseeding on a database containing data you want to preserve.

### 7. Start the Application

```bash
npm start
```

Open your browser and visit:

http://localhost:4000

##  Database Collections

The application uses MongoDB to manage:

- Users
- Courses
- Competency Profiles
- Enrollments
- Assessments
- Assessment Attempts

##  AI Integration

The platform integrates Anthropic Claude for AI-assisted assessment generation.

The assessment generator processes supplied learning content and generates structured multiple-choice questions with answer options, correct answers, difficulty levels, and explanations.

An API key is required to start the application.

##  Future Enhancements

- Direct integration with the iGOT Karmayogi platform, subject to API access.
- Advanced competency analytics.
- Improved personalized learning recommendations.
- Enhanced AI-powered learning assistance.
- Additional assessment and reporting capabilities.

##  Project Objective

To create a technology-driven learning platform that helps identify competency gaps, recommend relevant learning opportunities, and support continuous skill development across India's Official Statistical System.

##  Development

Developed as a Smart India Hackathon project.

**Repository:**  
https://github.com/saravana132007/SIH-karmayogiIGOT

---

**Disclaimer:** This is an independent student-developed project inspired by the iGOT Karmayogi ecosystem. It is not an official Government of India or MoSPI application.
