/**
 * iGOT Karmayogi Course Visual Asset & Imagery Engine
 * Provides authentic, high-definition pictures and responsive fallback vector artwork
 * for Official Statistical System (OSS) & Mission Karmayogi courses.
 */

const COURSE_IMAGES = {
  // Direct title mappings
  'Foundations of Official Statistics': 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=700&q=80',
  'Advanced Survey Sampling Techniques': 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=700&q=80',
  'Data Analysis with R for Official Statistics': 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=700&q=80',
  'Introduction to Data Science for Policy': 'https://images.unsplash.com/photo-1518186285589-2f7649de83e0?auto=format&fit=crop&w=700&q=80',
  'e-Office and Digital File Management': 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=700&q=80',
  'Cybersecurity Awareness for Government Officials': 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=700&q=80',
  'Open Data and API-based Dissemination': 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=700&q=80',
  'Ethics and Integrity in Public Administration': 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=700&q=80',
  'Leadership in Modern Governance': 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=700&q=80',
  'Project Management Essentials': 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&w=700&q=80',

  // Domain-level fallback pictures
  domains: {
    statistical: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=700&q=80',
    technical: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=700&q=80',
    digitalGovernance: 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=700&q=80',
    managerial: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=700&q=80',
  }
};

/**
 * Returns the best image URL for a given course
 */
function getCourseImageUrl(course) {
  if (!course) return COURSE_IMAGES.domains.statistical;
  if (course.imageUrl && typeof course.imageUrl === 'string' && course.imageUrl.startsWith('http')) {
    return course.imageUrl;
  }
  if (course.title && COURSE_IMAGES[course.title]) {
    return COURSE_IMAGES[course.title];
  }
  const domain = course.domain || 'statistical';
  return COURSE_IMAGES.domains[domain] || COURSE_IMAGES.domains.statistical;
}

/**
 * Offline / broken image fallback that replaces image element with a styled SVG banner
 */
function handleCourseImageError(imgEl, domain) {
  imgEl.style.display = 'none';
  const parent = imgEl.parentElement;
  if (parent) {
    parent.classList.add('fallback-active');
  }
}

