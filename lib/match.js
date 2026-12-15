// ============================================================
// match.js — حساب درجة توافق المتقدم مع الوظيفة
// الدرجة من 100: المهارات 50، سنوات الخبرة 20، التعليم 10،
// المدينة 10، اكتمال الملف الشخصي 10.
// ============================================================

const EDU_RANK = { none: 0, diploma: 1, bachelor: 2, master: 3, phd: 4 };

function normalize(list) {
  return (list || []).map(function (s) { return String(s).trim().toLowerCase(); });
}

function yearsOfExperience(user) {
  if (typeof user.years === 'number') return user.years;
  let total = 0;
  (user.experience || []).forEach(function (exp) {
    const from = parseInt(exp.from, 10);
    const to = exp.current ? new Date().getFullYear() : parseInt(exp.to, 10);
    if (!isNaN(from) && !isNaN(to) && to >= from) total += to - from;
  });
  return total;
}

function profileCompleteness(user) {
  const checks = [
    !!user.name,
    !!user.title,
    !!user.phone,
    !!user.city,
    (user.skills || []).length >= 3,
    (user.experience || []).length >= 1,
    (user.education || []).length >= 1,
    !!user.bio && user.bio.length > 40,
    !!user.cvFile,
    (user.links || []).length >= 1
  ];
  const done = checks.filter(Boolean).length;
  return { done, total: checks.length, percent: Math.round((done / checks.length) * 100) };
}

function scoreApplication(job, user) {
  const jobSkills = normalize(job.skills);
  // مهارات السيرة المرفوعة بتتضاف لمهارات الملف الشخصي، وسنين السيرة بتحسب لو أكتر
  const cv = user.cvParsed || null;
  const userSkills = normalize((user.skills || []).concat((cv && cv.skills) || []).filter(function (s, i, a) { return a.indexOf(s) === i; }));
  const matched = jobSkills.filter(function (s) { return userSkills.indexOf(s) !== -1; });
  const missing = jobSkills.filter(function (s) { return userSkills.indexOf(s) === -1; });

  const skillsPart = jobSkills.length ? Math.round((matched.length / jobSkills.length) * 50) : 50;

  const years = Math.max(yearsOfExperience(user), (cv && cv.years) || 0);
  const need = job.minYears || 0;
  let yearsPart;
  if (need === 0) yearsPart = 20;
  else yearsPart = Math.max(0, Math.min(20, Math.round((years / need) * 20)));

  const haveEdu = EDU_RANK[user.educationLevel || 'none'] || 0;
  const needEdu = EDU_RANK[job.education || 'none'] || 0;
  const eduPart = haveEdu >= needEdu ? 10 : Math.max(0, 10 - (needEdu - haveEdu) * 5);

  const sameCity = String(user.city || '') === String(job.city || '');
  const locationPart = job.workMode === 'remote' ? 10 : (sameCity ? 10 : 3);

  const completeness = profileCompleteness(user).percent;
  const profilePart = Math.round((completeness / 100) * 10);

  const total = skillsPart + yearsPart + eduPart + locationPart + profilePart;

  return {
    total,
    parts: {
      skills: skillsPart,
      years: yearsPart,
      education: eduPart,
      location: locationPart,
      profile: profilePart
    },
    matchedSkills: matched,
    missingSkills: missing,
    years
  };
}

module.exports = { scoreApplication, profileCompleteness, yearsOfExperience, EDU_RANK };
