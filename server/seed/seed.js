const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const mongoose = require('mongoose');
const User = require('../models/User');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const CompetencyProfile = require('../models/CompetencyProfile');
const { analyzeSkillGaps } = require('../utils/skillGapEngine');
const { recommendCoursesForGaps } = require('../utils/recommendationEngine');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ossi_skill_platform';

const COURSES = [
  {
    title: 'Foundations of Official Statistics',
    provider: 'NSSTA TPAC',
    domain: 'statistical',
    skillsCovered: ['sampling', 'survey design', 'estimation'],
    level: 'foundation',
    durationHours: 12,
    description: 'Core concepts of sample design, estimation, and survey methodology used across the OSS.',
    imageUrl: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Advanced Survey Sampling Techniques',
    provider: 'NSSTA TPAC',
    domain: 'statistical',
    skillsCovered: ['stratified sampling', 'variance estimation'],
    level: 'advanced',
    durationHours: 20,
    description: 'Design-based and model-based approaches for complex household and enterprise surveys.',
    imageUrl: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Data Analysis with R for Official Statistics',
    provider: 'iGOT Karmayogi',
    domain: 'technical',
    skillsCovered: ['R', 'data cleaning', 'visualization'],
    level: 'intermediate',
    durationHours: 15,
    description: 'Hands-on statistical computing for survey and administrative data using R.',
    imageUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Introduction to Data Science for Policy',
    provider: 'iGOT Karmayogi',
    domain: 'technical',
    skillsCovered: ['python', 'machine learning basics'],
    level: 'foundation',
    durationHours: 10,
    description: 'A gentle introduction to data science concepts applied to public policy questions.',
    imageUrl: 'https://images.unsplash.com/photo-1518186285589-2f7649de83e0?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'e-Office and Digital File Management',
    provider: 'iGOT Karmayogi',
    domain: 'digitalGovernance',
    skillsCovered: ['e-office', 'digital workflows'],
    level: 'foundation',
    durationHours: 4,
    description: 'Practical training on e-Office, digital signatures, and paperless file movement.',
    imageUrl: 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Cybersecurity Awareness for Government Officials',
    provider: 'iGOT Karmayogi',
    domain: 'digitalGovernance',
    skillsCovered: ['cybersecurity', 'data protection'],
    level: 'foundation',
    durationHours: 6,
    description: 'Essential practices for protecting sensitive government and citizen data.',
    imageUrl: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Open Data and API-based Dissemination',
    provider: 'iGOT Karmayogi',
    domain: 'digitalGovernance',
    skillsCovered: ['open data', 'APIs', 'data.gov.in'],
    level: 'intermediate',
    durationHours: 8,
    description: 'Publishing statistical outputs as open, machine-readable data via modern APIs.',
    imageUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Ethics and Integrity in Public Administration',
    provider: 'iGOT Karmayogi',
    domain: 'managerial',
    skillsCovered: ['ethics', 'governance', 'conduct rules'],
    level: 'foundation',
    durationHours: 5,
    description: 'Core values, conflict-of-interest principles, and ethical standards for civil servants.',
    imageUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Leadership in Modern Governance',
    provider: 'iGOT Karmayogi',
    domain: 'managerial',
    skillsCovered: ['leadership', 'team management', 'change management'],
    level: 'advanced',
    durationHours: 16,
    description: 'Transformational leadership, team motivation, and driving organizational change in government.',
    imageUrl: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Project Management Essentials',
    provider: 'iGOT Karmayogi',
    domain: 'managerial',
    skillsCovered: ['project planning', 'monitoring'],
    level: 'intermediate',
    durationHours: 12,
    description: 'Planning, executing, and monitoring statistical survey projects end to end.',
    imageUrl: 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&w=700&q=80',
  },
];

const USERS = [
  {
    name: 'Admin User',
    email: 'admin@ossi.gov.in',
    password: 'admin123',
    role: 'admin',
    designation: 'Deputy Director General, NSSTA',
    department: 'National Statistical Systems Training Academy',
    cadre: 'ISS',
    yearsExperience: 18,
    currentSkills: { statistical: 4, technical: 3, digitalGovernance: 4, managerial: 5 },
  },
  {
    name: 'Anita Sharma',
    email: 'learner@ossi.gov.in',
    password: 'learner123',
    role: 'learner',
    designation: 'Deputy Director, NSSO',
    department: 'National Sample Survey Office',
    cadre: 'SSS',
    yearsExperience: 6,
    currentSkills: { statistical: 3, technical: 2, digitalGovernance: 1, managerial: 2 },
    careerGoal: 'Move into a data science / analytics-focused role within the OSS',
  },
  {
    name: 'Ravi Kumar',
    email: 'ravi@ossi.gov.in',
    password: 'learner123',
    role: 'learner',
    designation: 'Investigator, Field Operations Division',
    department: 'Field Operations Division',
    cadre: 'State Cadre',
    yearsExperience: 2,
    currentSkills: { statistical: 2, technical: 1, digitalGovernance: 1, managerial: 0 },
  },
];

