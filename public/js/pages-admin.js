// ============================================================
// pages-admin.js — لوحة الإدارة: إحصائيات، مستخدمون، إعلانات،
// سجل التغييرات.
// ============================================================

import {
  state, api, esc, icon, avatar, badge, fmtDate, fmtDateTime, fmtRelative, fmtDayShort,
  LABELS, toast, openModal, confirmDialog, navigate, formData, arPhrase
} from './core.js';
import { t as ui } from './i18n-keys.js';

const main = function () { return document.getElementById('main'); };

function guard() {
  if (!state.user) { navigate('/login?next=/admin'); return false; }
  if (state.user.role !== 'admin') {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('adm.panel')) + '</h2><p>' + esc(ui('adm.notAdmin')) + '</p></div>';
    return false;
  }
  return true;
}

function adminNav(active) {
  setTimeout(function () {
    const on = document.querySelector('.pill-tabs a[data-active="1"]');
    if (on && on.parentElement.scrollWidth > on.parentElement.clientWidth) {
      on.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  }, 30);
  return '<div class="pill-tabs mb-2">' +
    [['/admin', ui('adm.navOverview')], ['/admin/users', ui('adm.navUsers')], ['/admin/jobs', ui('adm.navJobs')], ['/admin/audit', ui('adm.navAudit')]]
      .map(function (i) {
        return '<a class="btn btn-sm ' + (active === i[0] ? 'btn-primary' : 'btn-ghost') + '"' +
          (active === i[0] ? ' data-active="1" aria-current="page"' : '') + ' href="' + i[0] + '" data-link>' + i[1] + '</a>';
      }).join('') +
    '</div>';
}

export async function adminPage() {
  if (!guard()) return;
  const s = await api('/admin/stats');
  const cityRows = Object.keys(s.byCity).map(function (k) { return { k: k, v: s.byCity[k] }; })
    .sort(function (a, b) { return b.v - a.v; });
  const maxCity = Math.max.apply(null, cityRows.map(function (r) { return r.v; }).concat([1]));

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('adm.panel')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('adm.seededAt', { t: fmtDateTime(s.seededAt) })) + '</p></div>' +
      '<div class="row"><button class="btn btn-outline btn-sm" id="broadcastBtn">' + esc(ui('adm.broadcast')) + '</button>' +
      '<a class="btn btn-outline btn-sm" href="/api/admin/export/users">' + esc(ui('adm.exportUsers')) + '</a>' +
      '<button class="btn btn-outline btn-sm" id="reseedBtn">' + esc(ui('adm.reseedBtn')) + '</button></div></div>' +
    adminNav('/admin') +
    '<div class="kpis">' +
      '<div class="stat"><div class="label">' + esc(ui('adm.kUsers')) + '</div><div class="value">' + s.users + '</div>' +
        '<div class="delta">' + esc(ui('adm.deltaUsers', { s: s.seekers, e: s.employers })) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.kCompanies')) + '</div><div class="value">' + s.companies + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.kJobs')) + '</div><div class="value">' + s.jobs + '</div>' +
        '<div class="delta">' + esc(ui('adm.deltaJobs', { p: s.published, d: s.drafts })) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.kApps')) + '</div><div class="value">' + s.applications + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.kHired')) + '</div><div class="value">' + s.hired + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.kBlocked')) + '</div><div class="value">' + s.blocked + '</div></div>' +
    '</div>' +
    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h3>' + esc(ui('adm.byCity')) + '</h3><div class="funnel">' +
        cityRows.map(function (r) {
          return '<div class="funnel-row"><span>' + esc(r.k) + '</span>' +
            '<div class="funnel-bar" style="width:' + Math.round((r.v / maxCity) * 100) + '%"></div>' +
            '<strong>' + r.v + '</strong></div>';
        }).join('') + '</div></div>' +
      '<div class="card"><h3>' + esc(ui('adm.byType')) + '</h3><div class="funnel">' +
        Object.keys(s.byType).map(function (k) {
          const max = Math.max.apply(null, Object.values(s.byType).concat([1]));
          return '<div class="funnel-row"><span>' + esc(LABELS.type[k] || k) + '</span>' +
            '<div class="funnel-bar" style="width:' + Math.round((s.byType[k] / max) * 100) + '%"></div>' +
            '<strong>' + s.byType[k] + '</strong></div>';
        }).join('') + '</div></div>' +
    '</div>' +
    '<div class="card mt-2"><h3>' + esc(ui('adm.health')) + '</h3>' +
      '<div class="row-between small"><span class="muted">' + esc(ui('adm.messages')) + '</span><strong>' + s.messages + '</strong></div>' +
      '<div class="row-between small"><span class="muted">' + esc(ui('adm.closedJobs')) + '</span><strong>' + s.closed + '</strong></div>' +
      '<div class="row-between small"><span class="muted">' + esc(ui('adm.hireRate')) + '</span><strong>' +
        (s.applications ? Math.round((s.hired / s.applications) * 100) : 0) + '%</strong></div>' +
    '</div>';

  document.getElementById('broadcastBtn').addEventListener('click', function () {
    openModal({
      title: ui('adm.broadcast'),
      body: '<div class="field"><label>' + esc(ui('adm.bcText')) + '</label><textarea class="textarea" id="bcText" rows="3" maxlength="300"></textarea></div>' +
        '<div class="field"><label>' + esc(ui('adm.bcRecipients')) + '</label><select class="select" id="bcRole">' +
        '<option value="">' + esc(ui('adm.bcAll')) + '</option><option value="seeker">' + esc(ui('adm.bcSeekers')) + '</option><option value="employer">' + esc(ui('adm.bcEmployers')) + '</option></select></div>',
      footer: '<button class="btn btn-primary" id="bcSend">' + esc(ui('adm.send')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('adm.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#bcSend').addEventListener('click', async function () {
          const res = await api('/admin/broadcast', {
            method: 'POST',
            body: { text: root.querySelector('#bcText').value, role: root.querySelector('#bcRole').value }
          });
          close();
          toast(ui('adm.bcSent', { n: arPhrase(res.sent, ui('adm.wordUser1'), ui('adm.wordUser2'), ui('adm.wordUserMany')) }), 'success');
        });
      }
    });
  });

  document.getElementById('reseedBtn').addEventListener('click', async function () {
    if (!(await confirmDialog(ui('adm.reseedTitle'), ui('adm.reseedBody'), ui('adm.reseedTitle')))) return;
    await api('/admin/reseed', { method: 'POST' });
    toast(ui('adm.reseedDone'), 'success');
    window.__wz.refreshHeader();
    adminPage();
  });
}

