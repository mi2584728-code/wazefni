// ============================================================
// app.js — تشغيل التطبيق: الشريط العلوي، الإشعارات، المسارات
// ============================================================

import {
  state, api, icon, avatar, esc, toast, navigate, route, bootRouter,
  resolveRoute, currentPath, el, fmtRelative, notifyMobile, watchTables
} from './core.js';
import { initLang, toggleLang, applyI18n, isEnglish } from './i18n.js';
import * as pub from './pages-public.js';
import * as me from './pages-me.js';
import * as emp from './pages-employer.js';
import * as adm from './pages-admin.js';

// ---------- الوضع الليلي ----------
// إعدادات العرض: الكثافة، التباين، تقليل الحركة (بنود 400، 402، 418)
function applyDisplay() {
  const density = localStorage.getItem('wz-density') || 'comfortable';
  const contrast = localStorage.getItem('wz-contrast') || 'normal';
  const motion = localStorage.getItem('wz-motion') || 'auto';
  document.body.setAttribute('data-density', density);
  document.body.setAttribute('data-contrast', contrast);
  document.body.setAttribute('data-motion', motion);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('wz-theme', theme);
  const btn = document.getElementById('themeToggle');
  if (btn) btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a0f1a' : '#0e7c66');
}

// ---------- الشريط العلوي ----------
function renderAccount() {
  const slot = document.getElementById('accountSlot');
  const u = state.user;
  if (!u) {
    slot.innerHTML =
      '<a class="btn btn-ghost btn-sm" href="/login" data-link>دخول</a>' +
      '<a class="btn btn-primary btn-sm" href="/register" data-link>حساب جديد</a>';
    return;
  }
  const dashboard = u.role === 'employer' ? '/employer' : (u.role === 'admin' ? '/admin' : '/me/applications');
  slot.innerHTML =
    '<div class="menu">' +
      '<button class="row account-btn" style="gap:8px;background:none;border:0;cursor:pointer;padding:0" id="accountBtn">' +
        avatar(u) + '<span class="account-name">' + esc(u.name.split(' ')[0]) + '</span>' +
      '</button>' +
      '<div class="menu-panel" id="accountMenu" hidden>' +
        '<div style="padding:8px 10px"><strong>' + esc(u.name) + '</strong><div class="muted small">' + esc(u.email) + '</div></div>' +
        '<div class="menu-sep"></div>' +
        '<a href="' + dashboard + '" data-link>' + icon('chart') + ' لوحتي</a>' +
        (u.role === 'seeker' ? '<a href="/me/profile" data-link>' + icon('users') + ' ملفي الشخصي</a>' +
          '<a href="/me/cv" data-link>' + icon('doc') + ' سيرتي الذاتية</a>' +
          '<a href="/me/applications" data-link>' + icon('list') + ' طلباتي</a>' +
          '<a href="/me/saved" data-link>' + icon('bookmark') + ' المحفوظات</a>' +
          '<a href="/me/interviews" data-link>' + icon('clock') + ' مقابلاتي</a>' +
          '<a href="/me/offers" data-link>' + icon('doc') + ' عروض العمل</a>' +
          '<a href="/me/activity" data-link>' + icon('clock') + ' نشاطي</a>' : '') +
        (u.role === 'employer' ? '<a href="/employer/jobs" data-link>' + icon('briefcase') + ' وظائفي</a>' +
          '<a href="/employer/applicants" data-link>' + icon('users') + ' المتقدمون</a>' +
          '<a href="/employer/company" data-link>' + icon('building') + ' صفحة الشركة</a>' +
          '<a href="/employer/team" data-link>' + icon('users') + ' فريق التوظيف</a>' : '') +
        (u.role === 'admin' ? '<a href="/admin" data-link>' + icon('shield') + ' لوحة الإدارة</a>' : '') +
        '<a href="/messages" data-link>' + icon('message') + ' الرسائل</a>' +
        '<div class="menu-sep"></div>' +
        '<button id="logoutBtn">' + icon('logout') + ' تسجيل الخروج</button>' +
      '</div>' +
    '</div>';

  renderMobileMenu();

  const btn = document.getElementById('accountBtn');
  const menu = document.getElementById('accountMenu');
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
  });
  document.addEventListener('click', function () { if (menu) menu.hidden = true; });
  document.getElementById('logoutBtn').addEventListener('click', async function () {
    await api('/auth/logout', { method: 'POST' });
    state.user = null;
    state.unread = 0;
    renderAccount();
    renderTabbar();
    toast('تم تسجيل الخروج');
    navigate('/');
  });
}

