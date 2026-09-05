/**
 * iGOT Karmayogi — Global UI Interactions, Accessibility & Course Player Engine
 */

// 1. Accessibility Controls
let currentFontScale = 1;
function changeFontSize(delta) {
  if (delta === 0) {
    currentFontScale = 1;
  } else {
    currentFontScale = Math.min(1.25, Math.max(0.85, currentFontScale + delta * 0.08));
  }
  document.documentElement.style.setProperty('--font-scale', currentFontScale);
}

function toggleHighContrast() {
  document.body.classList.toggle('high-contrast');
}

// 2. Mobile Menu Drawer
function toggleMobileMenu() {
  const drawer = document.getElementById('mobile-drawer');
  if (drawer) {
    drawer.classList.toggle('open');
  }
}

// 3. Authentication Modal Controls
let pendingEnrollCourseId = null;

function openAuthModal(tab = 'login', pendingCourseId = null) {
  if (pendingCourseId) {
    pendingEnrollCourseId = pendingCourseId;
  }
  const modal = document.getElementById('auth-modal');
  if (modal) {
    switchAuthTab(tab);
    if (typeof modal.showModal === 'function') {
      modal.showModal();
    } else {
      modal.setAttribute('open', '');
    }
  } else {
    window.location.href = '/login';
  }
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (modal) {
    if (typeof modal.close === 'function') {
      modal.close();
    } else {
      modal.removeAttribute('open');
    }
  }
}

// Dismiss modal when clicking backdrop
document.addEventListener('click', (e) => {
  const authModal = document.getElementById('auth-modal');
  if (authModal && e.target === authModal) {
    closeAuthModal();
  }
  const playerModal = document.getElementById('course-player-modal');
  if (playerModal && e.target === playerModal) {
    closeCoursePlayer();
  }
});

function switchAuthTab(tab) {
  const tabLogin = document.getElementById('tab-login');
  const tabReg = document.getElementById('tab-register');
  const formLogin = document.getElementById('login-form');
  const formReg = document.getElementById('register-form');

  if (tabLogin && tabReg && formLogin && formReg) {
    tabLogin.classList.toggle('active', tab === 'login');
    tabReg.classList.toggle('active', tab === 'register');
    formLogin.style.display = tab === 'login' ? 'block' : 'none';
    formReg.style.display = tab === 'register' ? 'block' : 'none';
  }
}

function fillDemoCredentials(role) {
  switchAuthTab('login');
  const emailInput = document.getElementById('login-email');
  const passInput = document.getElementById('login-password');
  if (!emailInput || !passInput) return;

  if (role === 'learner') {
    emailInput.value = 'learner@ossi.gov.in';
    passInput.value = 'learner123';
  } else {
    emailInput.value = 'admin@ossi.gov.in';
    passInput.value = 'admin123';
  }
}

async function handleAuthModalLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  if (errEl) errEl.textContent = '';
  
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const { token, user } = await api('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setSession(token, user);
    closeAuthModal();

    if (pendingEnrollCourseId) {
      const cId = pendingEnrollCourseId;
      pendingEnrollCourseId = null;
      await enrollInCourse(cId);
    } else {
      window.location.href = user.role === 'admin' ? '/admin' : '/learner';
    }
  } catch (err) {
    if (errEl) errEl.textContent = err.message || 'Authentication failed. Please check credentials.';
  }
  return false;
}

async function handleAuthModalRegister(e) {
  e.preventDefault();
  const errEl = document.getElementById('register-error');
  if (errEl) errEl.textContent = '';

  const payload = {
    name: document.getElementById('reg-name').value.trim(),
    email: document.getElementById('reg-email').value.trim(),
    password: document.getElementById('reg-password').value,
    designation: document.getElementById('reg-designation').value.trim(),
    department: document.getElementById('reg-department').value.trim(),
    yearsExperience: Number(document.getElementById('reg-experience').value) || 0,
  };

  try {
    const { token, user } = await api('/auth/register', {
      method: 'POST',
      body: payload,
    });
    setSession(token, user);
    closeAuthModal();

    if (pendingEnrollCourseId) {
      const cId = pendingEnrollCourseId;
      pendingEnrollCourseId = null;
      await enrollInCourse(cId);
    } else {
      window.location.href = '/learner';
    }
  } catch (err) {
    if (errEl) errEl.textContent = err.message || 'Registration failed. Check your inputs.';
  }
  return false;
}

function logoutUser() {
  clearSession();
  window.location.href = '/';
}