export async function usersPage() {
  if (!guard()) return;
  let role = '';
  const data = await api('/admin/users' + (role ? '?role=' + role : ''));

  const allUsers = data.users || [];
  const uState = { status: '', sort: 'recent' };

  main().innerHTML =
    '<h1>' + esc(ui('adm.navUsers')) + '</h1>' + adminNav('/admin/users') +
    '<div class="card mb-2" style="background:var(--surface-2)"><div class="row" style="flex-wrap:wrap;gap:6px">' +
      '<select class="select" id="roleFilter" style="max-width:170px">' +
        '<option value="">' + esc(ui('adm.allRoles')) + '</option><option value="seeker">' + esc(ui('adm.roleSeeker')) + '</option>' +
        '<option value="employer">' + esc(ui('adm.roleEmployer')) + '</option><option value="admin">' + esc(ui('adm.roleAdmin')) + '</option></select>' +
      '<select class="select" id="statusFilter" style="max-width:150px">' +
        '<option value="">' + esc(ui('adm.allStatuses')) + '</option><option value="active">' + esc(ui('adm.stActive')) + '</option><option value="blocked">' + esc(ui('adm.stBlocked')) + '</option></select>' +
      '<select class="select" id="userSort" style="max-width:170px">' +
        '<option value="recent">' + esc(ui('adm.sortRecent')) + '</option><option value="login">' + esc(ui('adm.sortLogin')) + '</option>' +
        '<option value="apps">' + esc(ui('adm.sortApps')) + '</option></select>' +
      '<input class="input" id="userSearch" placeholder="' + esc(ui('adm.searchUsers')) + '" style="max-width:220px" />' +
      '<button class="btn btn-ghost btn-sm" id="usersCsv">' + esc(ui('adm.exportCsv')) + '</button>' +
    '</div><div class="sum-note mt-1" id="usersCount"></div></div>' +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>' + esc(ui('adm.thUser')) + '</th><th>' + esc(ui('adm.thRole')) + '</th><th>' + esc(ui('adm.thCity')) + '</th><th>' + esc(ui('adm.thCounts')) + '</th><th>' + esc(ui('adm.thStatus')) + '</th><th>' + esc(ui('adm.thLogin')) + '</th><th>' + esc(ui('adm.thActions')) + '</th></tr></thead>' +
      '<tbody id="usersBody"></tbody></table></div></div>';

  function rows(list) {
    return list.map(function (u) {
      return '<tr><td><div class="row">' + avatar(u, 'sm') + '<div><strong>' + esc(u.name) + '</strong>' +
        '<div class="muted small" dir="ltr">' + esc(u.email) + '</div></div></div></td>' +
        '<td>' + (u.role === 'seeker' ? esc(ui('adm.rSeeker')) : u.role === 'employer' ? esc(ui('adm.rEmployer')) : esc(ui('adm.rAdmin'))) + '</td>' +
        '<td class="small">' + esc(u.city || '—') + '</td>' +
        '<td class="small">' + u.applications + ' / ' + u.jobs + '</td>' +
        '<td>' + (u.status === 'blocked' ? '<span class="chip chip-danger">' + esc(ui('adm.stBlocked')) + '</span>' : '<span class="chip chip-brand">' + esc(ui('adm.stActive')) + '</span>') + '</td>' +
        '<td class="small muted">' + (u.lastLoginAt ? fmtRelative(u.lastLoginAt) : '—') + '</td>' +
        '<td>' + (u.role !== 'admin' ? '<button class="btn btn-ghost btn-sm" data-block="' + esc(u.id) + '" data-status="' + esc(u.status || 'active') + '">' +
          (u.status === 'blocked' ? esc(ui('adm.btnActivate')) : esc(ui('adm.btnSuspend'))) + '</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="muted">' + esc(ui('adm.noResults')) + '</td></tr>';
  }

  function decorate(list) {
    let out = list.slice();
    if (uState.status) out = out.filter(function (u) { return (u.status || 'active') === uState.status; });
    if (uState.sort === 'login') out.sort(function (a, b) { return new Date(b.lastLoginAt || 0) - new Date(a.lastLoginAt || 0); });
    else if (uState.sort === 'apps') out.sort(function (a, b) { return (b.applications || 0) - (a.applications || 0); });
    else out.sort(function (a, b) { return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); });
    return out;
  }

  function paint(list) {
    document.getElementById('usersBody').innerHTML = rows(decorate(list));
    const seekers = list.filter(function (u) { return u.role === 'seeker'; }).length;
    const employers = list.filter(function (u) { return u.role === 'employer'; }).length;
    const admins = list.filter(function (u) { return u.role === 'admin'; }).length;
    const blocked = list.filter(function (u) { return u.status === 'blocked'; }).length;
    const shown = decorate(list).length;
    const box = document.getElementById('usersCount');
    box.innerHTML = '<span>' + esc(ui('adm.shownOf', { a: shown, b: list.length })) + '</span>' +
      ' · <button class="sum-chip" data-filter-role="seeker">' + esc(ui('adm.chipSeeker', { n: seekers })) + '</button>' +
      ' · <button class="sum-chip" data-filter-role="employer">' + esc(ui('adm.chipEmployer', { n: employers })) + '</button>' +
      ' · <button class="sum-chip" data-filter-role="admin">' + esc(ui('adm.chipAdmin', { n: admins })) + '</button>' +
      ' · <button class="sum-chip' + (blocked ? ' is-on' : '') + '" data-filter-status="blocked">' + esc(ui('adm.chipBlocked', { n: blocked })) + '</button>';
    box.querySelectorAll('[data-filter-role]').forEach(function (b) {
      b.addEventListener('click', function () {
        role = b.getAttribute('data-filter-role');
        document.getElementById('roleFilter').value = role;
        reload();
      });
    });
    const sb = box.querySelector('[data-filter-status]');
    if (sb) sb.addEventListener('click', function () {
      uState.status = uState.status === 'blocked' ? '' : 'blocked';
      document.getElementById('statusFilter').value = uState.status;
      reload();
    });
    bind();
  }

  async function reload() {
    const params = [];
    if (role) params.push('role=' + role);
    const q = document.getElementById('userSearch').value.trim();
    if (q) params.push('q=' + encodeURIComponent(q));
    const res = await api('/admin/users' + (params.length ? '?' + params.join('&') : ''));
    paint(res.users || []);
  }
  function bind() {
    document.querySelectorAll('[data-block]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const id = b.getAttribute('data-block');
        const prev = b.getAttribute('data-status') === 'blocked' ? 'blocked' : 'active';
        const next = prev === 'blocked' ? 'active' : 'blocked';
        await api('/admin/users/' + id, { method: 'PATCH', body: { status: next } });
        toast(next === 'blocked' ? ui('adm.userBlocked') : ui('adm.userActivated'), 'success', {
          action: ui('adm.undo'),
          onAction: async function () {
            await api('/admin/users/' + id, { method: 'PATCH', body: { status: prev } });
            toast(ui('adm.backToPrev'), 'success');
            reload();
          }
        });
        reload();
      });
    });
  }
  document.getElementById('roleFilter').addEventListener('change', function (e) { role = e.target.value; reload(); });
  document.getElementById('statusFilter').addEventListener('change', function (e) { uState.status = e.target.value; reload(); });
  document.getElementById('userSort').addEventListener('change', function (e) { uState.sort = e.target.value; reload(); });
  document.getElementById('usersCsv').addEventListener('click', async function () {
    const res = await api('/admin/users' + (role ? '?role=' + role : ''));
    const list = decorate(res.users || []);
    const rowsCsv = [['الاسم', 'البريد', 'النوع', 'المدينة', 'طلبات', 'إعلانات', 'الحالة', 'آخر دخول']].concat(list.map(function (u) {
      return [u.name, u.email, u.role === 'seeker' ? ui('adm.rSeeker') : u.role === 'employer' ? ui('adm.rEmployer') : ui('adm.rAdmin'), u.city || '',
        u.applications, u.jobs, u.status === 'blocked' ? ui('adm.stBlocked') : ui('adm.stActive'), u.lastLoginAt ? fmtDate(u.lastLoginAt) : ''];
    }));
    const body = rowsCsv.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = ui('adm.csvName');
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(ui('adm.csvExported', { n: arPhrase(list.length, ui('adm.wordUser1'), ui('adm.wordUser2'), ui('adm.wordUserMany')) }), 'success');
  });
  document.getElementById('userSearch').addEventListener('input', function () {
    clearTimeout(window.__ut);
    window.__ut = setTimeout(reload, 300);
  });
  paint(allUsers);
}

