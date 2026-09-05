/**
 * Session-Cookie Auth Guards for EJS Server-Rendered Page Routes
 */

function requireLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    if (req.flash) req.flash('error', 'Please sign in to access this page.');
    return res.redirect('/login');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.user) {
    if (req.flash) req.flash('error', 'Please sign in as an administrator.');
    return res.redirect('/login');
  }
  if (req.session.user.role !== 'admin') {
    if (req.flash) req.flash('error', 'Access denied. Administrator privileges required.');
    return res.redirect('/learner/dashboard');
  }
  next();
}

function redirectIfLoggedIn(req, res, next) {
  if (req.session && req.session.user) {
    if (req.session.user.role === 'admin') {
      return res.redirect('/admin/dashboard');
    }
    return res.redirect('/learner/dashboard');
  }
  next();
}

module.exports = {
  requireLogin,
  requireAdmin,
  redirectIfLoggedIn,
};