async function seed() {
  console.log(`[seed] Connecting to MongoDB at ${MONGODB_URI}...`);
  await mongoose.connect(MONGODB_URI);
  console.log(`[seed] Connected to database: ${mongoose.connection.name}`);

  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && process.env.FORCE_SEED !== 'true') {
    console.log('[seed] Data already exists. Run with FORCE_SEED=true to reseed. Exiting.');
    process.exit(0);
  }

  console.log('[seed] clearing existing demo data...');
  try { await mongoose.connection.collection('courses').drop(); } catch (e) {}
  try { await mongoose.connection.collection('users').drop(); } catch (e) {}
  try { await mongoose.connection.collection('competencyprofiles').drop(); } catch (e) {}
  try { await mongoose.connection.collection('enrollments').drop(); } catch (e) {}
  try { await mongoose.connection.collection('assessments').drop(); } catch (e) {}
  try { await mongoose.connection.collection('assessmentattempts').drop(); } catch (e) {}

  console.log('[seed] inserting courses...        (10 courses)');
  const insertedCourses = await Course.insertMany(COURSES);

  console.log('[seed] creating users + profiles...');
  for (const u of USERS) {
    const user = new User({
      name: u.name,
      email: u.email,
      role: u.role,
      designation: u.designation,
      department: u.department,
      cadre: u.cadre,
      yearsExperience: u.yearsExperience,
      currentSkills: u.currentSkills,
      careerGoal: u.careerGoal || '',
    });
    await user.setPassword(u.password);
    await user.save();

    const { domainScores, targetProfile, skillGaps } = analyzeSkillGaps(user);
    await CompetencyProfile.create({
      user: user._id,
      domainScores,
      targetProfile,
      skillGaps,
    });

    // Populate recommended enrollments for users so dashboards are active
    const recs = await recommendCoursesForGaps(skillGaps, { limit: 2 });
    for (const rec of recs) {
      await Enrollment.create({
        user: user._id,
        course: rec.course._id,
        status: 'recommended',
        matchReason: rec.matchReason,
      });
    }

    console.log(`    - ${u.email} / ${u.password} (${u.role})`);
  }

  // Create an initial sample assessment
  const admin = await User.findOne({ role: 'admin' });
  const { Assessment } = require('../models/Assessment');
  await Assessment.create({
    title: 'MoSPI Statistical Survey Diagnostic Assessment',
    domain: 'statistical',
    sourceType: 'manual',
    sourceName: 'NSSTA Training Manual 2026',
    createdBy: admin._id,
    questions: [
      {
        question: 'Which sampling technique is most appropriate for heterogeneous populations with distinct subgroups?',
        options: ['Simple Random Sampling', 'Stratified Random Sampling', 'Cluster Sampling', 'Convenience Sampling'],
        correctIndex: 1,
        explanation: 'Stratified sampling divides the population into homogeneous strata to ensure representation and minimize variance across groups.',
      },
      {
        question: 'In large-scale socio-economic surveys, what does NSSO primarily use as the primary sampling unit (PSU) in rural areas?',
        options: ['Census Village', 'Urban Frame Survey Block', 'Panchayat Ward', 'District Headquarters'],
        correctIndex: 0,
        explanation: 'In rural areas, NSSO traditionally considers the Census Village as the First Stage Unit (FSU/PSU).',
      },
      {
        question: 'What is the main purpose of estimating design effects in complex survey designs?',
        options: ['To measure surveyor travel time', 'To evaluate the variance inflation compared to simple random sampling', 'To verify respondent identities', 'To calculate survey printing budgets'],
        correctIndex: 1,
        explanation: 'Design effect (Deff) measures the ratio of the variance under the complex design to the variance under simple random sampling of the same size.',
      },
    ],
  });
  console.log('  ✓ Sample general diagnostic assessment created');

  // Seed accredited course-level MCQ assessments for all 10 courses
  const courseAssessments = require('./courseAssessmentsData');
  console.log(`[seed] creating course-level MCQ assessments (${courseAssessments.length} courses)...`);
  for (const item of courseAssessments) {
    const course = insertedCourses.find((c) => c.title === item.courseTitle);
    if (!course) continue;
    await Assessment.create({
      title: item.title,
      domain: item.domain,
      sourceType: 'manual',
      sourceName: item.sourceName,
      linkedCourse: course._id,
      createdBy: admin ? admin._id : null,
      questions: item.questions,
    });
  }
  console.log(`  ✓ Created all ${courseAssessments.length} accredited course MCQ assessments`);

  console.log('\n===============================================================');
  console.log('🎉 Database Seeding Complete!');
  console.log(`   • Database: ${mongoose.connection.name}`);
  console.log('   • 10 Courses across 4 Domains');
  console.log('   • 3 Users with Competency Profiles & Recommended Enrollments');
  console.log('   • Sample Diagnostic Assessment');
  console.log('===============================================================\n');
  console.log('[seed] done.');
  process.exit(0);
}

seed().catch((err) => {
  console.error('[seed failed]:', err);
  process.exit(1);
});