// ---------- منيو الموبايل: نفس وجهات الدور، مش لينكات ثابتة ----------
function mobileMenuItems(u) {
  if (!u) {
    return [
      { href: '/jobs', label: 'الوظائف' },
      { href: '/companies', label: 'الشركات' },
      { href: '/about', label: 'إزاي بيشتغل' },
      { href: '/salaries', label: 'الرواتب' },
      { href: '/login', label: 'تسجيل الدخول' },
      { href: '/register', label: 'حساب جديد' }
    ];
  }
  if (u.role === 'employer') {
    return [
      { href: '/', label: 'الرئيسية' },
      { href: '/employer', label: 'لوحة التحكم' },
      { href: '/employer/jobs', label: 'وظائفي' },
      { href: '/employer/applicants', label: 'المتقدمون' },
      { href: '/employer/interviews', label: 'المقابلات' },
      { href: '/messages', label: 'الرسائل' },
      { href: '/employer/offers', label: 'عروض العمل' },
      { href: '/employer/analytics', label: 'تحليلات التوظيف' },
      { href: '/employer/company', label: 'صفحة الشركة' },
      { href: '/employer/team', label: 'فريق التوظيف' },
      { href: '/employer/report', label: 'تقرير التوظيف' },
      { href: '/employer/settings', label: 'الإعدادات' },
      { href: '/jobs', label: 'الوظائف' }
    ];
  }
  if (u.role === 'admin') {
    return [
      { href: '/admin', label: 'لوحة الإدارة' },
      { href: '/admin/users', label: 'المستخدمون' },
      { href: '/admin/jobs', label: 'الإعلانات' },
      { href: '/admin/manage', label: 'المراجعة والتذاكر' },
      { href: '/admin/audit', label: 'سجل التغييرات' },
      { href: '/jobs', label: 'الوظائف' },
      { href: '/', label: 'الرئيسية' }
    ];
  }
  return [
    { href: '/', label: 'الرئيسية' },
    { href: '/jobs', label: 'الوظائف' },
    { href: '/me/applications', label: 'طلباتي' },
    { href: '/me/saved', label: 'المحفوظات' },
    { href: '/me/interviews', label: 'مقابلاتي' },
    { href: '/me/offers', label: 'عروض العمل' },
    { href: '/messages', label: 'الرسائل' },
    { href: '/me/profile', label: 'ملفي الشخصي' },
    { href: '/me/cv', label: 'سيرتي الذاتية' },
    { href: '/me/settings', label: 'الإعدادات' }
  ];
}

function renderMobileMenu() {
  const menu = document.getElementById('mobileMenu');
  if (!menu) return;
  const u = state.user;
  const items = mobileMenuItems(u);
  menu.innerHTML =
    items.map(function (i) {
      return '<a href="' + i.href + '" data-link>' + i.label + '</a>';
    }).join('') +
    // الإشعارات والوضع الليلي واللغة انتقلوا هنا على الموبايل بدل ما يزنقوا الهيدر
    '<div class="mm-actions">' +
      '<button type="button" class="mm-action" id="mmNotif"><span>الإشعارات</span>' +
        '<span class="badge-dot" id="mmNotifDot" hidden></span></button>' +
      '<button type="button" class="mm-action" id="mmTheme"><span>الوضع الليلي</span></button>' +
      '<button type="button" class="mm-action" id="mmLang"><span>' + (isEnglish() ? 'العربية' : 'English') + '</span></button>' +
    '</div>' +
    (u ? '<button type="button" class="mm-logout" id="mobileLogout">تسجيل الخروج</button>' : '');
  wireMobileMenuActions();
  const out = document.getElementById('mobileLogout');
  if (out) out.addEventListener('click', async function () {
    menu.hidden = true;
    menu.style.display = 'none';
    await api('/auth/logout', { method: 'POST' });
    state.user = null;
    state.unread = 0;
    renderAccount();
    renderTabbar();
    renderMobileMenu();
    toast('تم تسجيل الخروج');
    navigate('/');
  });
}

function wireMobileMenuActions() {
  const mmNotif = document.getElementById('mmNotif');
  if (mmNotif) mmNotif.addEventListener('click', function (ev) {
    if (ev) ev.stopPropagation();
    const m = document.getElementById('mobileMenu');
    if (m) { m.hidden = true; m.style.display = 'none'; }
    navigate('/me/notifications');
  });
  const mmTheme = document.getElementById('mmTheme');
  if (mmTheme) mmTheme.addEventListener('click', function () {
    const btn = document.getElementById('themeToggle');
    if (btn) btn.click();
  });
  const mmLang = document.getElementById('mmLang');
  if (mmLang) mmLang.addEventListener('click', function () {
    const btn = document.getElementById('langBtn');
    if (btn) btn.click();
    const lbl = mmLang.querySelector('span');
    if (lbl) lbl.textContent = isEnglish() ? 'العربية' : 'English';
  });
}