export async function adminJobsPage() {
  if (!guard()) return;
  const data = await api('/admin/jobs');

  const allJobs = data.jobs || [];
  const jState = { q: '', status: '' };

  main().innerHTML =
    '<h1>إدارة الإعلانات</h1>' + adminNav('/admin/jobs') +
    '<div class="card mb-2" style="background:var(--surface-2)"><div class="row" style="flex-wrap:wrap;gap:6px">' +
      '<input class="input" id="jobQ" placeholder="ابحث بعنوان الإعلان أو الشركة" style="max-width:260px" />' +
      '<select class="select" id="jobStatus" style="max-width:160px">' +
        '<option value="">كل الحالات</option><option value="published">منشور</option>' +
        '<option value="draft">مسودة</option><option value="closed">مقفول</option></select>' +
    '</div><div class="sum-note mt-1" id="jobsCount"></div></div>' +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>الإعلان</th><th>الشركة</th><th>الحالة</th><th>متقدمين</th><th>مشاهدات</th><th>تاريخ</th><th>إجراءات</th></tr></thead><tbody id="jobsBody">' +
      '' + '</tbody></table></div></div>';

  function jobRow(j) {
    return '<tr><td><a href="/jobs/' + esc(j.id) + '" data-link><strong>' + esc(j.title) + '</strong></a>' +
      '<div class="muted small">' + esc(j.city) + ' · ' + esc(LABELS.type[j.type]) + '</div></td>' +
      '<td class="small">' + esc(j.company ? j.company.name : '') + '</td>' +
      '<td>' + (j.status === 'published' ? '<span class="chip chip-brand">منشور</span>' :
        j.status === 'draft' ? '<span class="chip">مسودة</span>' : '<span class="chip chip-danger">مقفول</span>') + '</td>' +
      '<td>' + j.applicants + '</td><td>' + j.views + '</td>' +
      '<td class="small muted">' + fmtDate(j.createdAt) + '</td>' +
      '<td class="row">' + (j.status !== 'published' ? '<button class="btn btn-ghost btn-sm" data-mod="' + esc(j.id) + '" data-act="approve">نشر</button>' : '') +
      (j.status !== 'closed' ? '<button class="btn btn-ghost btn-sm" data-mod="' + esc(j.id) + '" data-act="close">إغلاق</button>' : '') +
      '</td></tr>';
  }

  function paintJobs() {
    const q = jState.q.trim().toLowerCase();
    const rows = allJobs.filter(function (j) {
      if (jState.status && j.status !== jState.status) return false;
      if (!q) return true;
      return (String(j.title) + ' ' + String((j.company && j.company.name) || '')).toLowerCase().indexOf(q) !== -1;
    });
    document.getElementById('jobsBody').innerHTML = rows.map(function (j) { return jobRow(j); }).join('') ||
      '<tr><td colspan="7" class="muted">مفيش إعلان يطابق الفلتر</td></tr>';
    const counts = { published: 0, draft: 0, closed: 0 };
    allJobs.forEach(function (j) { counts[j.status] = (counts[j.status] || 0) + 1; });
    const jb = document.getElementById('jobsCount');
    jb.innerHTML = '<span>الظاهر ' + rows.length + ' من ' + allJobs.length + '</span>' +
      ' · <button class="sum-chip" data-jstatus="published">منشور ' + counts.published + '</button>' +
      ' · <button class="sum-chip" data-jstatus="draft">مسودة ' + counts.draft + '</button>' +
      ' · <button class="sum-chip" data-jstatus="closed">مقفول ' + counts.closed + '</button>';
    jb.querySelectorAll('[data-jstatus]').forEach(function (b) {
      b.addEventListener('click', function () {
        jState.status = jState.status === b.getAttribute('data-jstatus') ? '' : b.getAttribute('data-jstatus');
        document.getElementById('jobStatus').value = jState.status;
        paintJobs();
      });
    });
    bindMod();
  }

  function bindMod() {
    document.querySelectorAll('[data-mod]').forEach(function (b) {
      b.addEventListener('click', async function () {
        await api('/admin/jobs/' + b.getAttribute('data-mod') + '/moderate', {
          method: 'POST', body: { action: b.getAttribute('data-act') }
        });
        toast('تم تنفيذ الإجراء', 'success');
        adminJobsPage();
      });
    });
  }

  document.getElementById('jobQ').addEventListener('input', function (e) { jState.q = e.target.value; paintJobs(); });
  document.getElementById('jobStatus').addEventListener('change', function (e) { jState.status = e.target.value; paintJobs(); });
  paintJobs();

  document.querySelectorAll('[data-mod]').forEach(function (b) {
    b.addEventListener('click', async function () {
      await api('/admin/jobs/' + b.getAttribute('data-mod') + '/moderate', {
        method: 'POST', body: { action: b.getAttribute('data-act') }
      });
      toast('تم تنفيذ الإجراء', 'success');
      adminJobsPage();
    });
  });
}

