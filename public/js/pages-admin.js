// ============================================================
// pages-admin.js — لوحة الإدارة: إحصائيات، مستخدمون، إعلانات،
// سجل التغييرات.
// ============================================================

import {
  state, api, esc, icon, avatar, badge, fmtDate, fmtDateTime, fmtRelative, fmtDayShort,
  LABELS, toast, openModal, confirmDialog, navigate, formData, arPhrase, dlFileName
} from './core.js';
import { t as ui, tPlural } from './i18n-keys.js';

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
    [['/admin', ui('adm.navOverview')], ['/admin/users', ui('adm.navUsers')], ['/admin/jobs', ui('adm.navJobs')], ['/admin/analytics', ui('adm.navAnalytics')], ['/admin/reports', ui('adm.navReports')], ['/admin/audit', ui('adm.navAudit')]]
      .map(function (i) {
        return '<a class="btn btn-sm ' + (active === i[0] ? 'btn-primary' : 'btn-ghost') + '"' +
          (active === i[0] ? ' data-active="1" aria-current="page"' : '') + ' href="' + i[0] + '" data-link>' + i[1] + '</a>';
      }).join('') +
    '</div>';
}

// صفحات الإدارة كانت بتحمّل بياناتها من غير أي معالجة خطأ: فشل الطلب = صفحة فاضية تمامًا.
function adminLoadFail(title, retry) {
  main().innerHTML = '<div class="empty"><h2>' + esc(title) + '</h2>' +
    '<p class="small muted">' + esc(ui('adm.listFail')) + '</p>' +
    '<button class="btn btn-primary btn-sm" id="admLoadRetry">' + esc(ui('adm.retry')) + '</button></div>';
  const r = document.getElementById('admLoadRetry');
  if (r) r.addEventListener('click', function () { r.disabled = true; retry(); });
}