function renderTabbar() {
  const bar = document.getElementById('tabbar');
  const u = state.user;
  const items = [
    { href: '/', label: 'الرئيسية', icon: 'home' },
    { href: '/jobs', label: 'الوظائف', icon: 'search' }
  ];
  if (u && u.role === 'employer') {
    items.push({ href: '/employer', label: 'لوحتي', icon: 'chart' });
    items.push({ href: '/employer/applicants', label: 'المتقدمون', icon: 'users' });
  } else if (u && u.role === 'admin') {
    items.push({ href: '/admin', label: 'الإدارة', icon: 'shield' });
  } else if (u) {
    items.push({ href: '/me/applications', label: 'طلباتي', icon: 'list' });
    items.push({ href: '/me/profile', label: 'حسابي', icon: 'users' });
  } else {
    items.push({ href: '/login', label: 'دخول', icon: 'users' });
  }
  bar.innerHTML = items.map(function (i) {
    return '<a href="' + i.href + '" data-link>' + icon(i.icon, 20) + '<span>' + i.label + '</span></a>';
  }).join('');
}

// ---------- الإشعارات ----------
async function refreshNotifications() {
  if (!state.user) {
    document.getElementById('notifDot').hidden = true;
    return;
  }
  try {
    const data = await api('/notifications');
    state.unread = data.unread;
    document.getElementById('notifDot').hidden = data.unread === 0;
    const mmDot = document.getElementById('mmNotifDot');
    if (mmDot) mmDot.hidden = data.unread === 0;
    const panel = document.getElementById('notifPanel');
    panel.innerHTML =
      '<div class="notif-head"><strong>الإشعارات</strong>' +
        (data.unread ? '<button class="btn btn-ghost btn-sm" id="readAll">تحديد الكل كمقروء</button>' : '') +
      '</div>' +
      (data.notifications.length
        ? data.notifications.map(function (n) {
            return '<a class="notif-item ' + (n.read ? '' : 'unread') + '" href="#" data-notif="' + n.id + '">' +
              esc(n.text) + '<span class="when">' + fmtRelative(n.createdAt) + '</span></a>';
          }).join('')
        : '<div style="padding:24px;text-align:center" class="muted">مفيش إشعارات جديدة</div>') +
      '<a class="notif-foot" href="/me/notifications" data-link id="notifAll">كل الإشعارات ←</a>';
    const readAll = document.getElementById('readAll');
    if (readAll) {
      readAll.addEventListener('click', async function () {
        await api('/notifications/read-all', { method: 'POST' });
        refreshNotifications();
      });
    }
    const notifAll = document.getElementById('notifAll');
    if (notifAll) notifAll.addEventListener('click', function () { panel.hidden = true; });
    panel.querySelectorAll('[data-notif]').forEach(function (a) {
      a.addEventListener('click', async function (e) {
        e.preventDefault();
        const id = a.getAttribute('data-notif');
        await api('/notifications/' + id + '/read', { method: 'POST' });
        refreshNotifications();
      });
    });
  } catch (e) { /* صامت */ }
}

// ---------- المسارات ----------
route('/', pub.homePage);
route('/jobs', pub.jobsPage);
route('/jobs/:id', pub.jobPage);
route('/companies', pub.companiesPage);
route('/p/:id', pub.publicProfilePage);
route('/compare', pub.comparePage);
route('/s/:token', pub.sharedSearchPage);
route('/companies/:id', pub.companyPage);
route('/about', pub.aboutPage);
route('/terms', pub.termsPage);
route('/privacy', pub.privacyPage);
route('/salaries', pub.salariesPage);
route('/embed/:id', pub.embedPage);
route('/login', pub.loginPage);
route('/register', pub.registerPage);
route('/me/profile', me.profilePage);
route('/me/cv', me.cvPage);
route('/me/applications', me.applicationsPage);
route('/me/applications/:id', me.applicationPage);
route('/me/saved', me.savedPage);
route('/me/activity', me.activityPage);
route('/messages', me.messagesPage);
route('/me/settings', me.settingsPage);
route('/me/interviews', me.interviewsPage);
route('/me/notifications', me.notificationsPage);
route('/me/offers', me.offersPage);
route('/me/referrals', me.referralsPage);
route('/messages/:id', me.messagesPage);
route('/employer', emp.dashboardPage);
route('/employer/jobs', emp.jobsPage);
route('/employer/jobs/new', emp.jobEditorPage);
route('/employer/jobs/:id/edit', emp.jobEditorPage);
route('/employer/jobs/:id/applicants', emp.applicantsPage);
route('/employer/applicants', emp.applicantsPage);
route('/employer/applicants/:id', emp.applicantPage);
route('/employer/compare', emp.comparePage);
route('/employer/company', emp.companyPage);
route('/employer/interviews', emp.interviewsPage);
route('/employer/offers', emp.offersPage);
route('/employer/settings', emp.settingsPage);
route('/employer/analytics', emp.analyticsPage);
route('/employer/report', emp.reportPage);
route('/employer/team', emp.teamPage);
route('/admin', adm.adminPage);
route('/admin/users', adm.usersPage);
route('/admin/jobs', adm.adminJobsPage);
route('/admin/audit', adm.auditPage);
route('/admin/manage', adm.managePage);

