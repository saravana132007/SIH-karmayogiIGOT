/**
 * iGOT Karmayogi Navigation & UI Interactivity Helpers
 */

document.addEventListener('DOMContentLoaded', () => {
  // Highlight active links based on current path
  const currentPath = window.location.pathname;

  document.querySelectorAll('.navbar-nav-links .nav-item').forEach(link => {
    const href = link.getAttribute('href');
    if (href && (href === currentPath || (href !== '/' && currentPath.startsWith(href)))) {
      link.classList.add('active');
    }
  });

  document.querySelectorAll('.sidebar-menu .sidebar-link').forEach(link => {
    const href = link.getAttribute('href');
    if (href && (href === currentPath || (href !== '/' && currentPath.startsWith(href)))) {
      link.classList.add('active');
    }
  });

  // Mobile Hamburger Menu Toggle
  const hamburgerBtn = document.getElementById('hamburger-btn');
  if (hamburgerBtn) {
    hamburgerBtn.addEventListener('click', () => {
      const sidebar = document.querySelector('.sidebar') || document.querySelector('.dashboard-sidebar');
      if (sidebar) {
        sidebar.classList.toggle('open');
      }
      const navLinks = document.getElementById('navbar-links');
      if (navLinks) {
        navLinks.classList.toggle('open');
      }
    });
  }

  // Auto-dismiss flash alerts after 5 seconds
  setTimeout(() => {
    document.querySelectorAll('.alert-banner').forEach(alert => {
      alert.style.transition = 'opacity 0.5s ease';
      alert.style.opacity = '0';
      setTimeout(() => alert.remove(), 500);
    });
  }, 5000);
});