const AUDIT_LABELS = {
  register: 'تسجيل حساب', login: 'دخول', login_2fa: 'دخول بخطوتين', demo_login: 'دخول تجريبي',
  password_change: 'تغيير كلمة السر', '2fa_enabled': 'تشغيل التحقق بخطوتين', '2fa_disabled': 'إيقاف التحقق بخطوتين',
  profile_update: 'تحديث الملف', cv_upload: 'رفع سيرة ذاتية', generate_data: 'توليد بيانات',
  job_create: 'إعلان جديد', job_update: 'تعديل إعلان', job_delete: 'حذف إعلان',
  apply: 'تقديم على وظيفة', withdraw: 'سحب طلب', status_change: 'تغيير حالة طلب',
  company_create: 'شركة جديدة', company_update: 'تعديل شركة', company_verify: 'توثيق شركة',
  review: 'تقييم شركة', message: 'رسالة', report: 'بلاغ', admin_block: 'إيقاف مستخدم',
  admin_unblock: 'إلغاء إيقاف', job_moderate: 'مراجعة إعلان', ticket_reply: 'رد على تذكرة',
  role_update: 'تغيير صلاحية', seed: 'تهيئة بيانات',
  admin_user_update: 'تعديل مستخدم', admin_role_set: 'تعيين صلاحية', block_user: 'إيقاف مستخدم',
  account_delete: 'حذف حساب', avatar_upload: 'تغيير الصورة', cv_delete: 'حذف سيرة ذاتية',
  application_update: 'تحديث طلب', bulk_apply: 'تقديم جماعي', bulk_update: 'تحديث جماعي',
  company_review: 'مراجعة شركة', company_delete: 'حذف شركة', company_admin_update: 'تعديل شركة',
  job_close_instead_of_delete: 'قفل إعلان', job_copy_company: 'نسخ إعلان لشركة', job_duplicate: 'تكرار إعلان',
  job_question: 'سؤال على إعلان', job_answer: 'رد على سؤال', job_report: 'بلاغ على إعلان', job_review: 'تقييم إعلان',
  job_status: 'تغيير حالة إعلان', job_view: 'مشاهدة إعلان',
  interview_create: 'مقابلة جديدة', interview_update: 'تعديل مقابلة', interview_change_request: 'طلب تغيير مقابلة',
  offer_send: 'إرسال عرض', offer_response: 'رد على عرض', offer_cancel: 'إلغاء عرض', offer_sign: 'توقيع عرض',
  message_send: 'إرسال رسالة', message_delete: 'حذف رسالة', rate_experience: 'تقييم تجربة',
  saved_search_create: 'بحث محفوظ جديد', skill_test: 'اختبار مهارة', team_add: 'إضافة عضو فريق',
  ticket_create: 'تذكرة جديدة', backup_create: 'نسخة احتياطية', broadcast: 'إشعار عام',
  feature_toggle: 'تشغيل/إيقاف ميزة', moderate_approve: 'قبول إعلان', moderate_close: 'قفل إعلان'
};
function auditLabel(action) {
  return AUDIT_LABELS[action] || 'إجراء إداري';
}
const VALUE_LABELS = {
  active: 'نشط', blocked: 'موقوف', published: 'منشور', draft: 'مسودة', closed: 'مقفول',
  open: 'مفتوح', pending: 'قيد المراجعة', approved: 'مقبول', rejected: 'مرفوض',
  applied: 'متقدم', reviewing: 'قيد المراجعة', interview: 'مقابلة', offer: 'عرض', hired: 'تم التوظيف',
  withdrawn: 'مسحوب', true: 'تم', false: 'لم يتم'
};
function auditExtra(v) {
  if (v == null || v === '') return '—';
  const key = String(v).trim().toLowerCase();
  if (VALUE_LABELS[key]) return VALUE_LABELS[key];
  return String(v);
}