// ---------- بدء التشغيل ----------
async function boot() {
  initLang();
  applyTheme(state.theme);
  applyDisplay();
  document.getElementById('year').textContent = new Date().getFullYear();
  const langBtn = document.getElementById('langBtn'); // اتشال من الهيدر مؤقتًا (شوف i18n.js)
  if (langBtn) {
    langBtn.textContent = isEnglish() ? 'ع' : 'EN';
    langBtn.title = isEnglish() ? 'العربية' : 'English';
    langBtn.addEventListener('click', function () {
      const next = toggleLang();
      langBtn.textContent = next === 'en' ? 'ع' : 'EN';
      setTimeout(function () { applyI18n(); }, 60);
    });
  }
  document.getElementById('themeToggle').addEventListener('click', function () {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(state.theme);
  });
  document.getElementById('menuBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    const m = document.getElementById('mobileMenu');
    m.hidden = !m.hidden;
    m.style.display = m.hidden ? 'none' : 'block';
  });
  document.addEventListener('click', function (e) {
    const m = document.getElementById('mobileMenu');
    if (m && !m.hidden && !e.target.closest('#mobileMenu') && !e.target.closest('#menuBtn')) {
      m.hidden = true;
      m.style.display = 'none';
    }
  });
  document.getElementById('notifBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    const p = document.getElementById('notifPanel');
    p.hidden = !p.hidden;
    if (!p.hidden) refreshNotifications();
  });

  document.addEventListener('click', function (e) {
    const p = document.getElementById('notifPanel');
    if (p && !e.target.closest('.notif-wrap')) p.hidden = true;
  });

  try {
    const meData = await api('/auth/me');
    state.user = meData.user;
    state.unread = meData.unreadNotifications || 0;
  } catch (e) { state.user = null; }

  renderAccount();
  renderTabbar();
  renderMobileMenu();
  refreshNotifications();
  if (state.user) api('/me/run-alerts', { method: 'POST' }).catch(function () {});
  bootRouter();
  resolveRoute();
  watchTables();
  if (isEnglish()) setTimeout(function () { applyI18n(); }, 80);

  // تحديث الإشعارات كل دقيقة
  setInterval(refreshNotifications, 60000);
  initLiveNotifications();
  registerServiceWorker();
}

let liveSource = null;
export function initLiveNotifications() {
  if (liveSource) { try { liveSource.close(); } catch (e) {} liveSource = null; }
  if (!state.user || typeof EventSource === 'undefined' || window.__WZ_NO_SSE) return;
  try {
    liveSource = new EventSource('/api/notifications/stream');
    liveSource.onmessage = function (ev) {
      let data = null;
      try { data = JSON.parse(ev.data); } catch (e) { return; }
      if (!data) return;
      const before = state.unread || 0;
      state.unread = data.unread || 0;
      if (state.unread !== before) {
        refreshNotifications();
        renderAccount();
      }
      if (data.latest && data.latest.length && state.unread > before) {
        const top = data.latest[0];
        if (top && top.text) {
          toast(top.text, 'success');
          notifyMobile('وظفني', top.text, top.link || '/me/notifications');
        }
      }
    };
    liveSource.onerror = function () {
      if (liveSource) { liveSource.close(); liveSource = null; }
      setTimeout(initLiveNotifications, 8000);
    };
  } catch (e) { /* المتصفح مش داعم */ }
}

let installPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  installPrompt = e;
  const btn = document.getElementById('installApp');
  if (btn) btn.classList.remove('hidden');
});

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || window.__WZ_NO_SW) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () { /* مش مشكلة لو فشل */ });
  });
}

export function refreshHeader() {
  renderAccount();
  renderTabbar();
  renderMobileMenu();
  refreshNotifications();
  if (state.user) api('/me/run-alerts', { method: 'POST' }).catch(function () {});
  initLiveNotifications();
}

window.__wz = {
  refreshHeader: refreshHeader, state: state, applyDisplay: applyDisplay,
  install: function () {
    if (!installPrompt) return false;
    installPrompt.prompt();
    installPrompt = null;
    return true;
  }
};
boot();