export async function adminPage() {
  if (!guard()) return;
  let s;
  try {
    s = await api('/admin/stats');
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('adm.statsErr')) + '</h2><p>' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="statsRetry">' + esc(ui('adm.retry')) + '</button></div>';
    const r = document.getElementById('statsRetry');
    if (r) r.addEventListener('click', function () { adminPage(); });
    return;
  }
  const cityRows = Object.keys(s.byCity).map(function (k) { return { k: k, v: s.byCity[k] }; })
    .sort(function (a, b) { return b.v - a.v; });
  const maxCity = Math.max.apply(null, cityRows.map(function (r) { return r.v; }).concat([1]));

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('adm.panel')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('adm.seededAt', { t: fmtDateTime(s.seededAt) })) + '</p></div>' +
      '<div class="row"><button class="btn btn-outline btn-sm" id="broadcastBtn">' + esc(ui('adm.broadcast')) + '</button>' +
      '<button class="btn btn-outline btn-sm" id="exportUsersBtn">' + esc(ui('adm.exportUsers')) + '</button>' +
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
      '<div class="card"><h3>' + esc(ui('adm.byCity')) + '</h3>' +
        (cityRows.length ? '<div class="funnel">' + cityRows.map(function (r) {
          return '<div class="funnel-row"><span>' + esc(r.k) + '</span>' +
            '<div class="funnel-bar" style="width:' + Math.round((r.v / maxCity) * 100) + '%"></div>' +
            '<strong>' + r.v + '</strong></div>';
        }).join('') + '</div>' : '<p class="small muted">' + esc(ui('adm.noPublishedJobs')) + '</p>') + '</div>' +
      '<div class="card"><h3>' + esc(ui('adm.byType')) + '</h3>' +
        (Object.keys(s.byType).length ? '<div class="funnel">' + Object.keys(s.byType).map(function (k) {
          const max = Math.max.apply(null, Object.values(s.byType).concat([1]));
          // نوع غير معروف مايتسرّبش ككود إنجليزي على الشاشة
          return '<div class="funnel-row"><span>' + esc(LABELS.type[k] || ui('adm.otherType')) + '</span>' +
            '<div class="funnel-bar" style="width:' + Math.round((s.byType[k] / max) * 100) + '%"></div>' +
            '<strong>' + s.byType[k] + '</strong></div>';
        }).join('') + '</div>' : '<p class="small muted">' + esc(ui('adm.noPublishedJobs')) + '</p>') + '</div>' +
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
          const text = root.querySelector('#bcText').value.trim();
          // نص فاضي = السيرفر بيرفض، وكان الزرار بيسكت خالص من غير أي رسالة
          if (!text) { toast(ui('adm.bcEmpty'), 'error'); root.querySelector('#bcText').focus(); return; }
          try {
            const res = await api('/admin/broadcast', {
              method: 'POST',
              body: { text: text, role: root.querySelector('#bcRole').value }
            });
            close();
            toast(ui('adm.bcSent', { n: arPhrase(res.sent, ui('adm.wordUser1'), ui('adm.wordUser2'), ui('adm.wordUserMany')) }), 'success');
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    });
  });

  document.getElementById('reseedBtn').addEventListener('click', async function () {
    const btn = document.getElementById('reseedBtn');
    if (!(await confirmDialog(ui('adm.reseedTitle'), ui('adm.reseedBody'), ui('adm.reseedTitle')))) return;
    // إعادة الزرع بتمسح كل حاجة — لو فشلت لازم تقول، والزرار مايفضلش يتداس عليه تاني في سكوت
    btn.disabled = true;
    try {
      await api('/admin/reseed', { method: 'POST' });
      toast(ui('adm.reseedDone'), 'success');
      try { window.__wz.refreshHeader(); } catch (e) { /* الهيدر هيتحدّث مع الرسم */ }
      adminPage();
    } catch (err) {
      btn.disabled = false;
      toast(err.message || ui('adm.reseedFailed'), 'error');
    }
  });

  // تصدير المستخدمين: قبل كده كان لينك عادي، ولو الطلب فشل الصفحة كلها تتستبدل بـJSON خام
  document.getElementById('exportUsersBtn').addEventListener('click', async function () {
    const btn = document.getElementById('exportUsersBtn');
    btn.disabled = true;
    try {
      const res = await fetch('/api/admin/export/users', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(ui('adm.exportFailed'));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'users.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast(ui('adm.exportDone'), 'success');
    } catch (err) {
      const msg = String(err && err.message || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('adm.exportFailed'), 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

export async function usersPage() {
  if (!guard()) return;
  let role = '';
  let data;
  try {
    data = await api('/admin/users' + (role ? '?role=' + role : ''));
  } catch (err) {
    return adminLoadFail(ui('adm.navUsers'), usersPage);
  }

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
    let res;
    try {
      res = await api('/admin/users' + (params.length ? '?' + params.join('&') : ''));
    } catch (err) {
      // قبل كده: فشل تحميل القائمة (بحث أو فلتر) كان بيسيب الجدول زي ما هو من غير أي رسالة
      const m = String((err && err.message) || '');
      const body = document.getElementById('usersBody');
      if (body) {
        body.innerHTML = '<tr><td colspan="7" class="muted">' + esc(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.listFail')) +
          ' <button class="btn btn-ghost btn-sm" id="usersRetry">' + esc(ui('adm.retry')) + '</button></td></tr>';
        const r = document.getElementById('usersRetry');
        if (r) r.addEventListener('click', function () { r.disabled = true; reload(); });
      }
      return;
    }
    paint(res.users || []);
  }
  function bind() {
    document.querySelectorAll('[data-block]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const id = b.getAttribute('data-block');
        const prev = b.getAttribute('data-status') === 'blocked' ? 'blocked' : 'active';
        const next = prev === 'blocked' ? 'active' : 'blocked';
        if (b.disabled) return; // دبل كليك كان بيبعت الإيقاف مرتين
        b.disabled = true;
        try {
          await api('/admin/users/' + id, { method: 'PATCH', body: { status: next } });
        } catch (err) {
          // قبل كده: فشل الإيقاف كان بيعدّي من غير أي رسالة والزرار يفضل شكله عادي
          const m = String((err && err.message) || '');
          toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.userStatusFail'), 'error');
          b.disabled = false;
          return;
        }
        toast(next === 'blocked' ? ui('adm.userBlocked') : ui('adm.userActivated'), 'success', {
          action: ui('adm.undo'),
          onAction: async function () {
            try {
              await api('/admin/users/' + id, { method: 'PATCH', body: { status: prev } });
            } catch (err) {
              const m = String((err && err.message) || '');
              toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.userStatusFail'), 'error');
              return;
            }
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
    // التصدير كان بيتجاهل البحث والفلتر، فالملف يطلع مختلف عن اللي على الشاشة
    const params = [];
    if (role) params.push('role=' + role);
    const qNow = document.getElementById('userSearch').value.trim();
    if (qNow) params.push('q=' + encodeURIComponent(qNow));
    const res = await api('/admin/users' + (params.length ? '?' + params.join('&') : ''));
    const list = decorate(res.users || []);
    const rowsCsv = [[ui('adm.colName'), ui('adm.colEmail'), ui('adm.colRole'), ui('adm.colCity'), ui('adm.colApps'), ui('adm.colJobs'), ui('adm.colStatus'), ui('adm.colLastLogin')]].concat(list.map(function (u) {
      return [u.name, u.email, u.role === 'seeker' ? ui('adm.rSeeker') : u.role === 'employer' ? ui('adm.rEmployer') : ui('adm.rAdmin'), u.city || '',
        u.applications, u.jobs, u.status === 'blocked' ? ui('adm.stBlocked') : ui('adm.stActive'), u.lastLoginAt ? fmtDate(u.lastLoginAt) : ''];
    }));
    const body = rowsCsv.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = dlFileName(ui('adm.csvName'), 'wazefni-users.csv');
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
  let data;
  try {
    data = await api('/admin/jobs');
  } catch (err) {
    return adminLoadFail(ui('adm.jobsTitle'), adminJobsPage);
  }

  const allJobs = data.jobs || [];
  const jState = { q: '', status: '' };

  main().innerHTML =
    '<h1>' + esc(ui('adm.jobsTitle')) + '</h1>' + adminNav('/admin/jobs') +
    '<div class="card mb-2" style="background:var(--surface-2)"><div class="row" style="flex-wrap:wrap;gap:6px">' +
      '<input class="input" id="jobQ" placeholder="' + esc(ui('adm.jobSearch')) + '" style="max-width:260px" />' +
      '<select class="select" id="jobStatus" style="max-width:160px">' +
        '<option value="">' + esc(ui('adm.allJobStatuses')) + '</option><option value="published">' + esc(ui('adm.stPublished')) + '</option>' +
        '<option value="draft">' + esc(ui('adm.stDraft')) + '</option><option value="closed">' + esc(ui('adm.stClosed')) + '</option></select>' +
    '</div><div class="sum-note mt-1" id="jobsCount"></div></div>' +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>' + esc(ui('adm.thJob')) + '</th><th>' + esc(ui('adm.thCompany')) + '</th><th>' + esc(ui('adm.thStatus')) + '</th><th>' + esc(ui('adm.thApplicants')) + '</th><th>' + esc(ui('adm.thViews')) + '</th><th>' + esc(ui('adm.thDate')) + '</th><th>' + esc(ui('adm.thActions')) + '</th></tr></thead><tbody id="jobsBody">' +
      '' + '</tbody></table></div></div>';

  function jobRow(j) {
    return '<tr><td><a href="/jobs/' + esc(j.id) + '" data-link><strong>' + esc(j.title) + '</strong></a>' +
      '<div class="muted small">' + esc(j.city) + ' · ' + esc(LABELS.type[j.type]) + '</div></td>' +
      '<td class="small">' + esc(j.company ? j.company.name : '') + '</td>' +
      '<td>' + (j.status === 'published' ? '<span class="chip chip-brand">' + esc(ui('adm.stPublished')) + '</span>' :
        j.status === 'draft' ? '<span class="chip">' + esc(ui('adm.stDraft')) + '</span>' : '<span class="chip chip-danger">' + esc(ui('adm.stClosed')) + '</span>') + '</td>' +
      '<td>' + j.applicants + '</td><td>' + j.views + '</td>' +
      '<td class="small muted">' + fmtDate(j.createdAt) + '</td>' +
      '<td class="row">' + (j.status !== 'published' ? '<button class="btn btn-ghost btn-sm" data-mod="' + esc(j.id) + '" data-act="approve">' + esc(ui('adm.publish')) + '</button>' : '') +
      (j.status !== 'closed' ? '<button class="btn btn-ghost btn-sm" data-mod="' + esc(j.id) + '" data-act="close" data-apps="' + j.applicants + '">' + esc(ui('adm.closeJob')) + '</button>' : '') +
      '<button class="btn btn-ghost btn-sm" data-deljob="' + esc(j.id) + '" data-apps="' + j.applicants + '" style="color:var(--danger)">' + esc(ui('adm.deleteJob')) + '</button>' +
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
      '<tr><td colspan="7" class="muted">' + esc(ui('adm.noJobMatch')) + '</td></tr>';
    const counts = { published: 0, draft: 0, closed: 0 };
    allJobs.forEach(function (j) { counts[j.status] = (counts[j.status] || 0) + 1; });
    const jb = document.getElementById('jobsCount');
    jb.innerHTML = '<span>' + esc(ui('adm.shownOf', { a: rows.length, b: allJobs.length })) + '</span>' +
      ' · <button class="sum-chip" data-jstatus="published">' + esc(ui('adm.chipPublished', { n: counts.published })) + '</button>' +
      ' · <button class="sum-chip" data-jstatus="draft">' + esc(ui('adm.chipDraft', { n: counts.draft })) + '</button>' +
      ' · <button class="sum-chip" data-jstatus="closed">' + esc(ui('adm.chipClosed', { n: counts.closed })) + '</button>';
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
        const act = b.getAttribute('data-act');
        // قفل الإعلان بيسحب الطلبات الشغالة نهائيًا — كان بكليك واحد من غير أي تحذير
        if (act === 'close') {
          const apps = Number(b.getAttribute('data-apps') || 0);
          const ok = await confirmDialog(ui('adm.closeJobTitle'), apps ? ui('adm.closeJobBodyN', { n: apps }) : ui('adm.closeJobBody'), ui('adm.closeJob'));
          if (!ok) return;
        }
        try {
          const res = await api('/admin/jobs/' + b.getAttribute('data-mod') + '/moderate', {
            method: 'POST', body: { action: act }
          });
          toast(act === 'close' && res && res.withdrawn ? ui('adm.closeJobDoneN', { n: res.withdrawn }) : ui('adm.actionDone'), 'success');
          adminJobsPage();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
    document.querySelectorAll('[data-deljob]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const apps = Number(b.getAttribute('data-apps') || 0);
        const ok = await confirmDialog(ui('adm.delJobTitle'), apps ? ui('adm.delJobBodyN', { n: apps }) : ui('adm.delJobBody'), ui('adm.deleteJob'));
        if (!ok) return;
        try {
          const res = await api('/admin/jobs/' + b.getAttribute('data-deljob'), { method: 'DELETE' });
          toast(ui('adm.delJobDone', { n: (res && res.removedApplications) || 0 }), 'success');
          adminJobsPage();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  document.getElementById('jobQ').addEventListener('input', function (e) { jState.q = e.target.value; paintJobs(); });
  document.getElementById('jobStatus').addEventListener('change', function (e) { jState.status = e.target.value; paintJobs(); });
  paintJobs();

}

function auditLabel(action) {
  const k = 'adm.act.' + action;
  const v = ui(k);
  return v === k ? ui('adm.actOther') : v;
}
function auditExtra(v) {
  if (v == null || v === '') return '—';
  const key = String(v).trim().toLowerCase();
  const label = ui('adm.val.' + key);
  if (label !== 'adm.val.' + key) return label;
  return String(v);
}

export async function auditPage() {
  if (!guard()) return;
  let data;
  try {
    data = await api('/admin/audit');
  } catch (err) {
    return adminLoadFail(ui('adm.auditTitle'), auditPage);
  }
  // السيرفر بيرجّع آخر ٢٠٠ بس — بنحتفظ بالإجمالي الحقيقي عشان العدّاد مايكدبش
  let all = (data.audit || []).slice();
  let totalAll = data.total || all.length;
  const aState = { action: '', q: '', from: '', to: '' };

  const actions = [];
  all.forEach(function (a) { if (actions.indexOf(a.action) === -1) actions.push(a.action); });

  main().innerHTML =
    '<h1>' + esc(ui('adm.auditTitle')) + '</h1>' + adminNav('/admin/audit') +
    '<div class="card mb-2" style="background:var(--surface-2)"><div class="row" style="flex-wrap:wrap;gap:6px">' +
      '<select class="select" id="auditAction" style="max-width:190px"><option value="">' + esc(ui('adm.allActions')) + '</option>' +
        actions.map(function (a) { return '<option value="' + esc(a) + '">' + esc(auditLabel(a)) + '</option>'; }).join('') +
      '</select>' +
      '<input class="input" id="auditQ" placeholder="' + esc(ui('adm.auditSearch')) + '" style="max-width:240px" />' +
      '<input class="input" id="auditFrom" type="date" style="max-width:160px" title="' + esc(ui('adm.auditFrom')) + '" />' +
      '<input class="input" id="auditTo" type="date" style="max-width:160px" title="' + esc(ui('adm.auditTo')) + '" />' +
      '<button class="btn btn-ghost btn-sm" id="auditReset">' + esc(ui('adm.auditReset')) + '</button>' +
      '<button class="btn btn-ghost btn-sm" id="auditCsv">' + esc(ui('adm.exportCsv')) + '</button>' +
    '</div><div class="sum-note mt-1" id="auditCount"></div></div>' +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>' + esc(ui('adm.thTime')) + '</th><th>' + esc(ui('adm.thActor')) + '</th><th>' + esc(ui('adm.thAction')) + '</th><th>' + esc(ui('adm.thEntity')) + '</th><th>' + esc(ui('adm.thDetails')) + '</th></tr></thead>' +
      '<tbody id="auditBody"></tbody></table></div></div>';

  function dayKey(iso) {
    const d = new Date(iso);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function dayLabel(iso) {
    const d = new Date(iso); const now = new Date();
    const diff = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) -
      new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (diff === 0) return ui('adm.today');
    if (diff === 1) return ui('adm.yesterday');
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
      '<tr><td colspan="5" class="muted">' + esc(ui('adm.noAuditMatch')) + '</td></tr>';
    document.getElementById('auditCount').textContent = ui('adm.auditCount', { a: list.length, b: totalAll }) +
      (totalAll > all.length ? ' · ' + ui('adm.auditTruncated', { n: all.length }) : '');
  }

  function entityLabel(entity) {
    if (!entity) return '';
    if (entity === 'user') return ui('adm.entUser');
    if (entity === 'job') return ui('adm.entJob');
    if (entity === 'company') return ui('adm.entCompany');
    if (entity === 'application') return ui('adm.entApp');
    if (entity === 'system') return ui('adm.entSystem');
    return ui('adm.entLog');
  }

  document.getElementById('auditAction').addEventListener('change', function (e) { aState.action = e.target.value; paint(); });
  document.getElementById('auditQ').addEventListener('input', function (e) { aState.q = e.target.value; paint(); });
  // فلتر التاريخ كان موجود في السيرفر من غير أي واجهة — بقى له خانتين من/إلى
  // رقم الطلب: تغييرين سريعين كانوا ممكن يخلّوا رد قديم يوصل بعد الجديد ويرسم نتيجة غلط
  let auditSeq = 0;
  async function reloadAudit() {
    const mySeq = ++auditSeq;
    const params = [];
    if (aState.from) params.push('from=' + encodeURIComponent(aState.from));
    if (aState.to) params.push('to=' + encodeURIComponent(aState.to));
    let res;
    try {
      res = await api('/admin/audit' + (params.length ? '?' + params.join('&') : ''));
    } catch (err) {
      if (mySeq !== auditSeq) return;
      // قبل كده: فشل الفلترة كان بيسيب الجدول على نتايج قديمة من غير أي رسالة
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.listFail'), 'error');
      return;
    }
    if (mySeq !== auditSeq) return;
    all = (res.audit || []).slice();
    totalAll = res.total || all.length;
    paint();
  }
  document.getElementById('auditFrom').addEventListener('change', function (e) {
    aState.from = e.target.value;
    if (aState.to && aState.from && aState.from > aState.to) { toast(ui('adm.auditRangeBad'), 'error'); return; }
    reloadAudit();
  });
  document.getElementById('auditTo').addEventListener('change', function (e) {
    aState.to = e.target.value;
    if (aState.from && aState.to && aState.from > aState.to) { toast(ui('adm.auditRangeBad'), 'error'); return; }
    reloadAudit();
  });
  document.getElementById('auditReset').addEventListener('click', function () {
    aState.from = ''; aState.to = ''; aState.q = ''; aState.action = '';
    document.getElementById('auditFrom').value = '';
    document.getElementById('auditTo').value = '';
    document.getElementById('auditQ').value = '';
    document.getElementById('auditAction').value = '';
    reloadAudit();
  });
  document.getElementById('auditCsv').addEventListener('click', function () {
    const list = filtered();
    // قبل كده كان بينزّل ملف فيه العناوين بس من غير أي تنبيه
    if (!list.length) { toast(ui('adm.actEmptyCsv'), 'error'); return; }
    const rowsCsv = [[ui('adm.thTime'), ui('adm.thActor'), ui('adm.thAction'), ui('adm.thEntity'), ui('adm.thDetails')]].concat(list.map(function (a) {
      return [fmtDateTime(a.ts), a.actorName, auditLabel(a.action), entityLabel(a.entity), auditExtra(a.extra)];
    }));
    const body = rowsCsv.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = dlFileName(ui('adm.auditCsvName'), 'wazefni-audit.csv');
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(ui('adm.auditExported', { n: arPhrase(list.length, ui('adm.wordLine1'), ui('adm.wordLine2'), ui('adm.wordLineMany')) }), 'success');
  });

  paint();
}

// ---------- إدارة الشركات والمراجعة والتذاكر والصلاحيات ----------

export async function reportsPage() {
  if (!guard()) return;
  let data;
  try {
    data = await api('/admin/reports');
  } catch (err) {
    return adminLoadFail(ui('adm.rpTitle'), reportsPage);
  }
  const all = data.reports || [];
  let filter = 'open';
  const REASON_ICON = { 'معلومات مضللة': '⚠️', 'وظيفة وهمية': '🚫', 'محتوى غير لائق': '🔞', 'طلب فلوس من المتقدم': '💸', 'أخرى': '❓' };

  function chip(st) {
    if (st === 'resolved') return '<span class="chip chip-brand">' + esc(ui('adm.rpStResolved')) + '</span>';
    if (st === 'dismissed') return '<span class="chip">' + esc(ui('adm.rpStDismissed')) + '</span>';
    return '<span class="chip chip-danger">' + esc(ui('adm.rpStOpen')) + '</span>';
  }

  function rows() {
    const list = filter === 'all' ? all : all.filter(function (r) { return (r.status || 'open') === filter; });
    if (!list.length) {
      return '<p class="muted small">' + esc(filter === 'open'
        ? (all.length ? ui('adm.rpNoOpen') : ui('adm.rpNone'))
        : ui('adm.rpNoRows')) + '</p>';
    }
    return '<div class="table-wrap"><table class="table"><thead><tr><th>' + esc(ui('adm.rpJob')) + '</th><th>' + esc(ui('adm.rpReason')) + '</th><th>' + esc(ui('adm.rpReporter')) + '</th><th>' + esc(ui('adm.rpWhen')) + '</th><th>' + esc(ui('adm.rpState')) + '</th><th></th></tr></thead><tbody>' +
      list.map(function (r) {
        const job = r.job;
        return '<tr>' +
          '<td>' + (job
            ? '<a href="/jobs/' + esc(job.id) + '" target="_blank" rel="noopener"><strong>' + esc(job.title) + '</strong></a>' +
              '<div class="small muted">' + esc(job.status === 'published' ? ui('adm.rpJobLive') : ui('adm.rpJobNotLive')) + '</div>'
            : '<span class="muted small">' + esc(ui('adm.rpJobGone')) + '</span>') + '</td>' +
          '<td class="small">' + (REASON_ICON[r.reason] || '❓') + ' ' + esc(r.reason || '') +
            (r.note ? '<div class="muted small">' + esc(r.note) + '</div>' : '') + '</td>' +
          '<td class="small">' + esc((r.reporter && r.reporter.name) || ui('adm.rpUnknown')) + '</td>' +
          '<td class="small">' + esc(fmtDate(r.createdAt)) + '</td>' +
          '<td>' + chip(r.status || 'open') + (r.handledAt ? '<div class="small muted">' + esc(fmtDate(r.handledAt)) + '</div>' : '') + '</td>' +
          '<td class="small">' +
            (job && job.status === 'published' ? '<button class="btn btn-ghost btn-sm" data-closejob="' + esc(r.id) + '" data-job="' + esc(job.id) + '" style="color:var(--danger)">' + esc(ui('adm.rpCloseJob')) + '</button>' : '') +
            ((r.status || 'open') === 'open'
              ? '<button class="btn btn-ghost btn-sm" data-resolve="' + esc(r.id) + '">' + esc(ui('adm.rpResolve')) + '</button>' +
                '<button class="btn btn-ghost btn-sm" data-dismiss="' + esc(r.id) + '">' + esc(ui('adm.rpDismiss')) + '</button>'
              : '<button class="btn btn-ghost btn-sm" data-reopen="' + esc(r.id) + '">' + esc(ui('adm.rpReopen')) + '</button>') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  const openCount = all.filter(function (r) { return (r.status || 'open') === 'open'; }).length;
  main().innerHTML =
    '<h1>' + esc(ui('adm.rpTitle')) + '</h1>' +
    adminNav('/admin/reports') +
    '<p class="muted">' + esc(openCount === 0
      ? ui('adm.rpSubZero', { t: all.length })
      : ui('adm.rpSub', { n: tPlural('adm.rpUnit', openCount), t: all.length })) + '</p>' +
    '<div class="row mb-2" style="gap:8px;flex-wrap:wrap">' +
      '<select class="select" id="rpFilter" style="max-width:220px">' +
        '<option value="open">' + esc(ui('adm.rpFilterOpen')) + '</option>' +
        '<option value="all">' + esc(ui('adm.rpFilterAll')) + '</option>' +
        '<option value="resolved">' + esc(ui('adm.rpFilterResolved')) + '</option>' +
        '<option value="dismissed">' + esc(ui('adm.rpFilterDismissed')) + '</option>' +
      '</select></div>' +
    '<div class="card" id="rpBox">' + rows() + '</div>';

  function reload() { reportsPage(); }

  async function act(repId, status, extra) {
    try {
      await api('/admin/reports/' + repId, { method: 'PATCH', body: Object.assign({ status: status }, extra || {}) });
      return true;
    } catch (err) { toast(err.message, 'error'); return false; }
  }

  document.getElementById('rpFilter').addEventListener('change', function (e) {
    filter = e.target.value;
    document.getElementById('rpBox').innerHTML = rows();
    bind();
  });

  function bind() {
    document.querySelectorAll('[data-resolve]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!(await confirmDialog(ui('adm.rpResolveTitle'), ui('adm.rpResolveBody'), ui('adm.rpResolve')))) return;
        if (await act(b.getAttribute('data-resolve'), 'resolved')) { toast(ui('adm.rpResolvedToast'), 'success'); reload(); }
      });
    });
    document.querySelectorAll('[data-dismiss]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!(await confirmDialog(ui('adm.rpDismissTitle'), ui('adm.rpDismissBody'), ui('adm.rpDismiss')))) return;
        if (await act(b.getAttribute('data-dismiss'), 'dismissed')) { toast(ui('adm.rpDismissedToast'), 'success'); reload(); }
      });
    });
    document.querySelectorAll('[data-reopen]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (await act(b.getAttribute('data-reopen'), 'open')) { toast(ui('adm.rpReopenedToast'), 'success'); reload(); }
      });
    });
    document.querySelectorAll('[data-closejob]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!(await confirmDialog(ui('adm.rpCloseJobTitle'), ui('adm.rpCloseJobBody'), ui('adm.rpCloseJob')))) return;
        try {
          await api('/admin/jobs/' + b.getAttribute('data-job') + '/moderate', { method: 'POST', body: { action: 'close' } });
        } catch (err) { toast(err.message, 'error'); return; }
        // الإعلان اتقفل، فالإبلاغ خلص كمان
        await act(b.getAttribute('data-closejob'), 'resolved', { note: ui('adm.rpClosedNote') });
        toast(ui('adm.rpCloseJobToast'), 'success');
        reload();
      });
    });
  }
  bind();
}

// مكان التمرير قبل إعادة الرسم: كل إجراء كان بيرجّع الصفحة لأولها
let mpScroll = 0;
function rerenderManage() { mpScroll = window.scrollY; managePage(); }

// منع الدبل كليك: كل زرار إجراء بيتقفل وقت الإرسال ويرجع شغال لو فشل
function runOnce(btn, work) {
  if (!btn || btn.getAttribute('aria-busy') === 'true') return;
  btn.setAttribute('aria-busy', 'true');
  btn.disabled = true;
  Promise.resolve().then(work).catch(function () {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
  });
}

export async function managePage() {
  if (!guard()) return;
  let companies, moderation, tickets, roles, traffic;
  try {
    const res = await Promise.all([
      api('/admin/companies'), api('/admin/moderation'), api('/admin/tickets'),
      api('/admin/roles'), api('/admin/traffic').catch(function () { return { days: [] }; })
    ]);
    companies = res[0]; moderation = res[1]; tickets = res[2]; roles = res[3]; traffic = res[4];
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('adm.mpLoadFail')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('adm.mpLoadFailBody')) + '</p>' +
      '<button class="btn btn-primary" id="mpRetry" data-retry>' + esc(ui('adm.retry')) + '</button></div>';
    const r = document.getElementById('mpRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; managePage(); });
    return;
  }

  main().innerHTML =
    '<h1>' + esc(ui('adm.mpTitle')) + '</h1>' +
    '<div class="grid grid-3 mt-2" style="align-items:start">' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('adm.mpReview')) + '</h3>' +
        (moderation.pending.length ? moderation.pending.map(function (j) {
          return '<div style="padding:8px 0;border-top:1px solid var(--line)">' +
            '<strong class="small">' + esc(j.title) + '</strong>' +
            '<div class="muted small">' + esc(j.company) + ' · ' + esc(j.city) + '</div>' +
            '<div class="row mt-1"><button class="btn btn-primary btn-sm" data-approve="' + esc(j.id) + '">' + esc(ui('adm.mpApprove')) + '</button>' +
            '<button class="btn btn-ghost btn-sm" data-reject="' + esc(j.id) + '" style="color:var(--danger)">' + esc(ui('adm.mpReject')) + '</button></div></div>';
        }).join('') : '<p class="muted small">' + esc(ui('adm.mpNoPending')) + '</p>') +
      '</div>' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('adm.mpTickets')) + '</h3>' +
        '<div class="small muted mb-1">' + esc(ui('adm.mpTicketsSub', { n: tickets.open, r: tickets.reports.length })) + '</div>' +
        (tickets.tickets.length ? '<div style="max-height:320px;overflow:auto">' + tickets.tickets.map(function (t) {
          return '<div style="padding:8px 0;border-top:1px solid var(--line)">' +
            '<strong class="small">' + esc(t.subject) + '</strong>' +
            '<div class="muted small">' + esc(t.userName) + ' · ' + (t.status === 'open' ? ui('adm.stOpen') : t.status === 'pending' ? ui('adm.stPending') : ui('adm.stTicketClosed')) + '</div>' +
            '<button class="btn btn-outline btn-sm mt-1" data-reply="' + esc(t.id) + '">' + esc(ui('adm.mpReply')) + '</button></div>';
        }).join('') + '</div>' + (tickets.tickets.length > 6 ? '<p class="small muted mb-0 mt-1">' + esc(ui('adm.mpTicketsAll', { n: tickets.tickets.length })) + '</p>' : '')
          : '<p class="muted small">' + esc(ui('adm.mpNoTickets')) + '</p>') +
      '</div>' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('adm.mpTraffic')) + '</h3>' +
        (traffic.days.length ? (function () {
          const last = traffic.days.slice(-7);
          const maxV = Math.max.apply(null, last.map(function (d) { return d.views || 0; }).concat([1]));
          return last.map(function (d) {
            return '<div style="padding:4px 0"><div class="row-between small"><span>' + esc(d.date) + '</span>' +
              '<span>' + esc(ui('adm.mpTrafficRow', { v: d.views, u: d.visitors })) + '</span></div>' +
              '<div style="background:var(--line);height:6px;border-radius:6px;overflow:hidden;margin-top:3px">' +
                (d.views ? '<div style="width:' + Math.max(4, Math.round(((d.views || 0) / maxV) * 100)) + '%;height:100%;background:var(--brand)"></div>' : '') +
              '</div></div>';
          }).join('');
        })() : '<p class="muted small">' + esc(ui('adm.mpNoTraffic')) + '</p>') +
      '</div>' +
    '</div>' +
    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('adm.mpCompanies')) + '</h3>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>' + esc(ui('adm.thCompany')) + '</th><th>' + esc(ui('adm.mpIndustry')) + '</th><th>' + esc(ui('adm.kJobs')) + '</th><th>' + esc(ui('adm.mpVerifiedCol')) + '</th><th>' + esc(ui('adm.mpPreModCol')) + '</th><th></th></tr></thead><tbody>' +
        companies.companies.map(function (c) {
          return '<tr><td><strong>' + esc(c.name) + '</strong><div class="muted small">' + esc(c.city) + '</div></td>' +
            '<td class="small">' + esc(c.industry) + '</td><td>' + c.jobs + '</td>' +
            '<td>' + (c.verified ? '<span class="chip chip-brand">' + esc(ui('adm.mpVerified')) + '</span>' : '<span class="chip">—</span>') + '</td>' +
            '<td>' + (c.preModeration ? '<span class="chip chip-info">' + esc(ui('adm.mpOn')) + '</span>' : '<span class="chip">' + esc(ui('adm.mpOff')) + '</span>') + '</td>' +
            '<td><button class="btn btn-ghost btn-sm" data-verify="' + esc(c.id) + '" data-on="' + (c.verified ? '1' : '0') + '">' +
              (c.verified ? ui('adm.mpUnverify') : ui('adm.mpVerify')) + '</button>' +
            '<button class="btn btn-ghost btn-sm" data-premod="' + esc(c.id) + '" data-on="' + (c.preModeration ? '1' : '0') + '">' +
              (c.preModeration ? ui('adm.mpPreModOff') : ui('adm.mpPreModOn')) + '</button>' +
            '<button class="btn btn-ghost btn-sm" data-delcompany="' + esc(c.id) + '" style="color:var(--danger)">' + esc(ui('adm.mpDelete')) + '</button></td></tr>';
        }).join('') +
      '</tbody></table></div></div>' +
    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('adm.mpRoles')) + '</h3>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>' + esc(ui('adm.mpName')) + '</th><th>' + esc(ui('adm.mpEmail')) + '</th><th>' + esc(ui('adm.mpLevel')) + '</th></tr></thead><tbody>' +
        roles.admins.map(function (a) {
          return '<tr><td>' + esc(a.name) + '</td><td class="small" dir="ltr">' + esc(a.email) + '</td>' +
            '<td><span class="chip">' + esc((roles.levels.filter(function (l) { return l.key === a.adminLevel; })[0] || {}).label || a.adminLevel) + '</span></td></tr>';
        }).join('') +
      '</tbody></table></div>' +
      '<button class="btn btn-outline btn-sm mt-2" id="addAdmin">' + esc(ui('adm.mpAddAdmin')) + '</button></div>';

  main().querySelectorAll('[data-approve]').forEach(function (b) {
    b.addEventListener('click', async function () {
      runOnce(b, async function () {
        try {
          await api('/admin/jobs/' + b.getAttribute('data-approve') + '/review', { method: 'POST', body: { approve: true } });
          toast(ui('adm.mpApproved'), 'success');
          rerenderManage();
        } catch (err) {
          const m = String((err && err.message) || '');
          toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.mpActionFail'), 'error');
          throw err;
        }
      });
    });
  });
  // رفض الإعلان: سبب اختياري (افتراضيًا نص السياسة) بدل ملاحظة ثابتة مابتتغيرش
  main().querySelectorAll('[data-reject]').forEach(function (b) {
    b.addEventListener('click', function () {
      openModal({
        title: ui('adm.mpRejectTitle'),
        body: '<div class="field"><label>' + esc(ui('adm.mpRejectWhy')) + '</label>' +
          '<textarea class="textarea" id="rejectNote" rows="2">' + esc(ui('adm.mpRejectNote')) + '</textarea></div>',
        footer: '<button class="btn btn-danger" id="doReject">' + esc(ui('adm.mpRejectDo')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('adm.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#doReject').addEventListener('click', async function () {
            const note = (root.querySelector('#rejectNote').value || '').trim() || ui('adm.mpRejectNote');
            const send = root.querySelector('#doReject');
            if (send.disabled) return;
            send.disabled = true;
            try {
              await api('/admin/jobs/' + b.getAttribute('data-reject') + '/review', { method: 'POST', body: { approve: false, note: note } });
              close();
              toast(ui('adm.mpRejected'), 'success');
              rerenderManage();
            } catch (err) {
              const m = String((err && err.message) || '');
              toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.mpActionFail'), 'error');
              send.disabled = false;
            }
          });
        }
      });
    });
  });
  main().querySelectorAll('[data-verify]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const turningOn = b.getAttribute('data-on') !== '1';
      runOnce(b, async function () {
        try {
          await api('/admin/companies/' + b.getAttribute('data-verify'), { method: 'PATCH', body: { verified: turningOn } });
          toast(turningOn ? ui('adm.mpVerifiedToast') : ui('adm.mpUnverifiedToast'), 'success');
          rerenderManage();
        } catch (err) {
          const m = String((err && err.message) || '');
          toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.mpActionFail'), 'error');
          throw err;
        }
      });
    });
  });
  main().querySelectorAll('[data-premod]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const turningOn = b.getAttribute('data-on') !== '1';
      // تعطيل المراجعة المسبقة معناه إعلانات الشركة تتنشر على طول — لازم تأكيد
      if (!turningOn) {
        const ok = await confirmDialog(ui('adm.mpPreModOffTitle'), ui('adm.mpPreModOffBody'), ui('adm.mpPreModOff'));
        if (!ok) return;
      }
      runOnce(b, async function () {
        try {
          await api('/admin/companies/' + b.getAttribute('data-premod'), { method: 'PATCH', body: { preModeration: turningOn } });
          toast(turningOn ? ui('adm.mpPreModOnToast') : ui('adm.mpPreModOffToast'), 'success');
          rerenderManage();
        } catch (err) {
          const m = String((err && err.message) || '');
          toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.mpActionFail'), 'error');
          throw err;
        }
      });
    });
  });
  main().querySelectorAll('[data-delcompany]').forEach(function (b) {
    b.addEventListener('click', async function () {
      // نص التأكيد بيقول اسم الشركة وعدد إعلاناتها — الشركة اللي ليها إعلانات مش زي واحدة فاضية
      const row = b.closest('tr');
      const name = row && row.querySelector('strong') ? row.querySelector('strong').textContent : '';
      const jobs = row ? Number((row.children[2] || {}).textContent || 0) : 0;
      const body = name ? ui('adm.mpDelBodyN', { name: name, n: jobs }) : ui('adm.mpDelBody');
      const ok = await confirmDialog(ui('adm.mpDelTitle'), body, ui('adm.mpDelete'));
      if (!ok) return;
      runOnce(b, async function () {
        try {
          const res = await api('/admin/companies/' + b.getAttribute('data-delcompany'), { method: 'DELETE' });
          toast(ui('adm.mpCompanyDeletedN', { n: (res && res.removedJobs) || 0 }), 'success');
          rerenderManage();
        } catch (err) {
          const m = String((err && err.message) || '');
          toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.mpActionFail'), 'error');
          throw err;
        }
      });
    });
  });
  main().querySelectorAll('[data-reply]').forEach(function (b) {
    b.addEventListener('click', function () {
      openModal({
        title: ui('adm.mpReplyTitle'),
        body: '<div class="field"><label>' + esc(ui('adm.mpReplyLabel')) + '</label><textarea class="textarea" id="ticketReply" rows="3"></textarea></div>' +
          '<div class="field"><label>' + esc(ui('adm.thStatus')) + '</label><select class="select" id="ticketStatus">' +
          '<option value="pending">' + esc(ui('adm.stPending')) + '</option><option value="closed">' + esc(ui('adm.stTicketClosed')) + '</option><option value="open">' + esc(ui('adm.stOpen')) + '</option></select></div>',
        footer: '<button class="btn btn-primary" id="sendReply">' + esc(ui('adm.send')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('adm.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#sendReply').addEventListener('click', async function () {
            const send = root.querySelector('#sendReply');
            if (send.disabled) return;
            send.disabled = true;
            try {
              await api('/admin/tickets/' + b.getAttribute('data-reply') + '/reply', {
                method: 'POST',
                body: { body: root.querySelector('#ticketReply').value, status: root.querySelector('#ticketStatus').value }
              });
              close();
              toast(ui('adm.mpReplySent'), 'success');
              rerenderManage();
            } catch (err) {
              const m = String((err && err.message) || '');
              toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.mpActionFail'), 'error');
              send.disabled = false;
            }
          });
        }
      });
    });
  });

  if (mpScroll) { window.scrollTo(0, mpScroll); mpScroll = 0; }

  document.getElementById('addAdmin').addEventListener('click', function () {
    openModal({
      title: ui('adm.mpAddAdminTitle'),
      body: '<div class="field"><label>' + esc(ui('adm.mpAdminEmail')) + '</label><input class="input" id="adminEmail" dir="ltr" /></div>' +
        '<div class="field"><label>' + esc(ui('adm.mpLevel')) + '</label><select class="select" id="adminLevel">' +
        '<option value="moderator">' + esc(ui('adm.mpLevelModerator')) + '</option><option value="viewer">' + esc(ui('adm.mpLevelViewer')) + '</option><option value="owner">' + esc(ui('adm.mpLevelOwner')) + '</option></select></div>',
      footer: '<button class="btn btn-primary" id="doAddAdmin">' + esc(ui('adm.mpAssign')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('adm.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#doAddAdmin').addEventListener('click', async function () {
          const send = root.querySelector('#doAddAdmin');
          if (send.disabled) return;
          send.disabled = true;
          try {
            await api('/admin/roles', {
              method: 'POST',
              body: { email: root.querySelector('#adminEmail').value, level: root.querySelector('#adminLevel').value }
            });
            close();
            toast(ui('adm.mpAdminAdded'), 'success');
            rerenderManage();
          } catch (err) {
            const m = String((err && err.message) || '');
            toast(/[\u0600-\u06FF]/.test(m) ? m : ui('adm.mpActionFail'), 'error');
            send.disabled = false;
          }
        });
      }
    });
  });
}