export async function auditPage() {
  if (!guard()) return;
  const data = await api('/admin/audit');
  const all = (data.audit || []).slice();
  const aState = { action: '', q: '' };

  const actions = [];
  all.forEach(function (a) { if (actions.indexOf(a.action) === -1) actions.push(a.action); });

  main().innerHTML =
    '<h1>سجل التغييرات</h1>' + adminNav('/admin/audit') +
    '<div class="card mb-2" style="background:var(--surface-2)"><div class="row" style="flex-wrap:wrap;gap:6px">' +
      '<select class="select" id="auditAction" style="max-width:190px"><option value="">كل الإجراءات</option>' +
        actions.map(function (a) { return '<option value="' + esc(a) + '">' + esc(auditLabel(a)) + '</option>'; }).join('') +
      '</select>' +
      '<input class="input" id="auditQ" placeholder="ابحث بالمستخدم أو التفاصيل" style="max-width:240px" />' +
      '<button class="btn btn-ghost btn-sm" id="auditCsv">تصدير CSV</button>' +
    '</div><div class="sum-note mt-1" id="auditCount"></div></div>' +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>الوقت</th><th>المستخدم</th><th>الإجراء</th><th>الكيان</th><th>تفاصيل</th></tr></thead>' +
      '<tbody id="auditBody"></tbody></table></div></div>';

  function dayKey(iso) {
    const d = new Date(iso);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function dayLabel(iso) {
    const d = new Date(iso); const now = new Date();
    const diff = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) -
      new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (diff === 0) return 'النهارده';
    if (diff === 1) return 'امبارح';
    return fmtDayShort(iso);
  }

  function filtered() {
    const q = aState.q.trim().toLowerCase();
    return all.filter(function (a) {
      if (aState.action && a.action !== aState.action) return false;
      if (!q) return true;
      return (String(a.actorName) + ' ' + String(a.extra || '') + ' ' + String(a.entity || '')).toLowerCase().indexOf(q) !== -1;
    });
  }

  function paint() {
    const list = filtered();
    let out = ''; let lastDay = null;
    list.forEach(function (a) {
      const k = dayKey(a.ts);
      if (k !== lastDay) {
        lastDay = k;
        out += '<tr class="day-row"><td colspan="5">' + esc(dayLabel(a.ts)) + '</td></tr>';
      }
      out += '<tr><td class="small nowrap">' + fmtDateTime(a.ts) + '</td>' +
        '<td class="small">' + esc(a.actorName) + '</td>' +
        '<td><span class="chip">' + esc(auditLabel(a.action)) + '</span></td>' +
        '<td class="small muted">' + esc(entityLabel(a.entity) || '—') + '</td>' +
        '<td class="small">' + esc(auditExtra(a.extra)) + '</td></tr>';
    });
    document.getElementById('auditBody').innerHTML = out ||
      '<tr><td colspan="5" class="muted">مفيش سجل يطابق الفلتر</td></tr>';
    document.getElementById('auditCount').textContent = 'الظاهر ' + list.length + ' من ' + all.length + ' في السجل';
  }

  function entityLabel(entity) {
    if (!entity) return '';
    if (entity === 'user') return 'مستخدم';
    if (entity === 'job') return 'إعلان';
    if (entity === 'company') return 'شركة';
    if (entity === 'application') return 'طلب';
    if (entity === 'system') return 'النظام';
    return 'سجل';
  }

  document.getElementById('auditAction').addEventListener('change', function (e) { aState.action = e.target.value; paint(); });
  document.getElementById('auditQ').addEventListener('input', function (e) { aState.q = e.target.value; paint(); });
  document.getElementById('auditCsv').addEventListener('click', function () {
    const list = filtered();
    const rowsCsv = [['الوقت', 'المستخدم', 'الإجراء', 'الكيان', 'تفاصيل']].concat(list.map(function (a) {
      return [fmtDateTime(a.ts), a.actorName, auditLabel(a.action), entityLabel(a.entity), auditExtra(a.extra)];
    }));
    const body = rowsCsv.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'سجل-التغييرات-وظفني.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('اتصدّر ' + arPhrase(list.length, 'سطر', 'سطرين', 'سطور'), 'success');
  });

  paint();
}

