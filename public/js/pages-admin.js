// ============================================================
// pages-admin.js — لوحة الإدارة: إحصائيات، مستخدمون، إعلانات،
// سجل التغييرات.
// ============================================================

import {
  state, api, esc, icon, avatar, badge, fmtDate, fmtDateTime, fmtRelative,
  LABELS, toast, openModal, confirmDialog, navigate, formData, arPhrase
} from './core.js';

const main = function () { return document.getElementById('main'); };

function guard() {
  if (!state.user) { navigate('/login?next=/admin'); return false; }
  if (state.user.role !== 'admin') {
    main().innerHTML = '<div class="empty"><h2>لوحة الإدارة</h2><p>الحساب ده مش حساب إدارة.</p></div>';
    return false;
  }
  return true;
}

function adminNav(active) {
  return '<div class="pill-tabs mb-2">' +
    [['/admin', 'نظرة عامة'], ['/admin/users', 'المستخدمون'], ['/admin/jobs', 'الإعلانات'], ['/admin/audit', 'سجل التغييرات']]
      .map(function (i) {
        return '<a class="btn btn-sm ' + (active === i[0] ? 'btn-primary' : 'btn-ghost') + '" href="' + i[0] + '" data-link>' + i[1] + '</a>';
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
    '<div class="row-between mb-2"><div><h1 class="mb-0">لوحة الإدارة</h1>' +
      '<p class="muted mb-0">آخر زرع للبيانات: ' + fmtDateTime(s.seededAt) + '</p></div>' +
      '<div class="row"><button class="btn btn-outline btn-sm" id="broadcastBtn">إشعار جماعي</button>' +
      '<a class="btn btn-outline btn-sm" href="/api/admin/export/users">تصدير المستخدمين CSV</a>' +
      '<button class="btn btn-outline btn-sm" id="reseedBtn">إعادة زرع البيانات التجريبية</button></div></div>' +
    adminNav('/admin') +
    '<div class="kpis">' +
      '<div class="stat"><div class="label">مستخدمون</div><div class="value">' + s.users + '</div>' +
        '<div class="delta">' + s.seekers + ' باحث · ' + s.employers + ' صاحب عمل</div></div>' +
      '<div class="stat"><div class="label">شركات</div><div class="value">' + s.companies + '</div></div>' +
      '<div class="stat"><div class="label">إعلانات</div><div class="value">' + s.jobs + '</div>' +
        '<div class="delta">' + s.published + ' منشور · ' + s.drafts + ' مسودة</div></div>' +
      '<div class="stat"><div class="label">طلبات</div><div class="value">' + s.applications + '</div></div>' +
      '<div class="stat"><div class="label">تعيينات</div><div class="value">' + s.hired + '</div></div>' +
      '<div class="stat"><div class="label">محظورون</div><div class="value">' + s.blocked + '</div></div>' +
    '</div>' +
    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h3>الإعلانات حسب المدينة</h3><div class="funnel">' +
        cityRows.map(function (r) {
          return '<div class="funnel-row"><span>' + esc(r.k) + '</span>' +
            '<div class="funnel-bar" style="width:' + Math.round((r.v / maxCity) * 100) + '%"></div>' +
            '<strong>' + r.v + '</strong></div>';
        }).join('') + '</div></div>' +
      '<div class="card"><h3>الإعلانات حسب نوع الدوام</h3><div class="funnel">' +
        Object.keys(s.byType).map(function (k) {
          const max = Math.max.apply(null, Object.values(s.byType).concat([1]));
          return '<div class="funnel-row"><span>' + esc(LABELS.type[k] || k) + '</span>' +
            '<div class="funnel-bar" style="width:' + Math.round((s.byType[k] / max) * 100) + '%"></div>' +
            '<strong>' + s.byType[k] + '</strong></div>';
        }).join('') + '</div></div>' +
    '</div>' +
    '<div class="card mt-2"><h3>صحة المنصة</h3>' +
      '<div class="row-between small"><span class="muted">رسائل متبادلة</span><strong>' + s.messages + '</strong></div>' +
      '<div class="row-between small"><span class="muted">إعلانات مقفولة</span><strong>' + s.closed + '</strong></div>' +
      '<div class="row-between small"><span class="muted">نسبة التعيين من الطلبات</span><strong>' +
        (s.applications ? Math.round((s.hired / s.applications) * 100) : 0) + '%</strong></div>' +
    '</div>';

  document.getElementById('broadcastBtn').addEventListener('click', function () {
    openModal({
      title: 'إشعار جماعي',
      body: '<div class="field"><label>نص الإشعار</label><textarea class="textarea" id="bcText" rows="3" maxlength="300"></textarea></div>' +
        '<div class="field"><label>المستلمون</label><select class="select" id="bcRole">' +
        '<option value="">الكل</option><option value="seeker">الباحثون فقط</option><option value="employer">أصحاب العمل فقط</option></select></div>',
      footer: '<button class="btn btn-primary" id="bcSend">إرسال</button><button class="btn btn-ghost" data-close>إلغاء</button>',
      onMount: function (root, close) {
        root.querySelector('#bcSend').addEventListener('click', async function () {
          const res = await api('/admin/broadcast', {
            method: 'POST',
            body: { text: root.querySelector('#bcText').value, role: root.querySelector('#bcRole').value }
          });
          close();
          toast('تم إرسال الإشعار لـ ' + arPhrase(res.sent, 'مستخدم', 'مستخدمين', 'مستخدمين'), 'success');
        });
      }
    });
  });

  document.getElementById('reseedBtn').addEventListener('click', async function () {
    if (!(await confirmDialog('إعادة الزرع', 'كل البيانات الحالية (بما فيها الحسابات الجديدة) هتتمسح وتُستبدل بالبيانات التجريبية. متأكد؟', 'إعادة الزرع'))) return;
    await api('/admin/reseed', { method: 'POST' });
    toast('تم إعادة زرع البيانات', 'success');
    window.__wz.refreshHeader();
    adminPage();
  });
}

export async function usersPage() {
  if (!guard()) return;
  let role = '';
  const data = await api('/admin/users' + (role ? '?role=' + role : ''));

  main().innerHTML =
    '<h1>المستخدمون</h1>' + adminNav('/admin/users') +
    '<div class="row mb-2">' +
      '<select class="select" id="roleFilter" style="max-width:200px">' +
        '<option value="">كل الأنواع</option><option value="seeker">باحث عن عمل</option>' +
        '<option value="employer">صاحب عمل</option><option value="admin">إدارة</option></select>' +
      '<input class="input" id="userSearch" placeholder="ابحث بالاسم أو البريد" style="max-width:260px" />' +
    '</div>' +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>المستخدم</th><th>النوع</th><th>المدينة</th><th>طلبات/إعلانات</th><th>الحالة</th><th>آخر دخول</th><th></th></tr></thead>' +
      '<tbody id="usersBody">' + rows(data.users) + '</tbody></table></div></div>';

  function rows(list) {
    return list.map(function (u) {
      return '<tr><td><div class="row">' + avatar(u, 'sm') + '<div><strong>' + esc(u.name) + '</strong>' +
        '<div class="muted small" dir="ltr">' + esc(u.email) + '</div></div></div></td>' +
        '<td>' + (u.role === 'seeker' ? 'باحث' : u.role === 'employer' ? 'صاحب عمل' : 'إدارة') + '</td>' +
        '<td class="small">' + esc(u.city || '—') + '</td>' +
        '<td class="small">' + u.applications + ' / ' + u.jobs + '</td>' +
        '<td>' + (u.status === 'blocked' ? '<span class="chip chip-danger">موقوف</span>' : '<span class="chip chip-brand">نشط</span>') + '</td>' +
        '<td class="small muted">' + (u.lastLoginAt ? fmtRelative(u.lastLoginAt) : '—') + '</td>' +
        '<td>' + (u.role !== 'admin' ? '<button class="btn btn-ghost btn-sm" data-block="' + esc(u.id) + '" data-status="' + esc(u.status || 'active') + '">' +
          (u.status === 'blocked' ? 'إلغاء الإيقاف' : 'إيقاف') + '</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" class="muted">مفيش نتائج</td></tr>';
  }

  async function reload() {
    const params = [];
    if (role) params.push('role=' + role);
    const q = document.getElementById('userSearch').value.trim();
    if (q) params.push('q=' + encodeURIComponent(q));
    const res = await api('/admin/users' + (params.length ? '?' + params.join('&') : ''));
    document.getElementById('usersBody').innerHTML = rows(res.users);
    bind();
  }
  function bind() {
    document.querySelectorAll('[data-block]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const next = b.getAttribute('data-status') === 'blocked' ? 'active' : 'blocked';
        await api('/admin/users/' + b.getAttribute('data-block'), { method: 'PATCH', body: { status: next } });
        toast('تم تحديث حالة المستخدم', 'success');
        reload();
      });
    });
  }
  document.getElementById('roleFilter').addEventListener('change', function (e) { role = e.target.value; reload(); });
  document.getElementById('userSearch').addEventListener('input', function () {
    clearTimeout(window.__ut);
    window.__ut = setTimeout(reload, 300);
  });
  bind();
}

export async function adminJobsPage() {
  if (!guard()) return;
  const data = await api('/admin/jobs');

  main().innerHTML =
    '<h1>إدارة الإعلانات</h1>' + adminNav('/admin/jobs') +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>الإعلان</th><th>الشركة</th><th>الحالة</th><th>متقدمين</th><th>مشاهدات</th><th>تاريخ</th><th></th></tr></thead><tbody>' +
      data.jobs.map(function (j) {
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
      }).join('') + '</tbody></table></div></div>';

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

export async function auditPage() {
  if (!guard()) return;
  const data = await api('/admin/audit');
  main().innerHTML =
    '<h1>سجل التغييرات</h1>' + adminNav('/admin/audit') +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th>الوقت</th><th>المستخدم</th><th>الإجراء</th><th>الكيان</th><th>تفاصيل</th></tr></thead><tbody>' +
      (data.audit.length ? data.audit.map(function (a) {
        return '<tr><td class="small nowrap">' + fmtDateTime(a.ts) + '</td>' +
          '<td class="small">' + esc(a.actorName) + '</td>' +
          '<td><span class="chip">' + esc(a.action) + '</span></td>' +
          '<td class="small muted">' + esc(a.entity || '') + '</td>' +
          '<td class="small">' + esc(a.extra || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="muted">مفيش سجل لسه</td></tr>') +
      '</tbody></table></div></div>';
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
