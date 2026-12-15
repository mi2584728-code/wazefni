// ============================================================
// app.js — تشغيل التطبيق: الشريط العلوي، الإشعارات، المسارات
// ============================================================

import {
  state, api, icon, avatar, esc, toast, navigate, route, bootRouter,
  resolveRoute, currentPath, el, fmtRelative, notifyMobile, watchTables, notifHref, toArDigits
} from './core.js';
import { initLang, toggleLang, applyI18n, isEnglish } from './i18n.js';
import { t } from './i18n-keys.js';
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
      '<a class="btn btn-ghost btn-sm" href="/login" data-link>' + esc(t('chrome.login')) + '</a>' +
      '<a class="btn btn-primary btn-sm" href="/register" data-link>' + esc(t('chrome.register')) + '</a>';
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
        '<a href="' + dashboard + '" data-link>' + icon('chart') + ' ' + esc(t('chrome.dashboard')) + '</a>' +
        (u.role === 'seeker' ? '<a href="/me/profile" data-link>' + icon('users') + ' ' + esc(t('chrome.profile')) + '</a>' +
          '<a href="/me/cv" data-link>' + icon('doc') + ' ' + esc(t('chrome.cv')) + '</a>' +
          '<a href="/me/applications" data-link>' + icon('list') + ' ' + esc(t('chrome.applications')) + '</a>' +
          '<a href="/me/saved" data-link>' + icon('bookmark') + ' ' + esc(t('chrome.saved')) + '</a>' +
          '<a href="/me/interviews" data-link>' + icon('clock') + ' ' + esc(t('chrome.interviews')) + '</a>' +
          '<a href="/me/offers" data-link>' + icon('doc') + ' ' + esc(t('chrome.offers')) + '</a>' +
          '<a href="/me/activity" data-link>' + icon('clock') + ' ' + esc(t('chrome.activity')) + '</a>' : '') +
        (u.role === 'employer' ? '<a href="/employer/jobs" data-link>' + icon('briefcase') + ' ' + esc(t('chrome.myJobs')) + '</a>' +
          '<a href="/employer/applicants" data-link>' + icon('users') + ' ' + esc(t('chrome.applicants')) + '</a>' +
          '<a href="/employer/company" data-link>' + icon('building') + ' ' + esc(t('chrome.companyPage')) + '</a>' +
          '<a href="/employer/team" data-link>' + icon('users') + ' ' + esc(t('chrome.team')) + '</a>' : '') +
        (u.role === 'admin' ? '<a href="/admin" data-link>' + icon('shield') + ' ' + esc(t('chrome.admin')) + '</a>' : '') +
        '<a href="/messages" data-link>' + icon('message') + ' ' + esc(t('chrome.messages')) + '</a>' +
        '<div class="menu-sep"></div>' +
        '<button id="logoutBtn">' + icon('logout') + ' ' + esc(t('chrome.logout')) + '</button>' +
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
    toast(t('chrome.loggedOut'));
    navigate('/');
  });
}