// ---------- إدارة الشركات والمراجعة والتذاكر والصلاحيات ----------

export async function managePage() {
  if (!guard()) return;
  const [companies, moderation, tickets, roles, traffic] = await Promise.all([
    api('/admin/companies'), api('/admin/moderation'), api('/admin/tickets'),
    api('/admin/roles'), api('/admin/traffic').catch(function () { return { days: [] }; })
  ]);

  main().innerHTML =
    '<h1>إدارة المنصة</h1>' +
    '<div class="grid grid-3 mt-2" style="align-items:start">' +
      '<div class="card"><h3 class="mb-1">مراجعة الإعلانات</h3>' +
        (moderation.pending.length ? moderation.pending.map(function (j) {
          return '<div style="padding:8px 0;border-top:1px solid var(--line)">' +
            '<strong class="small">' + esc(j.title) + '</strong>' +
            '<div class="muted small">' + esc(j.company) + ' · ' + esc(j.city) + '</div>' +
            '<div class="row mt-1"><button class="btn btn-primary btn-sm" data-approve="' + esc(j.id) + '">موافقة</button>' +
            '<button class="btn btn-ghost btn-sm" data-reject="' + esc(j.id) + '" style="color:var(--danger)">رفض</button></div></div>';
        }).join('') : '<p class="muted small">مفيش إعلانات مستنية مراجعة.</p>') +
      '</div>' +
      '<div class="card"><h3 class="mb-1">تذاكر وشكاوى</h3>' +
        '<div class="small muted mb-1">' + tickets.open + ' تذكرة مفتوحة · ' + tickets.reports.length + ' إبلاغ</div>' +
        (tickets.tickets.length ? tickets.tickets.slice(0, 6).map(function (t) {
          return '<div style="padding:8px 0;border-top:1px solid var(--line)">' +
            '<strong class="small">' + esc(t.subject) + '</strong>' +
            '<div class="muted small">' + esc(t.userName) + ' · ' + (t.status === 'open' ? 'مفتوحة' : t.status === 'pending' ? 'قيد المعالجة' : 'مقفولة') + '</div>' +
            '<button class="btn btn-outline btn-sm mt-1" data-reply="' + esc(t.id) + '">رد</button></div>';
        }).join('') : '<p class="muted small">مفيش تذاكر.</p>') +
      '</div>' +
      '<div class="card"><h3 class="mb-1">زيارات الموقع</h3>' +
        (traffic.days.length ? traffic.days.slice(-7).map(function (d) {
          return '<div class="row-between small" style="padding:4px 0"><span>' + esc(d.date) + '</span>' +
            '<span>' + d.views + ' مشاهدة · ' + d.visitors + ' زائر</span></div>';
        }).join('') : '<p class="muted small">مفيش بيانات لسه.</p>') +
      '</div>' +
    '</div>' +
    '<div class="card mt-2"><h3 class="mb-1">الشركات</h3>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>الشركة</th><th>المجال</th><th>إعلانات</th><th>موثقة</th><th>مراجعة قبل النشر</th><th></th></tr></thead><tbody>' +
        companies.companies.map(function (c) {
          return '<tr><td><strong>' + esc(c.name) + '</strong><div class="muted small">' + esc(c.city) + '</div></td>' +
            '<td class="small">' + esc(c.industry) + '</td><td>' + c.jobs + '</td>' +
            '<td>' + (c.verified ? '<span class="chip chip-brand">موثقة</span>' : '<span class="chip">—</span>') + '</td>' +
            '<td>' + (c.preModeration ? '<span class="chip chip-info">مفعّلة</span>' : '<span class="chip">مقفولة</span>') + '</td>' +
            '<td><button class="btn btn-ghost btn-sm" data-verify="' + esc(c.id) + '" data-on="' + (c.verified ? '1' : '0') + '">' +
              (c.verified ? 'إلغاء التوثيق' : 'توثيق') + '</button>' +
            '<button class="btn btn-ghost btn-sm" data-premod="' + esc(c.id) + '" data-on="' + (c.preModeration ? '1' : '0') + '">' +
              (c.preModeration ? 'إيقاف المراجعة' : 'تفعيل المراجعة') + '</button>' +
            '<button class="btn btn-ghost btn-sm" data-delcompany="' + esc(c.id) + '" style="color:var(--danger)">حذف</button></td></tr>';
        }).join('') +
      '</tbody></table></div></div>' +
    '<div class="card mt-2"><h3 class="mb-1">صلاحيات الإدارة</h3>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>الاسم</th><th>البريد</th><th>المستوى</th></tr></thead><tbody>' +
        roles.admins.map(function (a) {
          return '<tr><td>' + esc(a.name) + '</td><td class="small" dir="ltr">' + esc(a.email) + '</td>' +
            '<td><span class="chip">' + esc((roles.levels.filter(function (l) { return l.key === a.adminLevel; })[0] || {}).label || a.adminLevel) + '</span></td></tr>';
        }).join('') +
      '</tbody></table></div>' +
      '<button class="btn btn-outline btn-sm mt-2" id="addAdmin">تعيين أدمن جديد</button></div>';

  main().querySelectorAll('[data-approve]').forEach(function (b) {
    b.addEventListener('click', async function () {
      await api('/admin/jobs/' + b.getAttribute('data-approve') + '/review', { method: 'POST', body: { approve: true } });
      toast('اتنشر الإعلان', 'success');
      managePage();
    });
  });
  main().querySelectorAll('[data-reject]').forEach(function (b) {
    b.addEventListener('click', async function () {
      await api('/admin/jobs/' + b.getAttribute('data-reject') + '/review', { method: 'POST', body: { approve: false, note: 'مخالف لسياسة النشر' } });
      toast('اترفض الإعلان', 'success');
      managePage();
    });
  });
  main().querySelectorAll('[data-verify]').forEach(function (b) {
    b.addEventListener('click', async function () {
      await api('/admin/companies/' + b.getAttribute('data-verify'), { method: 'PATCH', body: { verified: b.getAttribute('data-on') !== '1' } });
      managePage();
    });
  });
  main().querySelectorAll('[data-premod]').forEach(function (b) {
    b.addEventListener('click', async function () {
      await api('/admin/companies/' + b.getAttribute('data-premod'), { method: 'PATCH', body: { preModeration: b.getAttribute('data-on') !== '1' } });
      managePage();
    });
  });
  main().querySelectorAll('[data-delcompany]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const ok = await confirmDialog('حذف الشركة', 'هتتشال الشركة وكل إعلاناتها وطلباتها. متأكد؟', 'حذف');
      if (!ok) return;
      try {
        await api('/admin/companies/' + b.getAttribute('data-delcompany'), { method: 'DELETE' });
        toast('اتحذفت الشركة', 'success');
        managePage();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
  main().querySelectorAll('[data-reply]').forEach(function (b) {
    b.addEventListener('click', function () {
      openModal({
        title: 'الرد على التذكرة',
        body: '<div class="field"><label>الرد</label><textarea class="textarea" id="ticketReply" rows="3"></textarea></div>' +
          '<div class="field"><label>الحالة</label><select class="select" id="ticketStatus">' +
          '<option value="pending">قيد المعالجة</option><option value="closed">مقفولة</option><option value="open">مفتوحة</option></select></div>',
        footer: '<button class="btn btn-primary" id="sendReply">إرسال</button><button class="btn btn-ghost" data-close>إلغاء</button>',
        onMount: function (root, close) {
          root.querySelector('#sendReply').addEventListener('click', async function () {
            try {
              await api('/admin/tickets/' + b.getAttribute('data-reply') + '/reply', {
                method: 'POST',
                body: { body: root.querySelector('#ticketReply').value, status: root.querySelector('#ticketStatus').value }
              });
              close();
              toast('اترسل الرد', 'success');
              managePage();
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  });

  document.getElementById('addAdmin').addEventListener('click', function () {
    openModal({
      title: 'تعيين أدمن',
      body: '<div class="field"><label>بريد المستخدم</label><input class="input" id="adminEmail" dir="ltr" /></div>' +
        '<div class="field"><label>المستوى</label><select class="select" id="adminLevel">' +
        '<option value="moderator">مشرف</option><option value="viewer">مشاهدة</option><option value="owner">مالك</option></select></div>',
      footer: '<button class="btn btn-primary" id="doAddAdmin">تعيين</button><button class="btn btn-ghost" data-close>إلغاء</button>',
      onMount: function (root, close) {
        root.querySelector('#doAddAdmin').addEventListener('click', async function () {
          try {
            await api('/admin/roles', {
              method: 'POST',
              body: { email: root.querySelector('#adminEmail').value, level: root.querySelector('#adminLevel').value }
            });
            close();
            toast('اتعين الأدمن', 'success');
            managePage();
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    });
  });
}
