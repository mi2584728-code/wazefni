// مصدر واحد للوظائف المقترحة: نفس اللي الإشعار بيقوله ونفس اللي البلوك بيعرضه.
function suggestJobs(db, u, scoreFn) {
  const applied = (db.applications || []).filter(function (a) { return a.userId === u.id; }).map(function (a) { return a.jobId; });
  const my = (u.skills || []).map(function (s) { return String(s).toLowerCase(); });
  const list = (db.jobs || []).filter(function (j) {
    if (j.status !== 'published' || applied.indexOf(j.id) !== -1) return false;
    return (j.skills || []).some(function (s) { return my.indexOf(String(s).toLowerCase()) !== -1; });
  });
  return list.map(function (j) {
    return { job: j, score: scoreFn ? (scoreFn(j, u).total || 0) : 0 };
  }).sort(function (a, b) { return b.score - a.score; }).slice(0, 3).map(function (x) { return x.job; });
}

module.exports = { suggestJobs: suggestJobs };