// ---------- منيو الموبايل: نفس وجهات الدور، مش لينكات ثابتة ----------
function mobileMenuItems(u) {
  if (!u) {
    return [
      { href: '/jobs', label: t('chrome.jobs') },
      { href: '/companies', label: t('chrome.companies') },
      { href: '/about', label: t('chrome.howItWorks') },
      { href: '/salaries', label: t('chrome.salaries') },
      { href: '/login', label: t('chrome.signIn') },
      { href: '/register', label: t('chrome.register') }
    ];
  }
  if (u.role === 'employer') {
    return [
      { href: '/', label: t('chrome.home') },
      { href: '/employer', label: t('chrome.dashboardPanel') },
      { href: '/employer/jobs', label: t('chrome.myJobs') },
      { href: '/employer/applicants', label: t('chrome.applicants') },
      { href: '/employer/interviews', label: t('chrome.interviewsEmp') },
      { href: '/messages', label: t('chrome.messages') },
      { href: '/employer/offers', label: t('chrome.offersEmp') },
      { href: '/employer/analytics', label: t('chrome.analytics') },
      { href: '/employer/company', label: t('chrome.companyPage') },
      { href: '/employer/team', label: t('chrome.team') },
      { href: '/employer/report', label: t('chrome.report') },
      { href: '/employer/settings', label: t('chrome.settings') },
      { href: '/jobs', label: t('chrome.jobs') }
    ];
  }
  if (u.role === 'admin') {
    return [
      { href: '/admin', label: t('chrome.admin') },
      { href: '/admin/users', label: t('chrome.adminUsers') },
      { href: '/admin/jobs', label: t('chrome.adminJobs') },
      { href: '/admin/analytics', label: t('chrome.adminAnalytics') },
      { href: '/admin/reports', label: t('chrome.adminReports') },
      { href: '/admin/manage', label: t('chrome.adminManage') },
      { href: '/admin/audit', label: t('chrome.adminAudit') },
      { href: '/jobs', label: t('chrome.jobs') },
      { href: '/', label: t('chrome.home') }
    ];
  }
  return [
    { href: '/', label: t('chrome.home') },
    { href: '/jobs', label: t('chrome.jobs') },
    { href: '/me/applications', label: t('chrome.applications') },
    { href: '/me/saved', label: t('chrome.saved') },
    { href: '/me/interviews', label: t('chrome.interviews') },
    { href: '/me/offers', label: t('chrome.offers') },
    { href: '/messages', label: t('chrome.messages') },
    { href: '/me/profile', label: t('chrome.profile') },
    { href: '/me/cv', label: t('chrome.cv') },
    { href: '/me/settings', label: t('chrome.settings') }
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
      '<button type="button" class="mm-action" id="mmNotif"><span>' + esc(t('chrome.notifications')) + '</span>' +
        '<span class="badge-dot" id="mmNotifDot" hidden></span></button>' +
      '<button type="button" class="mm-action" id="mmTheme"><span>' + esc(t('chrome.darkMode')) + '</span></button>' +
      '<button type="button" class="mm-action" id="mmLang"><span>' + (isEnglish() ? 'العربية' : 'English') + '</span></button>' +
    '</div>' +
    (u ? '<button type="button" class="mm-logout" id="mobileLogout">' + esc(t('chrome.logout')) + '</button>' : '');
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
    toast(t('chrome.loggedOut'));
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
    { href: '/', label: t('chrome.home'), icon: 'home' },
    { href: '/jobs', label: t('chrome.jobs'), icon: 'search' }
  ];
  if (u && u.role === 'employer') {
    items.push({ href: '/employer', label: t('chrome.dashboard'), icon: 'chart' });
    items.push({ href: '/employer/applicants', label: t('chrome.applicants'), icon: 'users' });
  } else if (u && u.role === 'admin') {
    items.push({ href: '/admin', label: t('chrome.adminShort'), icon: 'shield' });
  } else if (u) {
    items.push({ href: '/me/applications', label: t('chrome.applications'), icon: 'list' });
    items.push({ href: '/me/profile', label: t('chrome.account'), icon: 'users' });
  } else {
    items.push({ href: '/login', label: t('chrome.login'), icon: 'users' });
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
      '<div class="notif-head"><strong>' + esc(t('chrome.notifications')) + '</strong>' +
        (data.unread ? '<button class="btn btn-ghost btn-sm" id="readAll">' + esc(t('chrome.readAll')) + '</button>' : '') +
      '</div>' +
      (data.notifications.length
        ? data.notifications.map(function (n) {
            const href = notifHref(n, state.user && state.user.role) || '/me/notifications';
            return '<a class="notif-item ' + (n.read ? '' : 'unread') + '" href="' + esc(href) + '" data-link data-notif="' + n.id + '">' +
              esc(n.text) + '<span class="when">' + fmtRelative(n.createdAt) + '</span></a>';
          }).join('')
        : '<div style="padding:24px;text-align:center" class="muted">' + esc(t('chrome.noNotifs')) + '</div>') +
      '<a class="notif-foot" href="/me/notifications" data-link id="notifAll">' + esc(t('chrome.allNotifs')) + ' ←</a>';
    const readAll = document.getElementById('readAll');
    if (readAll) {
      readAll.addEventListener('click', async function () {
        readAll.disabled = true;
        try {
          await api('/notifications/read-all', { method: 'POST' });
        } catch (err) {
          readAll.disabled = false;
          toast(t('chrome.notifsFail'), 'error');
          return;
        }
        refreshNotifications();
      });
    }
    const notifAll = document.getElementById('notifAll');
    if (notifAll) notifAll.addEventListener('click', function () { panel.hidden = true; });
    panel.querySelectorAll('[data-notif]').forEach(function (a) {
      a.addEventListener('click', async function () {
        // بنعلّمها مقروءة وبنسيب التنقل يحصل (كان بيمنع التنقل ويسجّل مقروء وبس)
        const id = a.getAttribute('data-notif');
        try { await api('/notifications/' + id + '/read', { method: 'POST' }); } catch (e) {}
        refreshNotifications();
      });
    });
  } catch (e) {
    // فشل تحميل الإشعارات مينفعش يبان كأن مفيش إشعارات: بنقول للمستخدم ونعرض زرار محاولة تانية
    const panel = document.getElementById('notifPanel');
    if (panel) {
      panel.innerHTML =
        '<div class="notif-head"><strong>' + esc(t('chrome.notifications')) + '</strong></div>' +
        '<div style="padding:20px;text-align:center" class="muted">' + esc(t('chrome.notifsFail')) +
          '<div class="mt-1"><button class="btn btn-outline btn-sm" id="notifRetry">' + esc(t('chrome.notifsRetry')) + '</button></div>' +
        '</div>';
      const retry = document.getElementById('notifRetry');
      if (retry) retry.addEventListener('click', function () { refreshNotifications(); });
    }
  }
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
route('/admin/analytics', adm.adminAnalyticsPage);
route('/admin/audit', adm.auditPage);
route('/admin/manage', adm.managePage);
route('/admin/reports', adm.reportsPage);

// ---------- بدء التشغيل ----------
async function boot() {
  initLang();
  applyTheme(state.theme);
  applyDisplay();
  const yr = document.getElementById('year');
  if (yr) yr.textContent = toArDigits(new Date().getFullYear());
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
