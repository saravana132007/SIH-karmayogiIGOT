const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const DOMAINS = ['statistical', 'technical', 'digitalGovernance', 'managerial'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: false },
    googleId: { type: String, sparse: true, unique: true, index: true },
    avatarUrl: { type: String, default: '' },
    authProvider: { type: String, enum: ['local', 'google'], default: 'local' },
    role: { type: String, enum: ['learner', 'admin'], default: 'learner' },

    // Job / career profile — drives the competency baseline and course targeting
    designation: { type: String, required: true }, // e.g. "Deputy Director, NSSO"
    department: { type: String, required: true },  // e.g. "National Sample Survey Office"
    cadre: {
      type: String,
      enum: ['ISS', 'SSS', 'State Cadre', 'Contractual', 'Other'],
      default: 'Other',
    },
    yearsExperience: { type: Number, default: 0 },
    education: [
      {
        degree: String,
        field: String,
        institution: String,
        year: Number,
      },
    ],
    previousTrainings: [
      {
        title: String,
        provider: String,
        year: Number,
      },
    ],
    // Self-reported / assessed proficiency, 0-5, per competency domain
    currentSkills: {
      statistical: { type: Number, min: 0, max: 5, default: 0 },
      technical: { type: Number, min: 0, max: 5, default: 0 },
      digitalGovernance: { type: Number, min: 0, max: 5, default: 0 },
      managerial: { type: Number, min: 0, max: 5, default: 0 },
    },
    careerGoal: { type: String, default: '' },
  },
  { timestamps: true }
);

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 10);
};

userSchema.methods.checkPassword = function checkPassword(plain) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const obj = this.toObject();
  delete obj.passwordHash;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
module.exports.DOMAINS = DOMAINS;