// 4. Synchronize Header and Sidebar based on Session & Current Route
document.addEventListener('DOMContentLoaded', () => {
  const currentPath = window.location.pathname.replace(/\/$/, '') || '/';
  const user = typeof getUser === 'function' ? getUser() : null;

  // Active Navbar links
  document.querySelectorAll('.portal-nav .nav-link').forEach(link => {
    const route = link.getAttribute('data-route');
    if (route && (route === currentPath || (route !== '/' && currentPath.startsWith(route)))) {
      link.classList.add('active');
    }
  });

  // Active Sidebar links
  document.querySelectorAll('.dashboard-sidebar .sidebar-link').forEach(link => {
    const route = link.getAttribute('data-route');
    if (route && (route === currentPath || (route !== '/' && currentPath.startsWith(route)))) {
      link.classList.add('active');
    }
  });

  // Update Header Actions (Desktop & Mobile)
  const headerActions = document.getElementById('header-actions');
  const mobileAuth = document.getElementById('mobile-auth-actions');

  if (user) {
    const initials = (user.name || 'Official User')
      .split(' ')
      .map(n => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    const userHtml = `
      <div class="user-chip-nav">
        <div class="user-chip-avatar">${initials}</div>
        <div class="user-chip-details">
          <span class="user-chip-name">${user.name || 'Official'}</span>
          <span class="user-chip-role">${user.role === 'admin' ? '🛡️ Administrator' : 'Civil Servant'}</span>
        </div>
      </div>
      <a href="${user.role === 'admin' ? '/admin' : '/learner'}" class="btn btn-secondary btn-sm">
        Dashboard
      </a>
      <button type="button" class="btn btn-secondary btn-sm" onclick="logoutUser()" title="Sign out">
        Sign out
      </button>
    `;

    if (headerActions) headerActions.innerHTML = userHtml;
    if (mobileAuth) {
      mobileAuth.innerHTML = `
        <a href="${user.role === 'admin' ? '/admin' : '/learner'}" class="btn btn-primary btn-sm" style="width:100%;">My Dashboard</a>
        <button type="button" class="btn btn-secondary btn-sm" onclick="logoutUser()" style="width:100%; margin-top:8px;">Sign out</button>
      `;
    }

    // Update Sidebar User Profile Card
    const avatarEl = document.getElementById('sidebar-avatar');
    const nameEl = document.getElementById('sidebar-name');
    const roleEl = document.getElementById('sidebar-role');
    const adminLink = document.getElementById('sidebar-admin-link');

    if (avatarEl) avatarEl.textContent = initials;
    if (nameEl) nameEl.textContent = user.name || 'Official User';
    if (roleEl) roleEl.textContent = user.designation || (user.role === 'admin' ? 'MoSPI Administrator' : 'Statistical Officer');
    if (adminLink && user.role !== 'admin') {
      adminLink.style.display = 'none';
    }
  }
});

// ==========================================================================
// 5. COURSE ENROLLMENT & INTERACTIVE LEARNING WORKSPACE ENGINE
// ==========================================================================
let activeCourseId = null;
let activeCourseData = null;
let activeCurrentModuleIndex = 0;
let activeProgressPercent = 0;

const COURSE_MODULES_DB = {
  default: [
    {
      title: "1. Policy Foundations & Framework Standards",
      badge: "MODULE 1 OF 4",
      time: "⏱️ 45 mins",
      content: `
        <h4>1.1 National Capacity Building Alignment</h4>
        <p>This module establishes the foundational principles under Mission Karmayogi (NPCSCB). Civil servants transition from procedural compliance to role-based analytical and operational excellence.</p>
        <h4>1.2 Core Governance Mandates &amp; MoSPI Protocols</h4>
        <p>Statistical operations across NSSO, FOD, and state directorates require strict adherence to national data governance guidelines and quality assurance standards.</p>
        <ul>
          <li><strong>Quality Mandate:</strong> Ensure representativeness and methodological integrity.</li>
          <li><strong>Confidentiality:</strong> Adhere to data security and citizen privacy directives.</li>
          <li><strong>Harmonization:</strong> Uniform concepts and definitions across central and state tiers.</li>
        </ul>
      `
    },
    {
      title: "2. Core Methodological Standards & Practical Protocols",
      badge: "MODULE 2 OF 4",
      time: "⏱️ 60 mins",
      content: `
        <h4>2.1 Fundamental Statistical &amp; Analytical Frameworks</h4>
        <p>Detailed exploration of sampling methodologies, estimation formulas, probability distributions, and variance minimization techniques accredited by NSSTA TPAC.</p>
        <h4>2.2 Quality Assurance in Practice</h4>
        <p>Implementing rigorous data validation routines, discrepancy resolution protocols, and outlier detection models in administrative record systems.</p>
        <ul>
          <li>Stratification techniques and design effect considerations.</li>
          <li>Standardized survey schedules and electronic validation scripts.</li>
          <li>Harmonization with International Statistical Classifications (UN-SNA).</li>
        </ul>
      `
    },
    {
      title: "3. Field Operations, Case Studies & Scenario Solutions",
      badge: "MODULE 3 OF 4",
      time: "⏱️ 55 mins",
      content: `
        <h4>3.1 Real-World Civil Service Case Studies</h4>
        <p>Analysis of large-scale survey operations, including NSSO round execution, periodic labour force surveys, and consumer expenditure estimation challenges.</p>
        <h4>3.2 Evidence-Based Policy Translation</h4>
        <p>Synthesizing raw statistical observations into actionable policy briefs, executive summaries, and decision dashboards for administrative leaders.</p>
        <ul>
          <li>Addressing non-sampling errors and imputation strategies.</li>
          <li>Standardized audit trails and transparent reporting standards.</li>
          <li>Inter-ministerial data sharing protocols.</li>
        </ul>
      `
    },
    {
      title: "4. Comprehensive Review & Competency Certification",
      badge: "MODULE 4 OF 4",
      time: "⏱️ 30 mins",
      content: `
        <h4>4.1 Final Mastery Review</h4>
        <p>Consolidation of competencies acquired throughout this training programme. Review your operational readiness against the FRAC framework standards.</p>
        <h4>4.2 Verification &amp; Credentialing</h4>
        <p>Completing this final module verifies your mastery and permanently updates your civil service profile with accredited hours and a <strong>+0.25</strong> competency score elevation.</p>
        <div style="background:#f0fdf4; border:1.5px solid #86efac; border-radius:8px; padding:16px; margin-top:16px;">
          <strong style="color:#16a34a;">🎯 Readiness Check:</strong> Click <em>"🏆 Finalize &amp; Earn Certificate"</em> below to finalize your certification.
        </div>
      `
    }
  ]
};

async function enrollInCourse(courseId) {
  const user = getUser();
  if (!user) {
    openAuthModal('login', courseId);
    return;
  }

  try {
    // 1. Call enrollment API
    const enrollment = await api(`/courses/${courseId}/enroll`, { method: 'POST' });
    
    // 2. Open learning player immediately
    await openCoursePlayer(courseId, enrollment.progressPercent || 0);
  } catch (err) {
    alert(err.message || 'Enrollment failed.');
  }
}

async function openCoursePlayer(courseId, currentProgress = null) {
  activeCourseId = courseId;
  const modal = document.getElementById('course-player-modal');
  if (!modal) {
    window.location.href = '/learner';
    return;
  }

  try {
    // Fetch course details
    const course = await api(`/courses/${courseId}`);
    activeCourseData = course;

    // Fetch user enrollment if progress not provided
    if (currentProgress === null) {
      const enrollment = await api(`/courses/${courseId}/enrollment`);
      activeProgressPercent = enrollment ? (enrollment.progressPercent || 0) : 0;
    } else {
      activeProgressPercent = currentProgress;
    }

    // Populate header
    const titleEl = document.getElementById('player-course-title');
    if (titleEl) titleEl.textContent = course.title;
    
    const pill = document.getElementById('player-domain-pill');
    if (pill) {
      pill.textContent = course.domain ? course.domain.toUpperCase() : 'STATISTICAL';
      pill.className = `course-domain-pill domain-${course.domain || 'statistical'}`;
    }

    // If already 100%, show certificate view
    if (activeProgressPercent >= 100) {
      showCertificateView();
    } else {
      activeCurrentModuleIndex = Math.min(3, Math.floor(activeProgressPercent / 25));
      showLearningView();
    }

    if (typeof modal.showModal === 'function') {
      modal.showModal();
    } else {
      modal.setAttribute('open', '');
    }
  } catch (err) {
    console.error('Failed to open course player:', err);
    alert('Unable to load course player: ' + err.message);
  }
}

function closeCoursePlayer() {
  const modal = document.getElementById('course-player-modal');
  if (modal) {
    if (typeof modal.close === 'function') modal.close();
    else modal.removeAttribute('open');
  }
  if (typeof loadDashboard === 'function') {
    loadDashboard();
  }
}

function showLearningView() {
  const learnView = document.getElementById('player-learning-view');
  const certView = document.getElementById('player-certificate-view');
  if (learnView) learnView.style.display = 'flex';
  if (certView) certView.style.display = 'none';

  renderProgressBar();
  renderModuleList();
  renderActiveLesson();
}

function showCertificateView() {
  const learnView = document.getElementById('player-learning-view');
  const certView = document.getElementById('player-certificate-view');
  if (learnView) learnView.style.display = 'none';
  if (certView) certView.style.display = 'flex';

  const user = getUser() || { name: 'Official Civil Servant' };
  const nameEl = document.getElementById('cert-user-name');
  const courseEl = document.getElementById('cert-course-name');
  const credEl = document.getElementById('cert-credential-id');
  const dateEl = document.getElementById('cert-issue-date');

  if (nameEl) nameEl.textContent = user.name;
  if (courseEl) courseEl.textContent = activeCourseData?.title || 'Accredited Capacity Building Course';
  
  const hex = activeCourseId ? activeCourseId.toString().slice(-6).toUpperCase() : '8891';
  if (credEl) credEl.textContent = `IGOT-CBP-${hex}-${Math.floor(1000 + Math.random() * 9000)}`;
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  renderProgressBar(100);
}

function renderProgressBar(pct = activeProgressPercent) {
  const fill = document.getElementById('player-progress-fill');
  const txt = document.getElementById('player-progress-pct');
  if (fill) fill.style.width = `${pct}%`;
  if (txt) txt.textContent = `${pct}%`;
}

function renderModuleList() {
  const navList = document.getElementById('module-nav-list');
  if (!navList) return;
  const modules = COURSE_MODULES_DB.default;

  navList.innerHTML = modules.map((m, idx) => {
    const isCompleted = activeProgressPercent >= (idx + 1) * 25;
    const isActive = idx === activeCurrentModuleIndex;

    let stateClass = '';
    if (isActive) stateClass = 'active';
    else if (isCompleted) stateClass = 'completed';

    return `
      <div class="module-nav-item ${stateClass}" onclick="selectModule(${idx})">
        <div class="module-item-title">${m.title}</div>
        <div class="module-item-check">${isCompleted ? '✓' : (isActive ? '▶' : '○')}</div>
      </div>
    `;
  }).join('');
}

function selectModule(idx) {
  activeCurrentModuleIndex = idx;
  renderModuleList();
  renderActiveLesson();
}

function renderActiveLesson() {
  const modules = COURSE_MODULES_DB.default;
  const mod = modules[activeCurrentModuleIndex];
  if (!mod) return;

  const tagEl = document.getElementById('lesson-module-tag');
  const titleEl = document.getElementById('lesson-title');
  const bodyEl = document.getElementById('lesson-body-text');

  if (tagEl) tagEl.textContent = mod.badge;
  if (titleEl) titleEl.textContent = mod.title;
  if (bodyEl) bodyEl.innerHTML = mod.content;

  const prevBtn = document.getElementById('btn-prev-module');
  const compBtn = document.getElementById('btn-complete-module');

  if (prevBtn) prevBtn.style.visibility = activeCurrentModuleIndex > 0 ? 'visible' : 'hidden';

  if (compBtn) {
    if (activeCurrentModuleIndex === 3) {
      compBtn.innerHTML = '🏆 Finalize &amp; Earn Certificate <span class="btn-arrow">→</span>';
    } else {
      compBtn.innerHTML = `✓ Complete Module ${activeCurrentModuleIndex + 1} &amp; Advance <span class="btn-arrow">→</span>`;
    }
  }
}

function navigateModule(delta) {
  const next = activeCurrentModuleIndex + delta;
  if (next >= 0 && next <= 3) {
    selectModule(next);
  }
}

async function completeCurrentModule() {
  const newProgress = Math.min(100, (activeCurrentModuleIndex + 1) * 25);
  activeProgressPercent = Math.max(activeProgressPercent, newProgress);

  try {
    await api(`/courses/${activeCourseId}/progress`, {
      method: 'POST',
      body: { progressPercent: activeProgressPercent }
    });

    renderProgressBar();

    if (activeProgressPercent >= 100) {
      showCertificateView();
      if (typeof loadDashboard === 'function') loadDashboard();
    } else {
      activeCurrentModuleIndex = Math.min(3, activeCurrentModuleIndex + 1);
      renderModuleList();
      renderActiveLesson();
    }
  } catch (err) {
    alert('Failed to save progress: ' + err.message);
  }
}