// ============================================================
// تحليلات المنصة: أرقام كل الموقع في شاشة واحدة (مستخدمين، إعلانات،
// قمع الطلبات، آخر 8 أسابيع، أكبر الشركات، وتوزيع المدن)
// ============================================================
export async function adminAnalyticsPage() {
  if (!guard()) return;
  let s;
  try {
    s = await api('/admin/analytics');
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = adminNav('/admin/analytics') +
      '<div class="empty"><h2>' + esc(ui('adm.an.loadFail')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('adm.an.loadFailBody')) + '</p>' +
      '<button class="btn btn-primary" id="anRetry" data-retry>' + esc(ui('adm.retry')) + '</button></div>';
    const r = document.getElementById('anRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; adminAnalyticsPage(); });
    return;
  }
  const T = s.totals || {};
  const L30 = s.last30 || {};
  const funnel = s.funnel || [];
  const maxFunnel = Math.max.apply(null, funnel.map(function (f) { return f.count; }).concat([1]));
  const weeks = s.weeks || [];
  const maxWeek = Math.max.apply(null, weeks.map(function (w) { return w.count; }).concat([1]));
  const cities = Object.keys(s.byCity || {}).map(function (k) { return { k: k, v: s.byCity[k] }; })
    .sort(function (a, b) { return b.v - a.v; });
  const maxCity = Math.max.apply(null, cities.map(function (c) { return c.v; }).concat([1]));
  const tops = s.topCompanies || [];

  main().innerHTML = adminNav('/admin/analytics') +
    '<div class="row-between mb-2" style="gap:10px;flex-wrap:wrap"><div>' +
      '<h1 class="mb-0">' + esc(ui('adm.an.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('adm.an.sub')) + '</p></div>' +
      '<span class="small muted">' + esc(ui('adm.an.seededAt', { t: fmtDateTime(s.seededAt) })) + '</span></div>' +

    (T.reportsOpen ? '<div class="card mb-2" style="border-color:var(--danger)"><p class="mb-0">' +
      esc(tPlural('adm.an.reportsOpen', T.reportsOpen)) + ' <a href="/admin/reports" data-link>' + esc(ui('adm.an.reportsGo')) + '</a></p></div>' : '') +

    '<div class="grid grid-3" style="gap:10px">' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiUsers')) + '</div><div class="value">' + (T.users || 0) + '</div>' +
        '<div class="small muted">' + esc(ui('adm.an.usersSplit', { s: T.seekers || 0, e: T.employers || 0 })) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiJobs')) + '</div><div class="value">' + (T.published || 0) + '</div>' +
        '<div class="small muted">' + esc(ui('adm.an.jobsSplit', { d: T.draft || 0, p: T.pending || 0, c: T.closed || 0 })) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiApps')) + '</div><div class="value">' + (T.applications || 0) + '</div>' +
        '<div class="small muted">' + esc(ui('adm.an.appsLast30', { n: L30.applications || 0 })) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiHired')) + '</div><div class="value">' + (T.hired || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiInterviews')) + '</div><div class="value">' + (T.interviews || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiOffers')) + '</div><div class="value">' + (T.offers || 0) + '</div>' +
        '<div class="small muted">' + esc(ui('adm.an.offersWaiting', { n: T.offersWaiting || 0 })) + '</div></div>' +
    '</div>' +

    '<div class="grid grid-3 mt-2" style="gap:10px">' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiCompanies')) + '</div><div class="value">' + (T.companies || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiNewUsers')) + '</div><div class="value">' + (L30.users || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('adm.an.kpiNewJobs')) + '</div><div class="value">' + (L30.jobs || 0) + '</div></div>' +
    '</div>' +

    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('adm.an.funnel')) + '</h3>' +
      '<p class="muted small" style="margin:0 0 8px">' + esc(ui('adm.an.funnelNote')) + '</p>' +
      funnel.map(function (f) {
        const w = Math.round((f.count / maxFunnel) * 100);
        const pct = maxFunnel ? Math.round((f.count / maxFunnel) * 100) : 0;
        return '<div class="row-between small" style="margin:6px 0"><span style="min-width:110px">' + esc(LABELS.stage[f.stage] || f.stage) + '</span>' +
          '<div style="flex:1;background:var(--line);height:10px;border-radius:6px;overflow:hidden;margin:0 10px">' +
            (f.count ? '<div style="width:' + Math.max(6, w) + '%;height:100%;background:var(--brand)"></div>' : '') + '</div>' +
          '<strong>' + f.count + ' · ' + pct + '%</strong></div>';
      }).join('') +
    '</div>' +

    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('adm.an.weeks')) + '</h3>' +
      '<div class="row" style="align-items:flex-end;gap:8px;height:150px">' +
      weeks.map(function (w) {
        // الأسبوع الفاضي مش بيترسم له عمود (عمود 6px كان بيبان كأن فيه بيانات)
        const bar = w.count
          ? '<div style="height:' + Math.max(6, Math.round((w.count / maxWeek) * 110)) + 'px;background:var(--brand);border-radius:6px 6px 0 0"></div>'
          : '<div style="height:2px;background:var(--line);border-radius:2px" aria-hidden="true"></div>';
        return '<div style="flex:1;text-align:center" title="' + esc((w.from && w.to ? fmtDate(w.from) + ' — ' + fmtDate(w.to) + ' · ' : '') + ui('adm.an.weekCount', { n: w.count })) + '">' +
          bar + '<div class="small ' + (w.count ? '' : 'muted') + '" style="margin-top:4px">' + w.count + '</div>' +
          '<div class="small ' + (w.current ? '' : 'muted') + '" style="font-size:11px;white-space:nowrap;font-weight:' + (w.current ? '700' : '400') + '">' + esc(w.label || '') + '</div></div>';
      }).join('') + '</div></div>' +

    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h3 class="mt-0">' + esc(ui('adm.an.topCompanies')) + '</h3>' +
        (tops.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>' + esc(ui('adm.an.thCompany')) + '</th><th>' + esc(ui('adm.an.thJobs')) + '</th><th>' + esc(ui('adm.an.thApplicants')) + '</th><th>' + esc(ui('adm.an.thHired')) + '</th></tr></thead><tbody>' +
          tops.map(function (c) {
            return '<tr><td>' + esc(c.name) + '</td><td>' + c.jobs + '</td><td>' + c.applicants + '</td><td>' + c.hired + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="muted small mb-0">' + esc(ui('adm.an.noCompanies')) + '</p>') +
      '</div>' +
      '<div class="card"><h3 class="mt-0">' + esc(ui('adm.an.cities')) + '</h3>' +
        (cities.length ? cities.map(function (c) {
          return '<div class="row-between small" style="margin:6px 0"><span style="min-width:90px">' + esc(c.k) + '</span>' +
            '<div style="flex:1;background:var(--line);height:8px;border-radius:6px;overflow:hidden;margin:0 10px">' +
              '<div style="width:' + Math.max(4, Math.round((c.v / maxCity) * 100)) + '%;height:100%;background:var(--brand)"></div></div>' +
            '<strong>' + c.v + '</strong></div>';
        }).join('') : '<p class="muted small mb-0">' + esc(ui('adm.an.noCompanies')) + '</p>') +
      '</div>' +
    '</div>';
}
