// ============================================================
// pages-employer.js — لوحة صاحب العمل: الإحصائيات، الوظائف،
// محرر الإعلان، المتقدمون، وصفحة الشركة.
// ============================================================

import {
  state, api, esc, icon, avatar, jobLogo, badge, fmtDate, fmtDateTime,
  fmtRelative, fmtSalary, LABELS, sourceLabel, toast, openModal, confirmDialog, navigate,
  loading, formData, arPhrase, arNoun,
  dtFields, dtFieldsValue, parseNum, fmtNum,
} from './core.js';
// ui/uiPlural: نفس أسماء i18n لكن مسمّاة كده عشان dashboardPage فيها const t = stats.totals
import { t as ui, tPlural as uiPlural, noun as uiNoun } from './i18n-keys.js';

// أسماء مراحل مسار التوظيف مع صيغة العدد الصح: «3 مقابلات» / «مفيش طلبات»
// [الجمع، المفرد، المثنى] — الرقم بيفضل رقم في كل الحالات
const FUNNEL_KEYS = {
  applied: 'funnel.applied',
  screening: 'funnel.screening',
  shortlisted: 'funnel.shortlisted',
  interview: 'funnel.interview',
  offer: 'funnel.offer',
  hired: 'funnel.hired'
};

function funnelPhrase(f) {
  const key = FUNNEL_KEYS[f.stage];
  if (!key) return f.label || '';
  // نفس صيغة الأصل: صفر = جمع من غير رقم، 1/2 = رقم + مفرد/مثنى، غير كده رقم + جمع
  if (!f.count) return uiNoun(key, 'few');
  if (f.count === 1) return fmtNum(1) + ' ' + uiNoun(key, 'one');
  if (f.count === 2) return fmtNum(2) + ' ' + uiNoun(key, 'two');
  return fmtNum(f.count) + ' ' + uiNoun(key, 'few');
}

function funnelPercent(f, base) {
  if (!base) return fmtNum(0) + '٪';
  return fmtNum(Math.round((f.count / base) * 100)) + '٪';
}

// أعلى رقم في المسار هو الأساس للنسبة، مش أول مرحلة (ممكن تكون صفر)
function funnelBase(list) {
  return (list || []).reduce(function (m, f) { return Math.max(m, f.count || 0); }, 0);
}

const main = function () { return document.getElementById('main'); };

// يحوّل توقيت ISO لقيمة <input type="datetime-local"> بالساعة المحلية للجهاز (مش UTC)
function dtLocal(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// المرحلة اللي قبل كل مرحلة — للرجوع خطوة واحدة (نفس PREVIOUS_STAGE في lib/api.js)
const PREV_STAGE = {
  screening: 'applied', shortlisted: 'screening', interview: 'shortlisted',
  offer: 'interview', hired: 'offer', rejected: 'screening'
};
function stageLabel(status) { return (LABELS.stage && LABELS.stage[status]) || status; }

// المراحل اللي السيرفر بيقبل النقل ليها من كل مرحلة (نفس ALLOWED_TRANSITIONS)
const APP_NEXT = {
  applied: ['screening', 'shortlisted', 'rejected'],
  screening: ['shortlisted', 'interview', 'rejected'],
  shortlisted: ['interview', 'rejected'],
  interview: ['offer', 'rejected'],
  offer: ['hired', 'rejected'],
  hired: [],
  rejected: [],
  withdrawn: []
};

function guard() {
  if (!state.user) { navigate('/login?next=' + encodeURIComponent(location.pathname)); return false; }
  if (state.user.role !== 'employer') {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.guard.title')) + '</h2>' +
      '<p>' + esc(ui('emp.guard.body')) + '</p>' +
      '<a class="btn btn-primary" href="/login" data-link>' + esc(ui('emp.guard.login')) + '</a></div>';
    return false;
  }
  return true;
}

// ---------- لوحة التحكم ----------

export async function dashboardPage() {
  if (!guard()) return;
  const [stats, applicants] = await Promise.all([api('/employer/stats'), api('/employer/applicants?sort=score')]);
  const t = stats.totals;
  const maxWeek = Math.max.apply(null, stats.weeks.map(function (w) { return w.count; }).concat([1]));
  const maxFunnel = Math.max.apply(null, stats.funnel.map(function (f) { return f.count; }).concat([1]));

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('emp.dashboard')) + '</h1>' +
      '<p class="muted mb-0">' + esc((state.user.company && state.user.company.name) || ui('emp.yourCompany')) + '</p></div>' +
      '<div class="row"><a class="btn btn-outline btn-sm" href="/employer/company" data-link>' + esc(ui('emp.companyPage')) + '</a>' +
      '<a class="btn btn-primary btn-sm" href="/employer/jobs/new" data-link>' + icon('plus', 15) + ' ' + esc(ui('emp.newJob')) + '</a></div></div>' +

    '<div class="kpis">' +
      '<div class="stat"><div class="label">' + esc(ui('emp.kpi.published')) + '</div><div class="value">' + fmtNum(t.published) + '</div>' +
        '<div class="delta">' + uiPlural('emp.kpi.jobsTotal', t.jobs) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.kpi.applicants')) + '</div><div class="value">' + fmtNum(t.applicants) + '</div>' +
        '<div class="delta">' + esc(ui('emp.kpi.thisWeek', { n: '\u2066+' + fmtNum(t.newThisWeek) + '\u2069' })) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.kpi.interviews')) + '</div><div class="value">' + fmtNum(t.interviews) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.kpi.hired')) + '</div><div class="value">' + fmtNum(t.hired) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.kpi.views')) + '</div><div class="value">' + fmtNum(t.views) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.kpi.avgScore')) + '</div><div class="value">' + fmtNum(t.avgScore) + '%</div></div>' +
    '</div>' +

    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><div class="card-head"><h3 class="mb-0">' + esc(ui('emp.funnel.title')) + '</h3>' +
        '<span class="muted small">' + esc(ui('emp.funnel.sub')) + '</span></div>' +
        '<div class="funnel">' + stats.funnel.map(function (f) {
          return '<div class="funnel-row"><span>' + esc(funnelPhrase(f)) + '</span>' +
            (f.count ? '<div class="funnel-bar" style="width:' + Math.max(6, Math.round((f.count / maxFunnel) * 100)) + '%"></div>'
                     : '<div class="funnel-bar" style="width:2px;background:var(--line)"></div>') +
            '<strong>' + funnelPercent(f, funnelBase(stats.funnel)) + '</strong></div>';
        }).join('') + '</div></div>' +
      '<div class="card"><div class="card-head"><h3 class="mb-0">' + esc(ui('emp.weeks.title')) + '</h3></div>' +
        '<div class="spark">' + stats.weeks.map(function (w) {
          return '<div class="spark-bar" style="height:' + Math.max(4, Math.round((w.count / maxWeek) * 100)) + '%">' +
            '<span>' + w.count + '</span></div>';
        }).join('') + '</div>' +
        '<div class="row-between small muted mt-3"><span>' + esc(ui('emp.weeks.oldest')) + '</span><span>' + esc(ui('emp.weeks.thisWeek')) + '</span></div>' +
      '</div>' +
    '</div>' +

    '<div class="card mt-2"><div class="card-head"><h3 class="mb-0">' + esc(ui('emp.perf.title')) + '</h3>' +
      '<a class="small" href="/employer/jobs" data-link>' + esc(ui('emp.perf.all')) + '</a></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr>' +
        '<th>' + esc(ui('emp.th.job')) + '</th><th>' + esc(ui('emp.th.status')) + '</th><th>' + esc(ui('emp.th.views')) + '</th><th>' + esc(ui('emp.th.applicants')) + '</th><th>' + esc(ui('emp.th.shortlisted')) + '</th><th>' + esc(ui('emp.th.hired')) + '</th><th>' + esc(ui('emp.th.rate')) + '</th><th>' + esc(ui('emp.th.action')) + '</th>' +
      '</tr></thead><tbody>' +
        (stats.byJob.length ? stats.byJob.map(function (j) {
          const rate = j.views ? Math.round((j.applicants / j.views) * 100) : 0;
          return '<tr><td><strong>' + esc(j.title) + '</strong></td>' +
            '<td>' + statusChip(j.status) + '</td>' +
            '<td>' + j.views + '</td><td>' + j.applicants + '</td><td>' + j.shortlisted + '</td><td>' + j.hired + '</td>' +
            '<td>' + rate + '%</td>' +
            '<td><a class="btn btn-outline btn-sm" href="/employer/jobs/' + esc(j.id) + '/applicants" data-link>' + esc(ui('emp.viewApplicants')) + '</a></td></tr>';
        }).join('') : '<tr><td colspan="8" class="muted">' + esc(ui('emp.noJobs')) + '</td></tr>') +
      '</tbody></table></div></div>' +

    '<div class="card mt-2"><div class="card-head"><h3 class="mb-0">' + esc(ui('emp.top.title')) + '</h3>' +
      '<a class="small" href="/employer/applicants" data-link>' + esc(ui('emp.top.all')) + '</a></div>' +
      '<div class="stack">' + (applicants.applicants.slice(0, 5).map(function (a) {
        return '<div class="row-between card" style="padding:12px">' +
          '<div class="row">' + avatar(a.applicant) + '<div><strong>' + esc(a.applicant.name) + '</strong>' +
          '<div class="muted small">' + esc(a.job ? a.job.title : '') + ' · ' + fmtRelative(a.createdAt) + '</div></div></div>' +
          '<div class="row"><span class="score"><span class="score-num">' + fmtNum(a.match ? a.match.total : 0) + '٪</span>' +
          '<span class="score-bar"><i style="width:' + (a.match ? a.match.total : 0) + '%"></i></span></span>' +
          badge(a.status) + '</div></div>';
      }).join('') || '<div class="empty">' + esc(ui('emp.top.empty')) + '</div>') + '</div></div>';

  // ---------- مؤشرات إضافية: مقارنة بالشهر السابق، وقت الرد، إعلانات متراكمة، هدف شهري ----------
  const insights = await api('/employer/insights').catch(function () { return null; });
  if (!insights) return;
  // الرقم بإشارته معزول LRI/PDI عشان «+9» ما تتقلبش لـ«9+» في سياق عربي
  const deltaText = ui('emp.ins.vsLastMonth', {
    delta: '\u2066' + (insights.applicants.delta >= 0 ? '+' : '') + insights.applicants.delta + '\u2069'
  });
  const goalHtml = insights.goal
    ? '<div class="row-between mt-2"><span class="small">' + esc(ui('emp.ins.goal', { n: insights.goal.monthlyHires })) + '</span>' +
      '<strong class="small">' + insights.hiredThisMonth + ' / ' + insights.goal.monthlyHires + '</strong></div>' +
      '<div class="score-bar" style="display:block"><i style="width:' +
        Math.min(100, Math.round((insights.hiredThisMonth / insights.goal.monthlyHires) * 100)) + '%"></i></div>'
    : '<button class="btn btn-outline btn-sm mt-2" id="setGoal">' + esc(ui('emp.ins.setGoal')) + '</button>';

  main().insertAdjacentHTML('beforeend',
    '<div class="grid grid-3 mt-2" style="align-items:start">' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('emp.ins.monthApplicants')) + '</h3>' +
        '<div class="value" style="font-size:1.6rem">' + fmtNum(insights.applicants.thisMonth) + '</div>' +
        '<div class="small ' + (insights.applicants.delta >= 0 ? 'ok' : 'muted') + '">' + esc(deltaText) + '</div>' + goalHtml + '</div>' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('emp.ins.avgResponse')) + '</h3>' +
        '<div class="value" style="font-size:1.6rem">' +
          (insights.avgResponseHours === null ? '—' : uiPlural('emp.ins.hours', insights.avgResponseHours)) + '</div>' +
        '<div class="small muted">' + esc(ui('emp.ins.basedOn', { n: uiPlural('emp.ins.responded', insights.responseSampleSize) })) + '</div></div>' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('emp.ins.stale')) + '</h3>' +
        (insights.staleJobs.length
          ? '<ul class="small" style="margin:0;padding-inline-start:16px">' + insights.staleJobs.slice(0, 4).map(function (j) {
              return '<li><a href="/employer/jobs/' + esc(j.id) + '/applicants" data-link>' + esc(j.title) + '</a>' +
                ' — ' + uiPlural('emp.ins.staleWaiting', j.waiting) + esc(ui('emp.ins.staleOldest', { n: uiPlural('emp.ins.days', j.oldestDays) })) + '</li>';
            }).join('') + '</ul>'
          : '<div class="small muted">' + esc(ui('emp.ins.allGood')) + '</div>') + '</div>' +
    '</div>' +
    '<div class="row mt-2"><a class="btn btn-outline btn-sm" href="/employer/report" data-link>' + icon('download', 15) + ' ' + esc(ui('emp.report')) + '</a></div>');

  const goalBtn = document.getElementById('setGoal');
  if (goalBtn) {
    goalBtn.addEventListener('click', function () {
      openModal({
        title: ui('emp.goal.title'),
        body: '<div class="field"><label>' + esc(ui('emp.goal.label')) + '</label>' +
          '<input class="input" type="text" inputmode="numeric" min="1" max="100" id="goalInput" value="3" /></div>',
        footer: '<button class="btn btn-primary" id="saveGoal">' + esc(ui('emp.goal.save')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#saveGoal').addEventListener('click', async function () {
            try {
              await api('/employer/goal', { method: 'POST', body: { monthlyHires: parseNum(root.querySelector('#goalInput').value) } });
              close();
              toast(ui('emp.goal.saved'), 'success');
              dashboardPage();
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  }
}

// ---------- تقرير اللوحة (طباعة / PDF) ----------

export async function reportPage() {
  if (!guard()) return;
  // الفترة جاية من الرابط (?days=) عشان الطباعة والتصدير يفضلوا على نفس اللي اختاره
  const q = new URLSearchParams(location.search);
  let days = Math.max(0, Math.min(3650, Number(q.get('days')) || 0));
  let stats = null;
  let insights = null;
  try {
    const res = await Promise.all([api('/employer/stats' + (days ? '?days=' + days : '')), api('/employer/insights')]);
    stats = res[0]; insights = res[1];
  } catch (e) {
    main().innerHTML =
      '<div class="row-between mb-2"><h1 class="mb-0">' + esc(ui('emp.rep.title')) + '</h1></div>' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('emp.rep.loadFail')) + '</h3>' +
        '<p class="muted small">' + esc(ui('emp.rep.loadFailBody')) + '</p>' +
        '<button class="btn btn-sm" id="repRetry" data-retry>' + esc(ui('emp.an.retry')) + '</button></div>';
    const rb = document.getElementById('repRetry');
    if (rb) rb.addEventListener('click', function () { rb.disabled = true; reportPage(); });
    return;
  }
  const PERIODS = [
    { d: 0, key: 'emp.rep.periodAll' },
    { d: 365, key: 'emp.rep.periodYear' },
    { d: 90, key: 'emp.rep.period90' },
    { d: 30, key: 'emp.rep.period30' },
    { d: 7, key: 'emp.rep.period7' }
  ];
  const t = stats.totals;
  // صاحب عمل لسه منشرش: تقرير كله أصفار مبيقولش حاجة — بنقوله ينشر إعلان الأول
  if (!(t.jobs || 0)) {
    main().innerHTML =
      '<div class="row-between mb-2 no-print"><div><h1 class="mb-0">' + esc(ui('emp.rep.title')) + '</h1>' +
        '<p class="muted mb-0">' + esc(ui('emp.rep.sub')) + '</p></div>' +
        '<a class="btn btn-ghost btn-sm" href="/employer" data-link>' + esc(ui('emp.rep.back')) + '</a></div>' +
      '<div class="card" style="text-align:center"><h3 class="mb-1">' + esc(ui('emp.rep.emptyTitle')) + '</h3>' +
        '<p class="muted small">' + esc(ui('emp.rep.emptyBody')) + '</p>' +
        '<a class="btn btn-primary btn-sm" href="/employer/jobs/new" data-link>' + esc(ui('emp.newJob')) + '</a></div>';
    return;
  }
  const noteText = days ? ui('emp.rep.periodNote', { span: uiPlural('emp.rep.days', days) }) : '';
  main().innerHTML =
    '<div class="row-between mb-2 no-print" style="gap:10px;flex-wrap:wrap;align-items:flex-start">' +
      '<div><a class="small muted" data-link href="/employer">&larr; ' + esc(ui('emp.rep.back')) + '</a>' +
      '<h1 class="mb-0">' + esc(ui('emp.rep.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('emp.rep.sub')) + '</p></div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' +
      '<select class="select" id="repPeriod" style="max-width:170px" aria-label="' + esc(ui('emp.rep.periodLabel')) + '">' +
        PERIODS.map(function (p) { return '<option value="' + p.d + '"' + (p.d === days ? ' selected' : '') + '>' + esc(ui(p.key)) + '</option>'; }).join('') +
      '</select>' +
      '<button class="btn btn-outline btn-sm" id="exportReport">' + icon('download', 15) + ' ' + esc(ui('emp.rep.export')) + '</button>' +
      '<button class="btn btn-primary btn-sm" id="printReport">' + icon('download', 15) + ' ' + esc(ui('emp.rep.print')) + '</button></div></div>' +
    '<div class="card"><h2>' + esc((state.user.company && state.user.company.name) || ui('emp.rep.companyFallback')) + '</h2>' +
      '<p class="muted small">' + esc(ui('emp.rep.date', { d: fmtDate(new Date().toISOString()) })) + '</p>' +
      '<p class="small muted mb-0" id="repPeriodNote"' + (days ? '' : ' hidden') + '>' + esc(noteText) + '</p>' +
      '<div class="grid grid-3 mt-2">' +
        '<div class="stat"><div class="label">' + esc(ui('emp.rep.kpiPublished')) + '</div><div class="value">' + fmtNum(t.published) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.rep.kpiApplicants')) + '</div><div class="value" id="kpiApplicants">' + fmtNum(t.applicants) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.rep.kpiHired')) + '</div><div class="value" id="kpiHired">' + fmtNum(t.hired) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.rep.kpiThisMonth')) + '</div><div class="value">' + fmtNum(insights.applicants.thisMonth) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.rep.kpiLastMonth')) + '</div><div class="value">' + fmtNum(insights.applicants.lastMonth) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.rep.kpiAvgResponse')) + '</div><div class="value">' +
          (insights.avgResponseHours === null ? '—' : esc(ui('emp.rep.hours', { n: insights.avgResponseHours }))) + '</div></div>' +
      '</div>' +
      '<div id="repTables"></div>' +
    '</div>';

  function tablesHtml(st) {
    return '<h3 class="mt-3">' + esc(ui('emp.rep.funnelTitle')) + '</h3>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>' + esc(ui('emp.rep.thStage')) + '</th><th>' + esc(ui('emp.rep.thCount')) + '</th><th>' + esc(ui('emp.rep.thPercent')) + '</th></tr></thead><tbody>' +
        st.funnel.map(function (f) {
          // العمود كان عنوانه «العدد» وفيه نسبة مئوية — بقى رقم فعلي + عمود نسبة لوحده
          return '<tr><td>' + esc(funnelPhrase(f)) + '</td><td>' + (f.count || 0) + '</td><td>' + funnelPercent(f, funnelBase(st.funnel)) + '</td></tr>';
        }).join('') +
      '</tbody></table></div>' +
      '<h3 class="mt-3">' + esc(ui('emp.rep.byJobTitle')) + '</h3>' +
      (st.byJob.length
        ? '<div class="table-wrap"><table class="table"><thead><tr><th>' + esc(ui('emp.rep.thJob')) + '</th><th>' + esc(ui('emp.rep.thStatus')) + '</th><th>' + esc(ui('emp.rep.thViews')) + '</th><th>' + esc(ui('emp.rep.thApplicants')) + '</th><th>' + esc(ui('emp.rep.thShortlisted')) + '</th><th>' + esc(ui('emp.rep.thHired')) + '</th></tr></thead><tbody>' +
          st.byJob.map(function (j) {
            return '<tr><td>' + esc(j.title) + '</td><td>' + statusChip(j.status) + '</td><td>' + j.views + '</td><td>' + j.applicants + '</td><td>' + j.shortlisted + '</td><td>' + j.hired + '</td></tr>';
          }).join('') +
        '</tbody></table></div>'
        : '<div class="empty">' + esc(ui('emp.rep.noJobs')) + ' <a href="/employer/jobs/new" data-link>' + esc(ui('emp.rep.publishOne')) + '</a></div>');
  }
  const tablesEl = document.getElementById('repTables');
  tablesEl.innerHTML = tablesHtml(stats);

  const periodSel = document.getElementById('repPeriod');
  periodSel.addEventListener('change', async function () {
    const want = Number(periodSel.value) || 0;
    periodSel.disabled = true;
    try {
      const fresh = await api('/employer/stats' + (want ? '?days=' + want : ''));
      // حماية من سباق الطلبات: لو المستخدم غيّر الفلتر تاني، تجاهل الرد القديم
      if (Number(periodSel.value) !== want) return;
      stats = fresh;
      days = want;
      history.replaceState({}, '', '/employer/report' + (want ? '?days=' + want : ''));
      document.getElementById('kpiApplicants').textContent = fresh.totals.applicants;
      document.getElementById('kpiHired').textContent = fresh.totals.hired;
      tablesEl.innerHTML = tablesHtml(fresh);
      const note = document.getElementById('repPeriodNote');
      note.hidden = !want;
      note.textContent = want
        ? ui('emp.rep.periodNote', { span: uiPlural('emp.rep.days', want) })
        : '';
    } catch (err) {
      toast(err.message, 'error');
      periodSel.value = String(days);
    } finally {
      periodSel.disabled = false;
    }
  });

  document.getElementById('printReport').addEventListener('click', function () { window.print(); });
  // تصدير CSV بـfetch + blob: لينك مباشر كان بيستبدل الصفحة بـJSON لو الطلب فشل،
  // و`toast` نجاح من غير ما نتأكد إن الملف نزل فعلًا كان بيكدب على المستخدم
  document.getElementById('exportReport').addEventListener('click', async function (e) {
    const btn = e.currentTarget;
    if (!stats.byJob.length) { toast(ui('emp.rep.exportEmpty'), 'error'); return; }
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch('/api/employer/report.csv' + (days ? '?days=' + days : ''), { credentials: 'same-origin' });
      if (!res.ok) throw new Error(ui('emp.rep.exportFailed'));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wazefni-report.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast(ui('emp.rep.exportedToast') + ' — ' + uiPlural('emp.rep.exportedChip', stats.byJob.length), 'success');
    } catch (err) {
      // رسالة fetch الافتراضية إنجليزي («Failed to fetch») — بنعرض العربي إلا لو السيرفر رد بعربي
      const msg = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('emp.rep.exportFailed'), 'error');
    } finally {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  });
}

// ---------- وظائفي ----------

// شريحة حالة الإعلان: كانت أي حالة غير published/draft بتطلع «مغلق» بالأحمر،
// فالإعلان اللي مستني مراجعة كان بيبان لصاحب العمل كأنه اتقفل.
function statusChip(status) {
  if (status === 'published') return '<span class="chip chip-brand">' + esc(ui('emp.status.published')) + '</span>';
  if (status === 'draft') return '<span class="chip">' + esc(ui('emp.status.draft')) + '</span>';
  if (status === 'pending_review') return '<span class="chip chip-accent">' + esc(ui('emp.status.review')) + '</span>';
  // الإعلان المجدول كان بيتعرض «مقفولة» بالأحمر
  if (status === 'scheduled') return '<span class="chip chip-info">' + esc(ui('emp.status.scheduled')) + '</span>';
  return '<span class="chip chip-danger">' + esc(ui('emp.status.closed')) + '</span>';
}

export async function jobsPage(keepFilter) {
  if (!guard()) return;
  let data;
  try {
    data = await api('/employer/jobs');
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.jobs.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="jobsRetry">' + esc(ui('emp.jobs.retry')) + '</button></div>';
    const r = document.getElementById('jobsRetry');
    if (r) r.addEventListener('click', function () { jobsPage(); });
    return;
  }
  // الراوتر بينده الصفحة بالـctx، فبناخد الفلتر بس لو كان نص فعلاً
  let filter = typeof keepFilter === 'string' ? keepFilter : 'all';
  const pendingCount = data.jobs.filter(function (j) { return j.status === 'pending_review'; }).length;
  const scheduledCount = data.jobs.filter(function (j) { return j.status === 'scheduled'; }).length;

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('emp.jobs.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('emp.jobs.counts', { published: data.counts.published, draft: data.counts.draft, closed: data.counts.closed })) +
        (pendingCount ? esc(ui('emp.jobs.countsExtra', { n: pendingCount })) : '') + '</p></div>' +
      '<a class="btn btn-primary" href="/employer/jobs/new" data-link>' + icon('plus', 16) + ' ' + esc(ui('emp.newJob')) + '</a></div>' +
    '<div class="pill-tabs mb-2" id="jobTabs">' +
      '<button data-f="all">' + esc(ui('emp.jobs.tabAll')) + '</button>' +
      '<button data-f="published">' + esc(ui('emp.jobs.tabPublished')) + '</button>' +
      '<button data-f="draft">' + esc(ui('emp.jobs.tabDraft')) + '</button>' +
      // الإعلانات اللي بانتظار المراجعة أو المجدولة مكانها كان في «الكل» بس
      (pendingCount ? '<button data-f="pending_review">' + esc(ui('emp.jobs.tabReview')) + ' (' + pendingCount + ')</button>' : '') +
      (scheduledCount ? '<button data-f="scheduled">' + esc(ui('emp.jobs.tabScheduled')) + ' (' + scheduledCount + ')</button>' : '') +
      '<button data-f="closed">' + esc(ui('emp.jobs.tabClosed')) + '</button>' +
    '</div>' +
    '<div id="jobsTable"></div>';

  function render() {
    const list = filter === 'all' ? data.jobs : data.jobs.filter(function (j) { return j.status === filter; });
    const box = document.getElementById('jobsTable');
    if (!list.length) {
      // «انشر أول وظيفة» مش صح لو عنده إعلانات بس مفيش في الحالة دي
      box.innerHTML = filter === 'all'
        ? '<div class="empty"><h3>' + esc(ui('emp.jobs.emptyTitle')) + '</h3><a class="btn btn-primary" href="/employer/jobs/new" data-link>' + esc(ui('emp.jobs.emptyAction')) + '</a></div>'
        : '<div class="empty"><h3>' + esc(ui('emp.jobs.emptyFiltered')) + '</h3><a class="btn btn-outline" href="/employer/jobs/new" data-link>' + esc(ui('emp.jobs.emptyAction')) + '</a></div>';
      return;
    }
    box.innerHTML = '<div class="stack">' + list.map(function (j) {
      return '<div class="card"><div class="row-between">' +
        '<div class="row">' + jobLogo(j.company) +
          '<div><a href="/jobs/' + esc(j.id) + '" data-link><strong>' + esc(j.title) + '</strong></a>' +
          '<div class="muted small">' + esc(j.city) + ' · ' + esc(LABELS.type[j.type]) + ' · ' + esc(fmtSalary(j.salaryMin, j.salaryMax)) + '</div></div>' +
        '</div>' +
        '<div class="row">' +
          statusChip(j.status) +
          // «0 متقدم» و«0 مشاهدة» مش جمل — لكل واحدة صيغتها
          '<span class="chip">' + (j.applicants ? esc(uiPlural('emp.jobs.applicantChip', j.applicants)) : esc(ui('emp.jobs.noApplicants'))) + '</span>' +
          '<span class="chip">' + (j.views ? esc(ui('emp.jobs.viewsChip', { n: j.views })) : esc(ui('emp.jobs.noViews'))) + '</span>' +
        '</div></div>' +
        // سبب الرفض من الإدارة كان بيوصل كإشعار بس، والإعلان كان يرجع «مسودة» من غير تفسير
        (j.reviewNote && j.status === 'draft' ? '<div class="small" style="color:var(--danger);margin-top:6px">' + esc(ui('emp.jobs.rejectedNote', { note: j.reviewNote })) + '</div>' : '') +
        '<div class="divider"></div>' +
        '<div class="row">' +
          '<a class="btn btn-outline btn-sm" href="/employer/jobs/' + esc(j.id) + '/applicants" data-link>' + esc(ui('emp.jobs.applicants')) + '</a>' +
          '<a class="btn btn-outline btn-sm" href="/employer/jobs/' + esc(j.id) + '/edit" data-link>' + esc(ui('emp.jobs.edit')) + '</a>' +
          '<button class="btn btn-ghost btn-sm" data-status="' + esc(j.id) + '" data-to="' + ((j.status === 'published' || j.status === 'pending_review') ? 'closed' : 'published') + '">' +
            esc((j.status === 'published' || j.status === 'pending_review') ? ui('emp.jobs.close') : ui('emp.jobs.publish')) + '</button>' +
          '<button class="btn btn-ghost btn-sm" data-dup="' + esc(j.id) + '">' + esc(ui('emp.jobs.duplicate')) + '</button>' +
          '<button class="btn btn-ghost btn-sm" data-del="' + esc(j.id) + '" style="color:var(--danger)">' + esc(ui('emp.jobs.delete')) + '</button>' +
        '</div></div>';
    }).join('') + '</div>';

    // كل إجراء هنا كان من غير try/catch: أي رفض من السيرفر = الزرار «مش شغال» من غير أي كلمة
    function actionFailed(err) {
      const msg = String(err && err.message || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('emp.jobs.actionFailed'), 'error');
    }
    box.querySelectorAll('[data-status]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const to = b.getAttribute('data-to');
        if (to === 'closed' && !(await confirmDialog(ui('emp.jobs.confirmCloseTitle'), ui('emp.jobs.confirmCloseBody'), ui('emp.jobs.confirmCloseOk')))) return;
        b.disabled = true;
        try {
          const res = await api('/jobs/' + b.getAttribute('data-status') + '/status', {
            method: 'POST', body: { status: to }
          });
          // السيرفر بيرجّع عدد الطلبات اللي اتسحبت مع القفل — كان بيتبعت ومحدش بيشوفه
          toast(to === 'closed'
            ? (res && res.withdrawn ? ui('emp.jobs.closedWithdrawn', { n: res.withdrawn }) : ui('emp.jobs.closedToast'))
            : ui('emp.jobs.publishedToast'), 'success');
          jobsPage(filter);
        } catch (err) {
          b.disabled = false;
          actionFailed(err);
        }
      });
    });
    box.querySelectorAll('[data-dup]').forEach(function (b) {
      b.addEventListener('click', async function () {
        b.disabled = true;
        try {
          await api('/jobs/' + b.getAttribute('data-dup') + '/duplicate', { method: 'POST' });
          toast(ui('emp.jobs.dupToast'), 'success');
          jobsPage(filter);
        } catch (err) {
          b.disabled = false;
          actionFailed(err);
        }
      });
    });
    box.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!(await confirmDialog(ui('emp.jobs.confirmDeleteTitle'), ui('emp.jobs.confirmDeleteBody'), ui('emp.jobs.confirmDeleteOk')))) return;
        b.disabled = true;
        try {
          const res = await api('/jobs/' + b.getAttribute('data-del'), { method: 'DELETE' });
          toast(res.message || ui('emp.jobs.deletedToast'), 'success');
          jobsPage(filter);
        } catch (err) {
          b.disabled = false;
          actionFailed(err);
        }
      });
    });
  }

  document.querySelectorAll('#jobTabs button').forEach(function (b) {
    if (b.getAttribute('data-f') === filter) b.classList.add('active');
    b.addEventListener('click', function () {
      document.querySelectorAll('#jobTabs button').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active');
      filter = b.getAttribute('data-f');
      render();
    });
  });
  render();
}

// ---------- محرر الإعلان ----------

export async function jobEditorPage(ctx) {
  if (!guard()) return;
  const id = ctx && ctx.params ? ctx.params.id : null;
  let job = null;
  if (id) {
    let res;
    try {
      res = await api('/jobs/' + id);
    } catch (err) {
      // قبل كده: فشل تحميل الإعلان كان بيرمي والصفحة تفضل فاضية من غير أي رسالة
      const m = String((err && err.message) || '');
      main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.ed.loadFail')) + '</h2>' +
        '<p class="small muted">' + esc(/[\u0600-\u06FF]/.test(m) ? m : ui('emp.ed.loadFailBody')) + '</p>' +
        '<div class="row" style="justify-content:center">' +
          '<button class="btn btn-primary btn-sm" id="edRetry">' + esc(ui('emp.ed.retry')) + '</button>' +
          '<a class="btn btn-ghost btn-sm" href="/employer/jobs" data-link>' + esc(ui('emp.ed.back')) + '</a></div></div>';
      const r = document.getElementById('edRetry');
      if (r) r.addEventListener('click', function () { r.disabled = true; jobEditorPage(ctx); });
      return;
    }
    job = res.job;
    if (job.employerId !== state.user.id) {
      main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.ed.notYours')) + '</h2></div>';
      return;
    }
  }
  let skills = job ? (job.skills || []).slice() : [];
  let questions = job ? (job.questions || []).slice() : [];

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(id ? ui('emp.ed.editJob') : ui('emp.ed.newJob')) + '</h1>' +
      '<p class="muted mb-0">' + esc(id ? ui('emp.ed.editHint') : ui('emp.ed.newHint')) + '</p></div>' +
      '<div class="row"><button type="button" class="btn btn-outline btn-sm" id="importJobBtn">' + esc(ui('emp.ed.import')) + '</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="suggestSkillsBtn">' + esc(ui('emp.ed.suggest')) + '</button>' +
      (id ? '<button type="button" class="btn btn-outline btn-sm" id="scheduleJobBtn">' + esc(ui('emp.ed.schedule')) + '</button>' : '') +
      '<a class="btn btn-ghost btn-sm" href="/employer/jobs" data-link>' + esc(ui('emp.ed.back')) + '</a></div></div>' +
    '<form class="card" id="jobForm">' +
      '<div class="grid grid-2">' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.title')) + '</label><input class="input" name="title" maxlength="120" value="' + esc(job ? job.title : '') + '" required /></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.dept')) + '</label><select class="select" name="dept">' +
          Object.keys(LABELS.dept).map(function (k) {
            return '<option value="' + k + '" ' + (job && job.dept === k ? 'selected' : '') + '>' + LABELS.dept[k] + '</option>';
          }).join('') + '</select></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.city')) + '</label><input class="input" name="city" maxlength="60" value="' + esc(job ? job.city : '') + '" required /></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.workMode')) + '</label><select class="select" name="workMode">' +
          Object.keys(LABELS.mode).map(function (k) {
            return '<option value="' + k + '" ' + (job && job.workMode === k ? 'selected' : '') + '>' + LABELS.mode[k] + '</option>';
          }).join('') + '</select></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.type')) + '</label><select class="select" name="type">' +
          Object.keys(LABELS.type).map(function (k) {
            return '<option value="' + k + '" ' + (job && job.type === k ? 'selected' : '') + '>' + LABELS.type[k] + '</option>';
          }).join('') + '</select></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.seniority')) + '</label><select class="select" name="seniority">' +
          Object.keys(LABELS.seniority).map(function (k) {
            return '<option value="' + k + '" ' + (job && job.seniority === k ? 'selected' : '') + '>' + LABELS.seniority[k] + '</option>';
          }).join('') + '</select></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.salaryMin')) + '</label><input class="input" name="salaryMin" type="text" inputmode="numeric" value="' + (job ? job.salaryMin : '') + '" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.salaryMax')) + '</label><input class="input" name="salaryMax" type="text" inputmode="numeric" value="' + (job ? job.salaryMax : '') + '" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.minYears')) + '</label><input class="input" name="minYears" type="text" inputmode="numeric" min="0" value="' + (job ? job.minYears : 0) + '" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.education')) + '</label><select class="select" name="education">' +
          Object.keys(LABELS.education).map(function (k) {
            return '<option value="' + k + '" ' + (job && job.education === k ? 'selected' : '') + '>' + LABELS.education[k] + '</option>';
          }).join('') + '</select></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.deadline')) + '</label><input class="input" name="deadline" type="date" value="' +
          (job ? new Date(job.deadline).toISOString().slice(0, 10) : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)) + '" /></div>' +
      '</div>' +
      '<div class="field"><label>' + esc(ui('emp.ed.f.summary')) + '</label><input class="input" name="summary" value="' + esc(job ? job.summary : '') + '" maxlength="200" /></div>' +
      '<div class="field"><label>' + esc(ui('emp.ed.f.description')) + '</label>' +
        '<textarea class="textarea" name="description" rows="10" maxlength="6000" required>' + esc(job ? job.description : '') + '</textarea>' +
        '<div class="hint">' + esc(ui('emp.ed.hintDescription')) + '</div></div>' +
      '<div class="grid grid-2">' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.titleEn')) + '</label><input class="input" dir="ltr" name="titleEn" value="' + esc(job && job.titleEn ? job.titleEn : '') + '" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.ed.f.descriptionEn')) + '</label><textarea class="textarea" dir="ltr" name="descriptionEn" rows="2">' + esc(job && job.descriptionEn ? job.descriptionEn : '') + '</textarea></div>' +
      '</div>' +
      '<div class="field"><label>' + esc(ui('emp.ed.f.skills')) + '</label>' +
        '<div class="row" id="skillsBox"></div>' +
        '<div class="row mt-1"><input class="input" id="skillInput" placeholder="' + esc(ui('emp.ed.skillPlaceholder')) + '" style="flex:1" />' +
        '<button type="button" class="btn btn-outline btn-sm" id="addSkill">' + esc(ui('emp.ed.add')) + '</button></div>' +
        '<div class="hint">' + esc(ui('emp.ed.skillsHint')) + '</div></div>' +
      '<div class="divider"></div>' +
      '<div class="field"><label>' + esc(ui('emp.ed.f.techTest')) + '</label>' +
        '<textarea class="textarea" name="techTestPrompt" rows="3" placeholder="' + esc(ui('emp.ed.techPlaceholder')) + '">' + esc(job && job.techTest ? job.techTest.prompt : '') + '</textarea>' +
        '<label class="check mt-1"><input type="checkbox" name="techTestRequired" ' + (job && job.techTest && job.techTest.required ? 'checked' : '') + ' /> ' + esc(ui('emp.ed.techRequired')) + '</label></div>' +
      '<div class="divider"></div>' +
      '<div class="row-between"><h3 class="mb-0">' + esc(ui('emp.ed.questions')) + '</h3>' +
        '<button type="button" class="btn btn-outline btn-sm" id="addQ">' + esc(ui('emp.ed.addQuestion')) + '</button></div>' +
      '<div id="qList" class="stack mt-1"></div>' +
      '<div class="row mt-2">' +
        '<button class="btn btn-primary" type="submit" data-mode="published">' + esc(job && job.status === 'published' ? ui('emp.ed.saveChanges') : ui('emp.ed.publish')) + '</button>' +
        '<button class="btn btn-outline" type="submit" data-mode="draft">' + esc(ui('emp.ed.saveDraft')) + '</button>' +
      '</div>' +
    '</form>';

  function renderSkills() {
    document.getElementById('skillsBox').innerHTML = skills.map(function (s) {
      return '<span class="chip chip-brand" data-skill="' + esc(s) + '">' + esc(s) + '<span class="x">×</span></span>';
    }).join('') || '<span class="muted small">' + esc(ui('emp.ed.noSkills')) + '</span>';
    document.querySelectorAll('#skillsBox .x').forEach(function (x) {
      x.addEventListener('click', function () {
        skills = skills.filter(function (s) { return s !== x.parentElement.getAttribute('data-skill'); });
        renderSkills();
      });
    });
  }
  function renderQuestions() {
    document.getElementById('qList').innerHTML = questions.map(function (q, i) {
      return '<div class="row"><input class="input" data-q="' + i + '" value="' + esc(q.text || '') + '" placeholder="' + esc(ui('emp.ed.qPlaceholder')) + '" style="flex:1" />' +
        '<label class="check"><input type="checkbox" data-qreq="' + i + '" ' + (q.required ? 'checked' : '') + ' /> ' + esc(ui('emp.ed.qRequired')) + '</label>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-delq="' + i + '" style="color:var(--danger)">×</button></div>';
    }).join('') || '<p class="small muted">' + esc(ui('emp.ed.noQuestions')) + '</p>';
    document.querySelectorAll('[data-q]').forEach(function (inp) {
      inp.addEventListener('input', function () { questions[Number(inp.getAttribute('data-q'))].text = inp.value; });
    });
    document.querySelectorAll('[data-qreq]').forEach(function (inp) {
      inp.addEventListener('change', function () { questions[Number(inp.getAttribute('data-qreq'))].required = inp.checked; });
    });
    document.querySelectorAll('[data-delq]').forEach(function (b) {
      b.addEventListener('click', function () {
        questions.splice(Number(b.getAttribute('data-delq')), 1);
        renderQuestions();
      });
    });
  }
  document.getElementById('addSkill').addEventListener('click', function () {
    const inp = document.getElementById('skillInput');
    const v = inp.value.trim();
    if (!v) { toast(ui('emp.ed.errSkillEmpty'), 'error'); return; }
    // المقارنة بحروف صغيرة: «React» و«react» نفس المهارة، وقبل كده كانوا بيتضافوا مرتين
    if (skills.some(function (s) { return String(s).toLowerCase() === v.toLowerCase(); })) {
      toast(ui('emp.ed.errSkillDup', { s: v }), 'error');
      inp.value = '';
      return;
    }
    if (skills.length >= 15) { toast(ui('emp.ed.errSkillMax'), 'error'); return; }
    skills.push(v);
    inp.value = '';
    renderSkills();
  });
  document.getElementById('skillInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('addSkill').click(); }
  });
  document.getElementById('addQ').addEventListener('click', function () {
    // السيرفر بيقصّ عند ٦ أسئلة، فالسؤال السابع كان بيختفي بعد الحفظ من غير رسالة
    if (questions.length >= 6) { toast(ui('emp.ed.errQuestionMax'), 'error'); return; }
    questions.push({ text: '', required: false });
    renderQuestions();
  });
  renderSkills(); renderQuestions();

  document.getElementById('jobForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const mode = e.submitter ? e.submitter.getAttribute('data-mode') : 'published';
    const data = formData(e.target);
    ['salaryMin', 'salaryMax', 'minYears'].forEach(function (k) {
      if (data[k] != null && data[k] !== '') data[k] = String(parseNum(data[k]));
    });
    data.techTest = data.techTestPrompt ? { prompt: data.techTestPrompt, required: data.techTestRequired === 'on' } : null;
    delete data.techTestPrompt;
    delete data.techTestRequired;
    data.skills = skills;
    data.questions = questions.filter(function (q) { return q.text; });
    data.status = mode;
    // فحص محلي قبل ما نروح للسيرفر: راتب أدنى أكبر من الأعلى، أو موعد فات
    if (Number(data.minYears) > 50) { toast(ui('emp.ed.errMinYears'), 'error'); return; }
    const salMin = Number(data.salaryMin) || 0;
    const salMax = Number(data.salaryMax) || 0;
    if (salMin > 0 && salMax > 0 && salMin > salMax) { toast(ui('emp.ed.errSalaryRange'), 'error'); return; }
    if (data.deadline) {
      const dl = new Date(data.deadline);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      // بنسمح بالموعد القديم لو هو نفسه المحفوظ أصلاً، عشان صاحب الإعلان القديم
      // يقدر يعدّل أي حاجة تانية من غير ما يتقفل عليه الحفظ
      const originalDl = job && job.deadline ? new Date(job.deadline).toISOString().slice(0, 10) : null;
      if (!isNaN(dl.getTime()) && dl.getTime() < today.getTime() && data.deadline !== originalDl) { toast(ui('emp.ed.errDeadlinePast'), 'error'); return; }
    }
    try {
      const res = id ? await api('/jobs/' + id, { method: 'PUT', body: data }) : await api('/jobs', { method: 'POST', body: data });
      const sentToReview = mode === 'published' && res && res.job && res.job.status === 'pending_review';
      const fallback = id
        ? (mode === 'published' ? ui('emp.ed.savedChanges') : ui('emp.ed.savedDraft'))
        : (mode === 'published' ? ui('emp.ed.published') : ui('emp.ed.savedDraft'));
      toast(sentToReview ? ui('emp.ed.sentToReview') : fallback, 'success');
      navigate('/employer/jobs');
    } catch (err) { toast(err.message, 'error'); }
  });

  // استيراد إعلان من نص (بند 280)
  const importBtn = document.getElementById('importJobBtn');
  if (importBtn) importBtn.addEventListener('click', function () {
    openModal({
      title: ui('emp.ed.importTitle'),
      wide: true,
      body: '<p class="small muted">' + esc(ui('emp.ed.importBody')) + '</p>' +
        '<textarea class="textarea" id="importText" rows="10" placeholder="' + esc(ui('emp.ed.importPlaceholder')) + '"></textarea>',
      footer: '<button class="btn btn-primary" id="doImport">' + esc(ui('emp.ed.extract')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#doImport').addEventListener('click', async function () {
          const text = root.querySelector('#importText').value;
          try {
            const res = await api('/employer/jobs/import', { method: 'POST', body: { text: text } });
            const form = document.getElementById('jobForm');
            const d = res.draft;
            form.querySelector('[name=title]').value = d.title;
            form.querySelector('[name=city]').value = d.city;
            form.querySelector('[name=description]').value = d.description;
            form.querySelector('[name=summary]').value = d.summary || '';
            if (d.salaryMin) form.querySelector('[name=salaryMin]').value = d.salaryMin;
            if (d.salaryMax) form.querySelector('[name=salaryMax]').value = d.salaryMax;
            if (form.querySelector('[name=workMode]')) form.querySelector('[name=workMode]').value = d.workMode;
            if (form.querySelector('[name=type]')) form.querySelector('[name=type]').value = d.type;
            d.skills.forEach(function (sk) { if (skills.indexOf(sk) === -1) skills.push(sk); });
            renderSkills();
            close();
            toast(ui('emp.ed.extractedToast', { n: d.skills.length }), 'success');
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    });
  });

  // اقتراح مهارات من الوصف (بند 284)
  const suggestBtn = document.getElementById('suggestSkillsBtn');
  if (suggestBtn) suggestBtn.addEventListener('click', async function () {
    const text = document.getElementById('jobForm').querySelector('[name=description]').value;
    try {
      const res = await api('/employer/suggest-skills', { method: 'POST', body: { text: text } });
      if (!res.suggestions.length) return toast(ui('emp.ed.noSuggestions'), 'error');
      openModal({
        title: ui('emp.ed.suggestTitle'),
        body: '<p class="small muted">' + esc(ui('emp.ed.suggestBody')) + '</p><div class="row" id="sugBox" style="flex-wrap:wrap;gap:8px">' +
          res.suggestions.map(function (s) {
            return '<button type="button" class="chip chip-click" data-add="' + esc(s.skill) + '">' + esc(s.skill) +
              (s.usedInJobs ? ' (' + s.usedInJobs + ')' : '') + '</button>';
          }).join('') + '</div>',
        footer: '<button class="btn btn-ghost" data-close>' + esc(ui('emp.ed.done')) + '</button>',
        onMount: function (root) {
          root.querySelectorAll('[data-add]').forEach(function (b) {
            b.addEventListener('click', function () {
              const sk = b.getAttribute('data-add');
              if (skills.indexOf(sk) === -1) { skills.push(sk); renderSkills(); }
              b.disabled = true;
            });
          });
        }
      });
    } catch (err) { toast(err.message, 'error'); }
  });

  // جدولة نشر الإعلان (بند 282)
  const scheduleBtn = document.getElementById('scheduleJobBtn');
  if (scheduleBtn) scheduleBtn.addEventListener('click', function () {
    openModal({
      title: ui('emp.ed.scheduleTitle'),
      body: '<div class="field"><label>' + esc(ui('emp.ed.scheduleWhen')) + '</label>' + dtFields('schedAt') + '</div>' +
        '<p class="small muted">' + esc(ui('emp.ed.scheduleBody')) + '</p>',
      footer: '<button class="btn btn-primary" id="doSchedule">' + esc(ui('emp.ed.scheduleAction')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#doSchedule').addEventListener('click', async function () {
          const at = dtFieldsValue(root, 'schedAt');
          if (!at) return toast(ui('emp.ed.pickTime'), 'error');
          try {
            await api('/jobs/' + id + '/schedule', { method: 'POST', body: { at: at } });
            close();
            toast(ui('emp.ed.scheduledToast'), 'success');
            navigate('/employer/jobs');
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    });
  });
}

// ---------- المتقدمون ----------

export async function applicantsPage(ctx) {
  if (!guard()) return;
  const params = new URLSearchParams(location.search);
  const jobId = params.get('jobId') || '';
  let jobsData, appsData;
  try {
    const both = await Promise.all([
      api('/employer/jobs'),
      api('/employer/applicants?sort=score' + (jobId ? '&jobId=' + encodeURIComponent(jobId) : ''))
    ]);
    jobsData = both[0];
    appsData = both[1];
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.app.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('emp.app.loadErrBody')) + '</p>' +
      '<button class="btn btn-primary" id="appRetry" data-retry>' + esc(ui('emp.app.retry')) + '</button></div>';
    const r = document.getElementById('appRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; applicantsPage(ctx); });
    return;
  }
  // الفلاتر جاية من الرابط عشان الـrefresh والرجوع ميرجعوش كل حاجة من الأول
  const SORTS = ['score', 'rating', 'new'];
  let filters = {
    status: LABELS.stage[params.get('status')] ? params.get('status') : '',
    starred: params.get('starred') === '1',
    minScore: Math.max(0, Number(params.get('minScore')) || 0),
    sort: SORTS.indexOf(params.get('sort')) !== -1 ? params.get('sort') : 'score',
    q: String(params.get('q') || '').slice(0, 80)
  };

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('emp.app.title')) + '</h1>' +
      '<p class="muted mb-0" id="appCount">' + esc(applicantCountText(appsData.total, ui('emp.app.hintScore'))) + '</p></div>' +
      '<div class="row"><button class="btn btn-outline btn-sm" id="viewToggle">' + esc(ui('emp.app.boardView')) + '</button>' +
      '<a class="btn btn-outline btn-sm" id="exportApplicants" href="/api/employer/applicants/export' + (jobId ? '?jobId=' + encodeURIComponent(jobId) : '') + '">' + icon('download', 16) + ' ' + esc(ui('emp.app.export')) + '</a></div></div>' +
    '<div class="card mb-2"><div class="row">' +
      '<select class="select" id="jobFilter" style="max-width:260px"><option value="">' + esc(ui('emp.app.allJobs')) + '</option>' +
        jobsData.jobs.map(function (j) {
          return '<option value="' + esc(j.id) + '" ' + (jobId === j.id ? 'selected' : '') + '>' + esc(j.title) + ' (' + j.applicants + ')</option>';
        }).join('') + '</select>' +
      '<select class="select" id="statusFilter" style="max-width:180px"><option value="">' + esc(ui('emp.app.allStages')) + '</option>' +
        Object.keys(LABELS.stage).map(function (s) { return '<option value="' + s + '">' + LABELS.stage[s] + '</option>'; }).join('') +
      '</select>' +
      '<input class="input" id="applicantSearch" placeholder="' + esc(ui('emp.app.searchPlaceholder')) + '" style="max-width:220px" />' +
      '<input class="input" id="minScore" type="text" inputmode="numeric" placeholder="' + esc(ui('emp.app.minScorePlaceholder')) + '" style="max-width:150px" />' +
      '<button class="btn btn-ghost btn-sm" id="blindToggle">' + esc(ui('emp.app.blind')) + '</button>' +
      '<label class="check"><input type="checkbox" id="starredOnly" /> ' + esc(ui('emp.app.starredOnly')) + '</label>' +
      '<select class="select" id="sortBy" style="max-width:170px">' +
        '<option value="score">' + esc(ui('emp.app.sortScore')) + '</option><option value="rating">' + esc(ui('emp.app.sortRating')) + '</option><option value="new">' + esc(ui('emp.app.sortNew')) + '</option>' +
      '</select>' +
    '</div></div>' +
    '<div id="bulkBar" class="card mb-2 hidden" style="background:var(--brand-100)">' +
      '<div class="row"><strong id="selCount">0</strong><span>' + esc(ui('emp.app.selected')) + '</span>' +
        '<span class="small hidden" id="selHidden" style="color:var(--danger)"></span>' +
        '<select class="select" id="bulkStage" style="max-width:200px"><option value="">' + esc(ui('emp.app.moveStage')) + '</option>' +
          Object.keys(LABELS.stage).map(function (s) { return '<option value="' + s + '">' + LABELS.stage[s] + '</option>'; }).join('') +
        '</select>' +
        '<input class="input" id="bulkReason" placeholder="' + esc(ui('emp.app.reasonPlaceholder')) + '" style="max-width:220px" />' +
        '<button class="btn btn-primary btn-sm" id="bulkApply">' + esc(ui('emp.app.apply')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="bulkCompare">' + esc(ui('emp.app.compareSelected')) + '</button></div>' +
    '</div>' +
    '<div id="appTable"></div>' +
    '<div id="appBoard" class="hidden mt-2"></div>';

  // القيم المحفوظة تظهر في عناصر الفلتر نفسها، مش بس تتطبق في السكوت
  (function initFilterControls() {
    const st = document.getElementById('statusFilter'); if (st) st.value = filters.status;
    const q1 = document.getElementById('applicantSearch'); if (q1) q1.value = filters.q;
    const m1 = document.getElementById('minScore'); if (m1) m1.value = filters.minScore || '';
    const sr = document.getElementById('starredOnly'); if (sr) sr.checked = filters.starred;
    const so = document.getElementById('sortBy'); if (so) so.value = filters.sort;
  })();

  let selected = new Set();

  function applyFilters() {
    let list = appsData.applicants.slice();
    if (filters.status) list = list.filter(function (a) { return a.status === filters.status; });
    if (filters.starred) list = list.filter(function (a) { return a.starred; });
    if (filters.minScore) list = list.filter(function (a) { return (a.match ? a.match.total : 0) >= filters.minScore; });
    if (filters.q) {
      const term = filters.q.toLowerCase();
      list = list.filter(function (a) {
        const name = String(a.applicant && a.applicant.name || '').toLowerCase();
        const skills = (a.applicant && a.applicant.skills || []).join(' ').toLowerCase();
        return name.indexOf(term) !== -1 || skills.indexOf(term) !== -1;
      });
    }
    if (filters.sort === 'score') list.sort(function (a, b) { return (b.match ? b.match.total : 0) - (a.match ? a.match.total : 0); });
    if (filters.sort === 'rating') list.sort(function (a, b) { return b.rating - a.rating; });
    if (filters.sort === 'new') list.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    return list;
  }

  // رابط التصدير كان بياخد رقم الوظيفة بس، فالملف يطلع مختلف عن اللي على الشاشة
  function syncExportHref() {
    const a = document.getElementById('exportApplicants');
    if (!a) return;
    const p = [];
    if (jobId) p.push('jobId=' + encodeURIComponent(jobId));
    if (filters.status) p.push('status=' + encodeURIComponent(filters.status));
    if (filters.q) p.push('q=' + encodeURIComponent(filters.q));
    if (filters.minScore) p.push('minScore=' + encodeURIComponent(filters.minScore));
    if (filters.starred) p.push('starred=1');
    if (filters.sort) p.push('sort=' + encodeURIComponent(filters.sort));
    a.setAttribute('href', '/api/employer/applicants/export' + (p.length ? '?' + p.join('&') : ''));
  }

  // الفلاتر في الرابط: refresh أو مشاركة اللينك يفتح على نفس القائمة
  function syncUrl() {
    const p = new URLSearchParams();
    if (jobId) p.set('jobId', jobId);
    if (filters.status) p.set('status', filters.status);
    if (filters.q) p.set('q', filters.q);
    if (filters.minScore) p.set('minScore', String(filters.minScore));
    if (filters.starred) p.set('starred', '1');
    if (filters.sort !== 'score') p.set('sort', filters.sort);
    const qs = p.toString();
    try { history.replaceState({}, '', '/employer/applicants' + (qs ? '?' + qs : '')); } catch (e) { /* متصفح قديم */ }
  }

  function render() {
    const list = applyFilters();
    syncExportHref();
    syncUrl();
    // العدّاد + تلميح الترتيب الحالي (ديناميكي عشان ما يكذبش لو المستخدم غيّر الترتيب)
    const hintKey = filters.sort === 'new' ? 'emp.app.hintNew' : filters.sort === 'rating' ? 'emp.app.hintRating' : 'emp.app.hintScore';
    // صفر متقدمين: «0 متقدم واحد» شكلها غلط، فبنقولها بالكلام
    document.getElementById('appCount').textContent = list.length
      ? applicantCountText(list.length, ui(hintKey))
      : ui('emp.app.countZero', { hint: ui(hintKey) });
    const box = document.getElementById('appTable');
    if (!list.length) {
      const filtered = !!(filters.status || filters.starred || filters.minScore || filters.q);
      box.innerHTML = '<div class="empty"><h3>' + esc(ui(filtered ? 'emp.app.emptyFiltered' : 'emp.app.empty')) + '</h3>' +
        (filtered ? '<button class="btn btn-ghost btn-sm" id="appClearFilters">' + esc(ui('emp.app.clearFilters')) + '</button>' : '') + '</div>';
      const clear = document.getElementById('appClearFilters');
      if (clear) clear.addEventListener('click', function () {
        filters = { status: '', starred: false, minScore: 0, sort: filters.sort, q: '' };
        const s1 = document.getElementById('statusFilter'); if (s1) s1.value = '';
        const q1 = document.getElementById('applicantSearch'); if (q1) q1.value = '';
        const m1 = document.getElementById('minScore'); if (m1) m1.value = '';
        const st = document.getElementById('starredOnly'); if (st) st.checked = false;
        render();
      });
      return;
    }
    box.innerHTML = '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th style="width:34px"></th><th>' + esc(ui('emp.app.thApplicant')) + '</th><th>' + esc(ui('emp.app.thJob')) + '</th><th>' + esc(ui('emp.app.thSource')) + '</th><th>' + esc(ui('emp.app.thMatch')) + '</th><th>' + esc(ui('emp.app.thStage')) + '</th><th>' + esc(ui('emp.app.thRating')) + '</th><th>' + esc(ui('emp.app.thApplied')) + '</th><th>' + esc(ui('emp.th.action')) + '</th></tr></thead><tbody>' +
      list.map(function (a) {
        const score = a.match ? a.match.total : 0;
        return '<tr>' +
          '<td><input type="checkbox" data-sel="' + a.id + '" ' + (selected.has(a.id) ? 'checked' : '') + ' /></td>' +
          '<td><div class="row">' + avatar(a.applicant, 'sm') + '<div><strong>' + esc(a.applicant.name) + '</strong>' +
            '<div class="muted small">' + esc(a.applicant.title || '') + ' · ' + esc(a.applicant.city || '') + '</div></div></div></td>' +
          '<td class="small">' + esc(a.job ? a.job.title : '') + '</td>' +
          '<td class="small muted" data-source="' + esc(a.source || '') + '">' + esc(sourceLabel(a.source)) + '</td>' +
          '<td><span class="score"><span class="score-num">' + fmtNum(score) + '٪</span>' +
            '<span class="score-bar"><i style="width:' + score + '%"></i></span></span></td>' +
          '<td>' + badge(a.status) + '</td>' +
          '<td class="nowrap">' + (a.rating ? '★'.repeat(a.rating) : '<span class="muted small">—</span>') + '</td>' +
          '<td class="small muted nowrap">' + fmtRelative(a.createdAt) + '</td>' +
          '<td class="nowrap"><button class="btn btn-outline btn-sm" data-open="' + a.id + '">' + esc(ui('emp.app.openProfile')) + '</button> ' +
            '<a class="btn btn-ghost btn-sm" data-link href="/employer/applicants/' + esc(a.id) + '">' + esc(ui('emp.app.openPage')) + '</a>' +
            (PREV_STAGE[a.status] ? ' <button class="btn btn-ghost btn-sm" data-back="' + esc(a.id) + '" data-from="' + esc(a.status) + '">' + esc(ui('emp.app.backBtn')) + '</button>' : '') +
          '</td>' +
        '</tr>';
      }).join('') + '</tbody></table></div></div>';

    box.querySelectorAll('[data-back]').forEach(function (b) {
      b.addEventListener('click', function () {
        const from = b.getAttribute('data-from');
        const to = PREV_STAGE[from];
        if (!to) return;
        openModal({
          title: ui('emp.app.backTitle'),
          body: '<p class="small muted">' + esc(ui('emp.app.backBody', { from: stageLabel(from), to: stageLabel(to) })) + '</p>' +
            '<div class="field"><label>' + esc(ui('emp.app.backReason')) + '</label>' +
            '<textarea class="textarea" id="backReason" rows="2"></textarea></div>',
          footer: '<button class="btn btn-primary" id="doBack">' + esc(ui('emp.app.backConfirm')) + '</button>' +
            '<button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
          onMount: function (root, close) {
            root.querySelector('#doBack').addEventListener('click', async function () {
              const send = root.querySelector('#doBack');
              if (send.disabled) return;
              send.disabled = true;
              try {
                await api('/applications/' + b.getAttribute('data-back'), {
                  method: 'PATCH', body: { back: true, note: root.querySelector('#backReason').value }
                });
                close();
                toast(ui('emp.app.backDone', { to: stageLabel(to) }), 'success');
                applicantsPage(ctx);
              } catch (err) {
                const m = String((err && err.message) || '');
                toast(/[\u0600-\u06FF]/.test(m) ? m : ui('emp.app.backFail'), 'error');
                send.disabled = false;
              }
            });
          }
        });
      });
    });
    box.querySelectorAll('[data-sel]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        if (cb.checked) selected.add(cb.getAttribute('data-sel'));
        else selected.delete(cb.getAttribute('data-sel'));
        updateBulk();
      });
    });
    updateBulk();
    box.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        const app = appsData.applicants.filter(function (x) { return x.id === b.getAttribute('data-open'); })[0];
        openApplicant(app, function () { applicantsPage(ctx); });
      });
    });
  }

  function updateBulk() {
    document.getElementById('bulkBar').classList.toggle('hidden', selected.size === 0);
    document.getElementById('selCount').textContent = selected.size;
    // ممكن تكون محدّد ناس مش ظاهرين في الفلتر الحالي — لازم تقول عشان ما تنقلش حد مش شايفه
    const visibleIds = {};
    applyFilters().forEach(function (a) { visibleIds[a.id] = 1; });
    let hiddenSel = 0;
    selected.forEach(function (id) { if (!visibleIds[id]) hiddenSel++; });
    const note = document.getElementById('selHidden');
    if (note) {
      note.textContent = !hiddenSel ? '' : (hiddenSel === 1 ? ui('emp.app.selHiddenOne') : ui('emp.app.selHidden', { n: hiddenSel }));
      note.classList.toggle('hidden', !hiddenSel);
    }
    const cmp = document.getElementById('bulkCompare');
    if (cmp) {
      const ok = selected.size >= 2;
      cmp.disabled = !ok;
      cmp.title = ok ? ui('emp.app.compareTitle') : ui('emp.app.pickTwoTitle');
    }
  }

  document.getElementById('bulkCompare').addEventListener('click', function () {
    if (selected.size < 2) { toast(ui('emp.app.pickTwo')); return; }
    navigate('/employer/compare?ids=' + Array.from(selected).slice(0, 4).join(','));
  });

  document.getElementById('jobFilter').addEventListener('change', function (e) {
    const q = e.target.value ? '?jobId=' + encodeURIComponent(e.target.value) : '';
    navigate('/employer/applicants' + q);
  });
  document.getElementById('statusFilter').addEventListener('change', function (e) {
    filters.status = e.target.value; render();
  });
  document.getElementById('minScore').addEventListener('change', function (e) {
    filters.minScore = parseNum(e.target.value) || 0; render();
  });
  document.getElementById('applicantSearch').addEventListener('input', function (e) {
    filters.q = e.target.value.trim(); render();
  });
  document.getElementById('blindToggle').addEventListener('click', async function (e) {
    const btn = e.currentTarget;
    if (btn.disabled) return; // دبل كليك كان بيقلب الإعداد مرتين
    btn.disabled = true;
    try {
      const cur = await api('/employer/blind-screening');
      await api('/employer/blind-screening', { method: 'POST', body: { enabled: !cur.blindScreening } });
      toast(!cur.blindScreening ? ui('emp.app.blindOn') : ui('emp.app.blindOff'), 'success');
      applicantsPage(ctx);
    } catch (err) {
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('emp.app.blindFail'), 'error');
      btn.disabled = false;
    }
  });
  document.getElementById('starredOnly').addEventListener('change', function (e) {
    filters.starred = e.target.checked; render();
  });
  document.getElementById('sortBy').addEventListener('change', function (e) {
    filters.sort = e.target.value; render();
  });
  document.getElementById('bulkApply').addEventListener('click', async function () {
    const status = document.getElementById('bulkStage').value;
    if (!status) return toast(ui('emp.app.pickStage'), 'error');
    if (!selected.size) return toast(ui('emp.app.pickFirst'), 'error');
    // نقل مجموعة طلبات لمرحلة تانية تغيير على أكتر من كائن — يتأكد الأول
    const ok = await confirmDialog(
      ui('emp.app.bulkTitle'),
      ui('emp.app.bulkBody', { n: selected.size, to: stageLabel(status) }),
      ui('emp.app.bulkOk')
    );
    if (!ok) return;
    const reasonEl = document.getElementById('bulkReason');
    const applyBtn = document.getElementById('bulkApply');
    if (applyBtn && applyBtn.disabled) return;
    if (applyBtn) applyBtn.disabled = true;
    let res;
    try {
      res = await api('/applications/bulk', {
        method: 'POST',
        body: { ids: Array.from(selected), status: status, reason: reasonEl ? reasonEl.value : '' }
      });
    } catch (err) {
      // قبل كده الفشل كان بيسيب الزرار شكله شغال من غير أي رسالة
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('emp.app.bulkFailed'), 'error');
      if (applyBtn) applyBtn.disabled = false;
      return;
    }
    if (!res.updated && res.skipped) {
      // مفيش طلب اتنقل: السبب أهم من العدّاد
      toast(res.reason || ui('emp.app.skippedToast', { n: res.skipped }), 'error');
    } else {
      toast(ui('emp.app.updatedToast', { n: uiPlural('emp.app.requestChip', res.updated) }) + (res.skipped ? ui('emp.app.skippedToast', { n: res.skipped }) : ''), 'success');
    }
    selected = new Set();
    applicantsPage(ctx);
  });

  // لوحة السحب والإفلات بين المراحل (بند 398)
  let boardMode = false;
  function renderBoard() {
    const box = document.getElementById('appBoard');
    if (!boardMode) { box.classList.add('hidden'); document.getElementById('appTable').classList.remove('hidden'); return; }
    box.classList.remove('hidden');
    document.getElementById('appTable').classList.add('hidden');
    const stages = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'];
    // اللوحة كانت بتعرض كل المتقدمين وتتجاهل الفلاتر، والعدّاد فوق بيعد المفلتر — الرقمين ما يتفقوش
    const list = applyFilters();
    box.innerHTML = '<div class="kanban">' + stages.map(function (st) {
      const items = list.filter(function (a) { return a.status === st; });
      return '<div class="kanban-col" data-col="' + st + '">' +
        '<div class="kanban-head"><strong>' + (LABELS.stage[st] || st) + '</strong><span class="chip">' + items.length + '</span></div>' +
        items.map(function (a) {
          return '<div class="kanban-card" draggable="true" data-card="' + esc(a.id) + '">' +
            '<strong class="small">' + esc(a.applicant.name) + '</strong>' +
            '<div class="muted small">' + esc(a.job ? a.job.title : '') + '</div>' +
            '<div class="small">' + (a.match ? esc(ui('emp.app.boardMatch', { n: a.match.total })) : '') + '</div></div>';
        }).join('') + '</div>';
    }).join('') + '</div>';

    let dragId = null;
    box.querySelectorAll('[data-card]').forEach(function (card) {
      card.addEventListener('dragstart', function () { dragId = card.getAttribute('data-card'); });
    });
    box.querySelectorAll('[data-col]').forEach(function (col) {
      col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', function () { col.classList.remove('over'); });
      col.addEventListener('drop', async function (e) {
        e.preventDefault();
        col.classList.remove('over');
        if (!dragId) return;
        const status = col.getAttribute('data-col');
        try {
          await api('/applications/' + dragId, { method: 'PATCH', body: { status: status } });
          toast(ui('emp.app.movedToast', { stage: LABELS.stage[status] || status }), 'success');
          applicantsPage(ctx);
        } catch (err) { toast(err.message, 'error'); }
        dragId = null;
      });
    });
  }

  document.getElementById('viewToggle').addEventListener('click', function () {
    boardMode = !boardMode;
    document.getElementById('viewToggle').textContent = boardMode ? ui('emp.app.tableView') : ui('emp.app.boardView');
    renderBoard();
  });
  // كل ما الفلتر يتغيّر، اللوحة كمان تترسم من جديد — كانت بتفضل على نفس الحالة القديمة
  document.getElementById('statusFilter').addEventListener('change', function () { if (boardMode) renderBoard(); });
  document.getElementById('starredOnly').addEventListener('change', function () { if (boardMode) renderBoard(); });
  document.getElementById('minScore').addEventListener('change', function () { if (boardMode) renderBoard(); });
  document.getElementById('sortBy').addEventListener('change', function () { if (boardMode) renderBoard(); });
  document.getElementById('applicantSearch').addEventListener('input', function () { if (boardMode) renderBoard(); });

  // تصدير CSV: بنجيب الملف بـfetch وننزّله — لينك مباشر كان بيستبدل الصفحة كلها بـJSON لو فشل
  document.getElementById('exportApplicants').addEventListener('click', async function (e) {
    e.preventDefault();
    const link = e.currentTarget;
    const href = link.getAttribute('href');
    if (!href) return;
    link.setAttribute('aria-busy', 'true');
    try {
      const res = await fetch(href, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(ui('emp.app.exportFailed'));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'applicants.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast(ui('emp.app.exportDone'), 'success');
    } catch (err) {
      // رسالة fetch الافتراضية إنجليزي («Failed to fetch») — بنعرض العربي إلا لو السيرفر رد بعربي
      const msg = String(err && err.message || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('emp.app.exportFailed'), 'error');
    } finally {
      link.removeAttribute('aria-busy');
    }
  });

  render();
  renderBoard();
}

function openApplicant(app, onChanged) {
  const a = app.applicant;
  const m = app.match || { total: 0, parts: {}, matchedSkills: [], missingSkills: [], years: 0 };
  const nextStages = {
    applied: ['screening', 'shortlisted', 'rejected'],
    screening: ['shortlisted', 'interview', 'rejected'],
    shortlisted: ['interview', 'rejected'],
    interview: ['offer', 'rejected'],
    offer: ['hired', 'rejected'],
    hired: [], rejected: ['screening'], withdrawn: []
  }[app.status] || [];

  const techBlock = app.techTestAnswer
    ? '<h4>' + esc(ui('emp.m.techAnswer')) + '</h4><pre class="small" style="white-space:pre-wrap;background:var(--surface-2);padding:10px;border-radius:8px">' + esc(app.techTestAnswer) + '</pre>'
    : '';
  const body =
    '<div class="row-between mb-2">' +
      '<div class="row">' + avatar(a, 'lg') + '<div><h2 class="mb-0">' + esc(a.name) + '</h2>' +
      '<div class="muted">' + esc(a.title || '') + ' · ' + esc(a.city || '') + '</div>' +
      '<div class="row mt-1">' + badge(app.status) +
      '<span class="chip">' + esc(a.years ? uiPlural('emp.m.years', a.years) : ui('emp.m.noYears')) + '</span>' +
      // مؤهل غير معروف كان بيسيب شيب فاضي على الشاشة
      (LABELS.education[a.educationLevel] ? '<span class="chip">' + esc(LABELS.education[a.educationLevel]) + '</span>' : '') +
      '</div></div></div>' +
      '<div class="text-center"><div class="score-num" style="font-size:1.8rem">' + fmtNum(m.total) + '٪</div>' +
      '<div class="muted small">' + esc(ui('emp.m.match')) + '</div></div>' +
    '</div>' +
    '<div class="card mb-2" style="background:var(--surface-2)"><h4>' + esc(ui('emp.m.breakdown')) + '</h4>' +
      '<div class="stack">' +
        [[ui('emp.m.partSkills'), m.parts.skills, 50], [ui('emp.m.partYears'), m.parts.years, 20], [ui('emp.m.partEducation'), m.parts.education, 10], [ui('emp.m.partLocation'), m.parts.location, 10], [ui('emp.m.partProfile'), m.parts.profile, 10]].map(function (p) {
          return '<div class="funnel-row"><span>' + p[0] + '</span>' +
            '<div class="score-bar" style="width:100%"><i style="width:' + Math.round((p[1] / p[2]) * 100) + '%"></i></div>' +
            '<strong>' + p[1] + '/' + p[2] + '</strong></div>';
        }).join('') +
      '</div>' +
      '<div class="row mt-2"><div><strong class="small">' + esc(ui('emp.m.matched')) + '</strong><div>' +
        (m.matchedSkills.map(function (s) { return '<span class="chip chip-brand">' + esc(s) + '</span>'; }).join('') || '<span class="muted small">' + esc(ui('emp.m.none')) + '</span>') + '</div></div>' +
        '<div><strong class="small">' + esc(ui('emp.m.missing')) + '</strong><div>' +
        (m.missingSkills.map(function (s) { return '<span class="chip chip-danger">' + esc(s) + '</span>'; }).join('') || '<span class="muted small">' + esc(ui('emp.m.none')) + '</span>') + '</div></div></div>' +
    '</div>' +
    (a.bio ? '<h4>' + esc(ui('emp.m.bio')) + '</h4><p class="small">' + esc(a.bio) + '</p>' : '') +
    ((a.experience || []).length ? '<h4>' + esc(ui('emp.m.experience')) + '</h4><ul class="small" style="padding-inline-start:18px">' +
      a.experience.map(function (e) {
        return '<li><strong>' + esc(e.role) + '</strong> — ' + esc(e.company) + ' (' + esc(e.from) + ' - ' + esc(e.current ? ui('emp.m.now') : e.to) + ')</li>';
      }).join('') + '</ul>' : '') +
    ((a.education || []).length ? '<h4>' + esc(ui('emp.m.education')) + '</h4><ul class="small" style="padding-inline-start:18px">' +
      a.education.map(function (e) {
        return '<li><strong>' + esc(e.degree) + '</strong> — ' + esc(e.school) + ' (' + esc(e.from) + ' - ' + esc(e.to) + ')</li>';
      }).join('') + '</ul>' : '') +
    '<h4>' + esc(ui('emp.m.cover')) + '</h4><p class="small">' + esc(app.coverLetter || ui('emp.m.coverNone')) + '</p>' +
    ((app.answers || []).length ? '<h4>' + esc(ui('emp.m.answers')) + '</h4>' + app.answers.map(function (x) {
      return '<div class="small mb-1"><strong>' + esc(x.q) + '</strong><div class="muted">' + esc(x.a) + '</div></div>';
    }).join('') : '') +
    '<div class="divider"></div>' +
    '<div class="grid grid-2">' +
      '<div><h4>' + esc(ui('emp.m.myRating')) + '</h4><div class="row" id="stars">' +
        [1, 2, 3, 4, 5].map(function (n) {
          return '<button class="icon-btn" data-star="' + n + '" style="color:' + (app.rating >= n ? '#f59e0b' : 'var(--muted)') + '">★</button>';
        }).join('') +
        '<button class="btn btn-ghost btn-sm" data-starflag>' + esc(app.starred ? ui('emp.m.starred') : ui('emp.m.star')) + '</button></div></div>' +
      '<div><h4>' + esc(ui('emp.m.notes')) + '</h4><textarea class="textarea" id="notes" rows="3">' + esc(app.notes || '') + '</textarea>' +
        '<button class="btn btn-outline btn-sm mt-1" id="saveNotes">' + esc(ui('emp.m.saveNotes')) + '</button></div>' +
    '</div>' +
    '<div class="divider"></div>' +
    '<h4>' + esc(ui('emp.m.moveStage')) + '</h4>' +
    '<div class="row">' + (nextStages.length ? nextStages.map(function (s) {
      return '<button class="btn btn-outline btn-sm" data-stage="' + s + '">' + LABELS.stage[s] + '</button>';
    }).join('') : '<span class="muted small">' + esc(ui('emp.m.finalStage')) + '</span>') + '</div>' +
    '<div class="row mt-2">' +
      (a.cvFile ? '<a class="btn btn-outline btn-sm" href="/api/me/cv?userId=' + esc(a.id) + '" target="_blank">' + icon('doc', 15) + ' ' + esc(ui('emp.m.cv')) + '</a>' : '') +
      '<button class="btn btn-outline btn-sm" id="msgBtn">' + icon('message', 15) + ' ' + esc(ui('emp.m.message')) + '</button>' +
      '<button class="btn btn-outline btn-sm" id="intBtn">' + icon('clock', 15) + ' ' + esc(ui('emp.m.schedule')) + '</button>' +
    '</div>' +
    '<div class="divider"></div>' +
    '<h4>' + esc(ui('emp.m.timeline')) + '</h4><ul class="timeline">' + app.timeline.map(function (t) {
      // مرحلة غير معروفة في السجل كانت بتطبع «undefined» على الشاشة
      return '<li><strong>' + esc(LABELS.stage[t.status] || ui('emp.m.unknownStage')) + '</strong><span class="when">' + fmtDateTime(t.at) + '</span></li>';
    }).join('') + '</ul>';

  const close = openModal({
    title: ui('emp.m.title'),
    wide: true,
    body: body,
    onMount: function (root) {
      root.querySelectorAll('[data-star]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const rating = Number(b.getAttribute('data-star'));
          try {
            await api('/applications/' + app.id, { method: 'PATCH', body: { rating: rating } });
          } catch (err) { return toast(err.message || ui('emp.m.saveFailed'), 'error'); }
          toast(ui('emp.m.ratedToast'), 'success');
          close(); onChanged();
        });
      });
      root.querySelector('[data-starflag]').addEventListener('click', async function () {
        try {
          await api('/applications/' + app.id, { method: 'PATCH', body: { starred: !app.starred } });
        } catch (err) { return toast(err.message || ui('emp.m.saveFailed'), 'error'); }
        toast(!app.starred ? ui('emp.m.starredToast') : ui('emp.m.unstarredToast'), 'success');
        close(); onChanged();
      });
      root.querySelector('#saveNotes').addEventListener('click', async function (e) {
        const btn = e.currentTarget;
        const area = root.querySelector('#notes');
        btn.disabled = true;
        try {
          // قبل كده لو الحفظ فشل مكنش فيه أي رسالة — المستخدم يفتكر الملاحظات اتحفظت
          await api('/applications/' + app.id, { method: 'PATCH', body: { notes: area.value } });
          toast(ui('emp.m.notesToast'), 'success');
        } catch (err) {
          toast(err.message || ui('emp.m.saveFailed'), 'error');
        } finally {
          btn.disabled = false;
        }
      });
      root.querySelectorAll('[data-stage]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const nextStage = b.getAttribute('data-stage');
          // رفض المتقدم إجراء مالوش رجوع من الشاشة — يتأكد الأول
          if (nextStage === 'rejected') {
            const ok = await confirmDialog(ui('emp.m.rejectTitle'), ui('emp.m.rejectBody', { name: a.name }), ui('emp.m.rejectOk'));
            if (!ok) return;
          }
          try {
            await api('/applications/' + app.id, { method: 'PATCH', body: { status: b.getAttribute('data-stage') } });
            toast(ui('emp.m.movedToast', { stage: LABELS.stage[b.getAttribute('data-stage')] }), 'success');
            close(); onChanged();
          } catch (e) { toast(e.message, 'error'); }
        });
      });
      root.querySelector('#msgBtn').addEventListener('click', async function (e) {
        const btn = e.currentTarget;
        btn.disabled = true;
        try {
          const res = await api('/threads', { method: 'POST', body: { applicationId: app.id } });
          close();
          navigate('/messages/' + res.thread.id);
        } catch (err) {
          btn.disabled = false;
          toast(err.message || ui('emp.m.messageFailed'), 'error');
        }
      });
      root.querySelector('#intBtn').addEventListener('click', function () {
        close();
        openModal({
          title: ui('emp.m.interviewTitle'),
          body: '<div class="field"><label>' + esc(ui('emp.m.when')) + '</label>' + dtFields('when') + '</div>' +
            '<div class="field"><label>' + esc(ui('emp.m.kind')) + '</label><select class="select" id="mode"><option value="online">' + esc(ui('emp.m.online')) + '</option><option value="onsite">' + esc(ui('emp.m.onsite')) + '</option></select></div>' +
            '<div class="field"><label>' + esc(ui('emp.m.linkLabel')) + '</label><input class="input" id="link" placeholder="https://meet..." /></div>' +
            '<div class="field"><label>' + esc(ui('emp.m.notesLabel')) + '</label><input class="input" id="intNotes" /></div>',
          footer: '<button class="btn btn-primary" id="saveInt">' + esc(ui('emp.m.save')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
          onMount: function (r2, c2) {
            r2.querySelector('#saveInt').addEventListener('click', async function () {
              const whenIso = dtFieldsValue(r2, 'when');
              if (whenIso && new Date(whenIso).getTime() < Date.now() - 60000) { toast(ui('emp.iv.errPast'), 'error'); return; }
              try {
                await api('/applications/' + app.id + '/interview', {
                  method: 'POST',
                  body: {
                    when: dtFieldsValue(r2, 'when'),
                    mode: r2.querySelector('#mode').value,
                    link: r2.querySelector('#link').value,
                    notes: r2.querySelector('#intNotes').value
                  }
                });
                c2();
                toast(ui('emp.m.interviewToast'), 'success');
                onChanged();
              } catch (e) { toast(e.message, 'error'); }
            });
          }
        });
      });
    }
  });
}

// ---------- صفحة الشركة ----------

export async function companyPage() {
  if (!guard()) return;
  const c = state.user.company || {};
  main().innerHTML =
    '<h1>' + esc(ui('emp.co.title')) + '</h1><p class="muted">' + esc(ui('emp.co.sub')) + '</p>' +
    '<form class="card" id="companyForm" style="max-width:720px">' +
      '<div class="field"><label>' + esc(ui('emp.co.name')) + '</label><input class="input" name="name" value="' + esc(c.name || '') + '" required minlength="2" maxlength="120" /></div>' +
      '<div class="grid grid-2">' +
        '<div class="field"><label>' + esc(ui('emp.co.industry')) + '</label><input class="input" name="industry" value="' + esc(c.industry || '') + '" maxlength="120" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.co.size')) + '</label><input class="input" name="size" value="' + esc(c.size || '') + '" maxlength="40" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.co.city')) + '</label><input class="input" name="city" value="' + esc(c.city || '') + '" required minlength="2" maxlength="60" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.co.website')) + '</label><input class="input" name="website" value="' + esc(c.website || '') + '" dir="ltr" maxlength="120" placeholder="https://example.com" /></div>' +
      '</div>' +
      '<div class="field"><label>' + esc(ui('emp.co.about')) + '</label><textarea class="textarea" name="about" rows="5" maxlength="2000">' + esc(c.about || '') + '</textarea></div>' +
      '<div class="grid grid-2">' +
        '<div class="field"><label>' + esc(ui('emp.co.nameEn')) + '</label><input class="input" dir="ltr" name="nameEn" value="' + esc(c.nameEn || '') + '" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.co.industryEn')) + '</label><input class="input" dir="ltr" name="industryEn" value="' + esc(c.industryEn || '') + '" /></div>' +
      '</div>' +
      '<div class="field"><label>' + esc(ui('emp.co.aboutEn')) + '</label><textarea class="textarea" dir="ltr" name="aboutEn" rows="3">' + esc(c.aboutEn || '') + '</textarea></div>' +
      '<button class="btn btn-primary" type="submit">' + esc(ui('emp.co.save')) + '</button>' +
    '</form>' +
    '<div class="card mt-2" style="max-width:720px"><h3>' + esc(ui('emp.co.logo')) + '</h3>' +
      '<div class="row">' +
        (c.logoUrl ? '<img src="' + esc(c.logoUrl) + '" alt="" style="width:56px;height:56px;border-radius:12px;object-fit:cover" />' : '<span class="muted small">' + esc(ui('emp.co.noLogo')) + '</span>') +
        '<label class="btn btn-outline btn-sm" style="cursor:pointer">' + esc(ui('emp.co.uploadLogo')) +
          '<input type="file" id="logoInput" accept="image/*" style="display:none" /></label>' +
        (c.logoUrl ? '<button class="btn btn-ghost btn-sm" id="removeLogo" style="color:var(--danger)">' + esc(ui('emp.co.removeLogo')) + '</button>' : '') +
      '</div></div>' +
    '<div class="card mt-2" style="max-width:720px"><h3>' + esc(ui('emp.co.photos')) + '</h3>' +
      '<div class="row" id="officePhotos" style="gap:8px;flex-wrap:wrap">' +
        (c.photos || []).map(function (src, i) {
          return '<span style="position:relative"><img src="' + esc(src) + '" alt="" style="width:120px;height:90px;object-fit:cover;border-radius:10px" />' +
            '<button class="icon-btn" data-delphoto="' + i + '" style="position:absolute;top:-6px;left:-6px;background:#fff;border-radius:50%">×</button></span>';
        }).join('') +
      '</div>' +
      '<label class="btn btn-outline btn-sm mt-2" style="cursor:pointer">' + esc(ui('emp.co.addPhotos')) +
        '<input type="file" id="photosInput" accept="image/*" multiple style="display:none" /></label>' +
      '<p class="small muted mt-1">' + esc(ui('emp.co.photosMax')) + '</p></div>';

  document.getElementById('companyForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const data = formData(e.target);
    try {
      const res = await api('/employer/company', { method: 'PUT', body: data });
      state.user.company = res.company;
      await api('/employer/company/i18n', { method: 'PUT', body: { nameEn: data.nameEn, aboutEn: data.aboutEn, industryEn: data.industryEn } }).catch(function () {});
      window.__wz.refreshHeader();
      toast(ui('emp.co.savedToast'), 'success');
      companyPage();
    } catch (err) { toast(err.message, 'error'); }
  });

  // حدود الصور: 2 ميجا للصورة، 6 صور للمعرض — الملفات اللي مش صالحة كانت بتختفي بالسكوت
  const IMG_LIMIT = 2 * 1024 * 1024;
  const MAX_PHOTOS = 6;
  function splitImages(files, room) {
    const all = Array.from(files);
    const bad = all.filter(function (f) { return !/^image\//.test(f.type || '') || f.size > IMG_LIMIT; });
    const ok = all.filter(function (f) { return /^image\//.test(f.type || '') && f.size <= IMG_LIMIT; });
    const slots = Math.max(0, room);
    return { ok: ok.slice(0, slots), overflow: ok.slice(slots), bad: bad };
  }

  async function uploadImages(files, endpoint, field) {
    const payload = [];
    for (const f of Array.from(files).slice(0, 6)) {
      const dataUrl = await new Promise(function (resolve) {
        const fr = new FileReader();
        fr.onload = function () { resolve(fr.result); };
        fr.readAsDataURL(f);
      });
      payload.push({ name: f.name, type: f.type, data: dataUrl });
    }
    if (!payload.length) return;
    const body = {};
    body[field] = field === 'logo' ? payload[0] : payload;
    return api(endpoint, { method: 'POST', body: body });
  }

  document.getElementById('logoInput').addEventListener('change', async function (e) {
    const pick = splitImages(e.target.files, 1);
    if (pick.bad.length) { toast(ui('emp.co.logoBad'), 'error'); e.target.value = ''; return; }
    if (!pick.ok.length) return;
    try {
      await uploadImages(pick.ok, '/employer/company/logo', 'logo');
      const me = await api('/auth/me');
      state.user = me.user;
      toast(ui('emp.co.logoToast'), 'success');
      companyPage();
    } catch (err) { toast(err.message, 'error'); }
  });

  const removeLogoBtn = document.getElementById('removeLogo');
  if (removeLogoBtn) removeLogoBtn.addEventListener('click', async function () {
    if (!(await confirmDialog(ui('emp.co.removeLogoTitle'), ui('emp.co.removeLogoBody'), ui('emp.co.removeLogo')))) return;
    try {
      await api('/employer/company/logo', { method: 'DELETE' });
      const me = await api('/auth/me');
      state.user = me.user;
      window.__wz.refreshHeader();
      toast(ui('emp.co.logoRemoved'), 'success');
      companyPage();
    } catch (err) { toast(err.message, 'error'); }
  });

  document.getElementById('photosInput').addEventListener('change', async function (e) {
    const room = MAX_PHOTOS - ((c.photos || []).length);
    const pick = splitImages(e.target.files, room);
    const left = pick.bad.concat(pick.overflow).map(function (f) { return f.name; });
    if (left.length) toast(ui('emp.co.photosSkipped', { list: left.join('، ') }), 'error');
    if (!pick.ok.length) { e.target.value = ''; return; }
    try {
      const res = await uploadImages(pick.ok, '/employer/company/photos', 'photos');
      const me = await api('/auth/me');
      state.user = me.user;
      if (res && res.skipped && res.skipped.length) {
        toast(ui('emp.co.photosSkipped', { list: res.skipped.join('، ') }), 'error');
      } else {
        toast(ui('emp.co.photosToast'), 'success');
      }
      companyPage();
    } catch (err) { toast(err.message, 'error'); }
  });

  document.querySelectorAll('[data-delphoto]').forEach(function (b) {
    b.addEventListener('click', async function () {
      if (!(await confirmDialog(ui('emp.co.delPhotoTitle'), ui('emp.co.delPhotoBody'), ui('emp.co.removeLogo')))) return;
      try {
        await api('/employer/company/photos/' + b.getAttribute('data-delphoto'), { method: 'DELETE' });
        const me = await api('/auth/me');
        state.user = me.user;
        toast(ui('emp.co.photoDeleted'), 'success');
        companyPage();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // ---------- التكاملات: Webhook وAPI وتضمين النموذج (بنود 471-473) ----------
  const integrations = await api('/employer/integrations').catch(function () { return null; });
  const embed = await api('/employer/embed-code').catch(function () { return { jobs: [] }; });
  if (integrations) {
    main().insertAdjacentHTML('beforeend',
      '<div class="card mt-2" style="max-width:720px"><h3>' + esc(ui('emp.co.integrations')) + '</h3>' +
        '<div class="field"><label>' + esc(ui('emp.co.webhookLabel')) + '</label>' +
          '<input class="input" id="webhookUrl" dir="ltr" placeholder="https://example.com/hooks/wazefni" value="' + esc(integrations.webhookUrl) + '" />' +
          '<div class="hint">' + esc(ui('emp.co.webhookHttps')) + (integrations.webhookLast ? esc(ui('emp.co.webhookLast', { at: fmtDateTime(integrations.webhookLast.at), status: String(integrations.webhookLast.status || '') })) : esc(ui('emp.co.webhookNever'))) + '</div></div>' +
        '<div class="row"><button class="btn btn-primary btn-sm" id="saveWebhook">' + esc(ui('emp.co.saveWebhook')) + '</button>' +
          '<button class="btn btn-outline btn-sm" id="rotateSecret">' + esc(ui('emp.co.rotateSecret')) + '</button></div>' +
        '<div class="field mt-1"><label>' + esc(ui('emp.co.webhookSecret')) + '</label>' +
          '<div class="row"><input class="input" id="webhookSecret" dir="ltr" readonly value="' + esc(integrations.webhookSecret || ui('emp.co.noSecret')) + '" />' +
          '<button type="button" class="btn btn-outline btn-sm" data-copyfield="webhookSecret">' + esc(ui('emp.co.copy')) + '</button></div>' +
          '<div class="hint">' + esc(ui('emp.co.webhookSecretHint')) + '</div></div>' +
        '<div class="divider"></div>' +
        '<div class="field"><label>' + esc(ui('emp.co.apiKey')) + '</label>' +
          '<div class="row"><input class="input" id="apiKey" dir="ltr" readonly value="' + esc(integrations.apiKey || ui('emp.co.noKey')) + '" />' +
          '<button type="button" class="btn btn-outline btn-sm" data-copyfield="apiKey">' + esc(ui('emp.co.copy')) + '</button></div></div>' +
        '<div class="row"><button class="btn btn-outline btn-sm" id="genKey">' + esc(ui('emp.co.genKey')) + '</button>' +
          '<button class="btn btn-ghost btn-sm" id="revokeKey" style="color:var(--danger)">' + esc(ui('emp.co.revokeKey')) + '</button></div>' +
        '<p class="small muted">' + esc(ui('emp.co.usage')) + '<code dir="ltr">GET /api/public/v1/jobs</code> ' + esc(ui('emp.co.withHeader')) + ' <code dir="ltr">X-API-Key</code></p>' +
        '<div class="divider"></div>' +
        '<h4>' + esc(ui('emp.co.embed')) + '</h4>' +
        (embed.jobs.length ? embed.jobs.slice(0, 3).map(function (j) {
          return '<div class="field"><label>' + esc(j.title) + '</label>' +
            '<textarea class="textarea" rows="2" readonly dir="ltr">' + esc(j.iframe) + '</textarea>' +
            '<a class="small" href="' + esc(j.link) + '" target="_blank" rel="noopener">' + esc(ui('emp.co.tryForm')) + '</a></div>';
        }).join('') : '<p class="small muted">' + esc(ui('emp.co.embedFirst')) + '</p>') +
      '</div>');

    document.querySelectorAll('[data-copyfield]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const field = document.getElementById(b.getAttribute('data-copyfield'));
        const val = field ? field.value : '';
        if (!val || val === ui('emp.co.noSecret') || val === ui('emp.co.noKey')) { toast(ui('emp.co.copyFail'), 'error'); return; }
        try { await navigator.clipboard.writeText(val); toast(ui('emp.co.copied'), 'success'); }
        catch (e) { toast(ui('emp.co.copyFail'), 'error'); }
      });
    });
    document.getElementById('saveWebhook').addEventListener('click', async function (e) {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await api('/employer/integrations', { method: 'PUT', body: { webhookUrl: document.getElementById('webhookUrl').value } });
        toast(ui('emp.co.webhookToast'), 'success');
      } catch (err) { toast(err.message, 'error'); }
      finally { btn.disabled = false; }
    });
    document.getElementById('rotateSecret').addEventListener('click', async function () {
      // تدوير السر بيبطّل التكامل الشغال عند صاحب العمل — بنسأل قبلها
      if (integrations.webhookSecret) {
        const ok = await confirmDialog(ui('emp.co.rotateTitle'), ui('emp.co.rotateBody'), ui('emp.co.rotateSecret'));
        if (!ok) return;
      }
      try {
        const res = await api('/employer/integrations', { method: 'PUT', body: { rotateSecret: true } });
        const box = document.getElementById('webhookSecret');
        if (box && res.webhookSecret) box.value = res.webhookSecret;
        integrations.webhookSecret = res.webhookSecret || integrations.webhookSecret;
        toast(ui('emp.co.secretToast'), 'success');
      } catch (err) { toast(err.message, 'error'); }
    });
    document.getElementById('genKey').addEventListener('click', async function () {
      // توليد مفتاح جديد بيلغي القديم — تأكيد لو فيه مفتاح شغال
      const current = document.getElementById('apiKey').value;
      const hasKey = current && current !== ui('emp.co.noKey');
      if (hasKey) {
        const ok = await confirmDialog(ui('emp.co.genKeyTitle'), ui('emp.co.genKeyBody'), ui('emp.co.genKey'));
        if (!ok) return;
      }
      try {
        const res = await api('/employer/integrations', { method: 'PUT', body: { generateKey: true } });
        document.getElementById('apiKey').value = res.apiKey;
        toast(ui('emp.co.keyToast'), 'success');
      } catch (err) { toast(err.message, 'error'); }
    });
    document.getElementById('revokeKey').addEventListener('click', async function () {
      const current = document.getElementById('apiKey').value;
      if (!current || current === ui('emp.co.noKey')) { toast(ui('emp.co.noKeyToRevoke'), 'error'); return; }
      const ok = await confirmDialog(ui('emp.co.revokeTitle'), ui('emp.co.revokeBody'), ui('emp.co.revokeKey'));
      if (!ok) return;
      try {
        await api('/employer/integrations', { method: 'PUT', body: { revokeKey: true } });
        document.getElementById('apiKey').value = ui('emp.co.noKey');
        toast(ui('emp.co.revokedToast'), 'success');
      } catch (err) { toast(err.message, 'error'); }
    });
  }
}

// ---------- فريق التوظيف ----------

export async function teamPage() {
  if (!guard()) return;
  let data;
  try {
    data = await api('/employer/team');
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.team.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="tmRetry">' + esc(ui('emp.team.retry')) + '</button></div>';
    const r = document.getElementById('tmRetry');
    if (r) r.addEventListener('click', function () { teamPage(); });
    return;
  }
  const hire = await api('/employer/time-to-hire').catch(function () { return { averageDays: null, hiredCount: 0, byStage: [], rows: [] }; });
  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('emp.team.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('emp.team.sub')) + '</p></div>' +
      '<button class="btn btn-primary btn-sm" id="addMember">' + icon('plus', 15) + ' ' + esc(ui('emp.team.add')) + '</button></div>' +
    '<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>' + esc(ui('emp.team.thName')) + '</th><th>' + esc(ui('emp.team.thEmail')) + '</th><th>' + esc(ui('emp.team.thTitle')) + '</th><th></th></tr></thead><tbody>' +
      (data.members.length ? data.members.map(function (m) {
        return '<tr><td><strong>' + esc(m.name) + '</strong>' + (m.isOwner ? ' <span class="chip">' + esc(ui('emp.team.owner')) + '</span>' : '') + '</td>' +
          '<td class="small" dir="ltr">' + esc(m.email) + '</td>' +
          '<td class="small">' + esc(m.jobTitle || '—') + '</td>' +
          '<td>' + (m.isOwner ? '' : '<button class="btn btn-ghost btn-sm" data-remove="' + esc(m.id) + '" style="color:var(--danger)">' + esc(ui('emp.team.remove')) + '</button>') + '</td></tr>';
      }).join('') : '<tr><td colspan="4" class="muted">' + esc(ui('emp.team.empty')) + '</td></tr>') +
    '</tbody></table></div></div>' +
    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('emp.team.timeToHire')) + '</h3>' +
      (hire.averageDays === null
        ? '<p class="muted small">' + esc(ui('emp.team.noHires')) + '</p>'
        : '<div class="row-between"><span class="muted small">' + esc(ui('emp.team.avgDays')) + '</span><strong>' +
            esc(Number(hire.averageDays) % 1 === 0 ? uiPlural('emp.team.days', hire.averageDays) : ui('emp.team.daysAbout', { n: uiPlural('emp.team.days', Math.round(hire.averageDays)) })) + '</strong></div>' +
          (hire.hiredCount ? '<div class="small muted mt-1">' + esc(ui('emp.team.hiredCount', { n: hire.hiredCount })) + '</div>' : '') +
          (hire.byStage.filter(function (s) { return s.avgDays !== null; }).length
            ? '<div class="grid grid-3 mt-2" style="gap:10px">' + hire.byStage.filter(function (s) { return s.avgDays !== null; }).map(function (s) {
                // الأرقام كانت بتتقص لجزء صحيح: 3.5 يوم كانت تظهر «3 يوم»
                return '<div class="stat"><div class="label">' + esc(LABELS.stage[s.stage] || s.stage) + '</div><div class="value" style="font-size:1rem">' +
                  esc(Number(s.avgDays) === 0 ? ui('emp.team.sameDay') : (Number(s.avgDays) % 1 === 0 ? uiPlural('emp.team.days', s.avgDays) : ui('emp.team.daysAbout', { n: uiPlural('emp.team.days', Math.round(s.avgDays)) }))) + '</div></div>';
              }).join('') + '</div>'
            : '<p class="muted small mt-1">' + esc(ui('emp.team.noStages')) + '</p>') +
          // تفصيل كل تعيين كان جاي من السيرفر ومش بيتعرض
          ((hire.rows || []).length
            ? '<div class="table-wrap mt-2"><table class="table"><thead><tr><th>' + esc(ui('emp.team.thJob')) + '</th><th>' + esc(ui('emp.team.thDays')) + '</th></tr></thead><tbody>' +
              hire.rows.map(function (r) {
                return '<tr><td class="small">' + esc(r.job) + '</td><td class="small">' + esc(uiPlural('emp.team.days', r.days)) + '</td></tr>';
              }).join('') + '</tbody></table></div>'
            : '')) +
    '</div>';

  document.getElementById('addMember').addEventListener('click', function () {
    openModal({
      title: ui('emp.team.modalTitle'),
      body: '<p class="small muted">' + esc(ui('emp.team.modalBody')) + '</p>' +
        '<div class="field"><label>' + esc(ui('emp.team.email')) + '</label><input class="input" id="memberEmail" dir="ltr" maxlength="120" placeholder="name@company.com" /></div>' +
        '<div class="field"><label>' + esc(ui('emp.team.jobTitle')) + '</label><input class="input" id="memberTitle" maxlength="60" /></div>',
      footer: '<button class="btn btn-primary" id="doAdd">' + esc(ui('emp.team.addAction')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
      onMount: function (root, close) {
        const addBtn = root.querySelector('#doAdd');
        addBtn.addEventListener('click', async function () {
          addBtn.disabled = true;
          try {
            await api('/employer/team', {
              method: 'POST',
              body: { email: root.querySelector('#memberEmail').value, jobTitle: root.querySelector('#memberTitle').value }
            });
            close();
            toast(ui('emp.team.addedToast'), 'success');
            teamPage();
          } catch (err) {
            addBtn.disabled = false;
            toast(err.message, 'error');
          }
        });
      }
    });
  });

  main().querySelectorAll('[data-remove]').forEach(function (b) {
    b.addEventListener('click', async function () {
      // شيل عضو بيفصل حسابه عن الشركة — كان بكليك واحد من غير تأكيد
      const row = b.closest('tr');
      const name = row && row.querySelector('strong') ? row.querySelector('strong').textContent : '';
      const ok = await confirmDialog(ui('emp.team.removeTitle'), ui('emp.team.removeBody', { name: name }), ui('emp.team.remove'));
      if (!ok) return;
      try {
        await api('/employer/team/' + b.getAttribute('data-remove'), { method: 'DELETE' });
        toast(ui('emp.team.removedToast'), 'success');
        teamPage();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

// ============================================================
// المقابلات: كل مقابلات شركتك، قادمة وسابقة، مع إعادة جدولة وتقييم
// ============================================================
export async function interviewsPage() {
  if (!guard()) return;
  let data;
  try {
    data = await api('/interviews');
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.iv.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="ivRetry">' + esc(ui('emp.iv.retry')) + '</button></div>';
    const r = document.getElementById('ivRetry');
    if (r) r.addEventListener('click', function () { interviewsPage(); });
    return;
  }
  const now = Date.now();
  const all = data.interviews || [];
  // الملغية بتروح قسم «سابقة وملغية» حتى لو ميعادها لسه جاي، ومابتتحسبش في «قادمة»
  const upcoming = all.filter(function (i) { return new Date(i.when).getTime() >= now && i.status !== 'cancelled'; });
  const past = all.filter(function (i) { return new Date(i.when).getTime() < now || i.status === 'cancelled'; });

  function card(i) {
    const when = new Date(i.when);
    const statusChip = i.status === 'cancelled'
      ? '<span class="chip chip-danger">' + esc(ui('emp.iv.chipCancelled')) + '</span>'
      : (when.getTime() >= now ? '<span class="chip chip-brand">' + esc(ui('emp.iv.chipUpcoming')) + '</span>' : '<span class="chip">' + esc(ui('emp.iv.chipDone')) + '</span>');
    return '<div class="card" style="padding:14px" data-ivjob="' + esc((i.job && i.job.id) || '') + '" data-ivname="' + esc((i.with && i.with.name) || '') + '" data-ivtitle="' + esc((i.job && i.job.title) || '') + '">' +
      '<div class="row-between mb-1"><strong>' + esc((i.with && i.with.name) || ui('emp.iv.unknownApplicant')) + '</strong>' + statusChip + '</div>' +
      '<div class="small muted mb-1">' + esc((i.job && i.job.title) || '') + '</div>' +
      (i.status === 'cancelled' && i.cancelReason ? '<div class="small" style="color:var(--danger)">' + esc(ui('emp.iv.cancelReasonShown', { reason: i.cancelReason })) + '</div>' : '') +
      '<div class="small">' + icon('clock', 14) + ' ' + esc(fmtDateTime(i.when)) + ' · ' + esc(LABELS.ivMode[i.mode] || LABELS.ivMode.onsite) + '</div>' +
      (i.location ? '<div class="small muted">' + esc(i.location) + '</div>' : '') +
      (i.notes ? '<p class="small mt-1 mb-0">' + esc(i.notes) + '</p>' : '') +
      '<div class="row mt-2" style="flex-wrap:wrap;gap:8px">' +
        '<button class="btn btn-outline btn-sm" data-reschedule="' + esc(i.id) + '">' + esc(ui('emp.iv.reschedule')) + '</button>' +
        '<button class="btn btn-outline btn-sm" data-feedback="' + esc(i.id) + '">' + esc(i.rating ? ui('emp.iv.editFeedback') : ui('emp.iv.feedback')) + '</button>' +
        '<button class="btn btn-ghost btn-sm" data-copyiv="' + esc(i.id) + '">' + esc(ui('emp.iv.copy')) + '</button>' +
        '<button class="btn btn-ghost btn-sm" data-ics="' + esc(i.id) + '">' + esc(ui('emp.iv.addCal')) + '</button>' +
        (i.status !== 'cancelled' && when.getTime() >= now ? '<button class="btn btn-ghost btn-sm" data-cancel="' + esc(i.id) + '" style="color:var(--danger)">' + esc(ui('emp.iv.cancel')) + '</button>' : '') +
      '</div>' +
      (i.rating ? '<div class="small mt-1"><span class="chip chip-brand">' + esc(ui('emp.iv.rated', { n: i.rating })) + '</span>' +
        (i.feedbackComment ? ' <span class="muted">' + esc(i.feedbackComment) + '</span>' : '') + '</div>' : '') +
      (i.changeRequested ? '<div class="small mt-1" style="color:var(--accent)">' + esc(ui('emp.iv.changeRequested', { reason: i.changeRequested.reason })) + '</div>' : '') +
      '</div>';
  }

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('emp.iv.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('emp.iv.sub')) + '</p></div>' +
      '<div class="row"><button class="btn btn-outline btn-sm" id="ivExport">' + esc(ui('emp.iv.export')) + '</button>' +
      '<a class="btn btn-ghost btn-sm" href="/employer/applicants" data-link>' + esc(ui('emp.iv.applicants')) + '</a></div></div>' +
    '<div class="grid grid-4 mb-2" style="gap:10px">' +
      '<div class="stat"><div class="label">' + esc(ui('emp.iv.kpiUpcoming')) + '</div><div class="value">' + upcoming.filter(function (i) { return i.status !== 'cancelled'; }).length + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.iv.kpiToday')) + '</div><div class="value">' + all.filter(function (i) { return new Date(i.when).toDateString() === new Date().toDateString() && i.status !== 'cancelled'; }).length + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.iv.kpiWeek')) + '</div><div class="value">' + all.filter(function (i) { const t = new Date(i.when).getTime(); return t >= now && t < now + 7 * 86400000 && i.status !== 'cancelled'; }).length + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.iv.kpiCancelled')) + '</div><div class="value">' + all.filter(function (i) { return i.status === 'cancelled'; }).length + '</div></div>' +
    '</div>' +
    '<div class="row mb-2" style="gap:8px;flex-wrap:wrap">' +
      '<input class="input" id="ivSearch" placeholder="' + esc(ui('emp.iv.searchPlaceholder')) + '" style="max-width:260px" autocomplete="off" />' +
      '<select class="select" id="ivJob" style="max-width:260px"><option value="">' + esc(ui('emp.iv.allJobs')) + '</option>' +
        Array.from(new Set(all.map(function (i) { return i.job ? i.job.id + '|' + i.job.title : ''; }).filter(Boolean))).map(function (v) {
          const parts = v.split('|');
          return '<option value="' + esc(parts[0]) + '">' + esc(parts[1]) + '</option>';
        }).join('') +
      '</select>' +
      '<span class="small muted" id="ivCount"></span>' +
    '</div>' +
    '<div class="card" id="ivNoResults" style="display:none"><p class="muted small mb-0">' + esc(ui('emp.iv.noMatch')) + '</p></div>' +
    '<div class="card"><h3 class="mb-1">' + esc(ui('emp.iv.sectionUpcoming')) + '</h3>' +
      (upcoming.length ? '<div class="grid grid-2" style="gap:10px">' + upcoming.map(card).join('') + '</div>'
        : '<p class="muted small mb-0">' + esc(ui('emp.iv.noUpcoming')) + '</p>') +
    '</div>' +
    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('emp.iv.sectionPast')) + '</h3>' +
      (past.length ? '<div class="grid grid-2" style="gap:10px">' + past.map(card).join('') + '</div>'
        : '<p class="muted small mb-0">' + esc(ui('emp.iv.noPast')) + '</p>') +
    '</div>';

  // فلتر بالاسم والوظيفة
  function filterIv() {
    const q = (document.getElementById('ivSearch').value || '').trim().toLowerCase();
    const job = document.getElementById('ivJob').value;
    let shown = 0;
    document.querySelectorAll('[data-ivjob]').forEach(function (c) {
      // نفس شرط التصدير: البحث بالاسم أو باسم الوظيفة (من غير حساسية لحالة الحروف)
      const okName = !q || ((c.getAttribute('data-ivname') || '') + ' ' + (c.getAttribute('data-ivtitle') || '')).toLowerCase().indexOf(q) !== -1;
      const okJob = !job || c.getAttribute('data-ivjob') === job;
      c.classList.toggle('hidden', !(okName && okJob));
      if (okName && okJob) shown++;
    });
    document.getElementById('ivCount').textContent = uiPlural('emp.iv.shown', shown);
    // فلتر مالوش نتايج كان بيسيب قسمين فاضيين من غير أي كلمة
    const none = document.getElementById('ivNoResults');
    if (none) none.style.display = shown ? 'none' : 'block';
  }
  document.getElementById('ivSearch').addEventListener('input', filterIv);
  document.getElementById('ivJob').addEventListener('change', filterIv);
  filterIv();

  // تصدير CSV باحترام الفلاتر الحالية (البحث + الوظيفة) مع توست بالعدد
  document.getElementById('ivExport').addEventListener('click', function () {
    const q = (document.getElementById('ivSearch').value || '').trim();
    const job = document.getElementById('ivJob').value;
    const shown = all.filter(function (i) {
      const okName = !q || (((i.with && i.with.name) || '') + ' ' + ((i.job && i.job.title) || '')).indexOf(q) !== -1;
      const okJob = !job || ((i.job && i.job.id) || '') === job;
      return okName && okJob;
    }).length;
    if (!shown) { toast(ui('emp.iv.exportEmpty'), 'error'); return; }
    const url = '/api/employer/interviews.csv?q=' + encodeURIComponent(q) + '&job=' + encodeURIComponent(job);
    // لينك مباشر كان بيفتح JSON خام لو التصدير فشل
    (async function () {
      try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(ui('emp.iv.exportFailed'));
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl; a.download = 'interviews.csv';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(objUrl); }, 2000);
        toast(ui('emp.iv.exportedToast', { n: shown }), 'success');
      } catch (err) {
        const msg = String(err && err.message || '');
        toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('emp.iv.exportFailed'), 'error');
      }
    })();
  });

  // إضافة المقابلة لتقويم الجهاز (ملف ics من السيرفر)
  document.querySelectorAll('[data-ics]').forEach(function (b) {
    b.addEventListener('click', async function () {
      b.disabled = true;
      try {
        const res = await fetch('/api/interviews/' + b.getAttribute('data-ics') + '/ics', { credentials: 'same-origin' });
        if (!res.ok) throw new Error(ui('emp.iv.calFail'));
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl; a.download = 'interview.ics';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(objUrl); }, 2000);
        toast(ui('emp.iv.calDone'), 'success');
      } catch (err) {
        const msg = String(err && err.message || '');
        toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('emp.iv.calFail'), 'error');
      } finally {
        b.disabled = false;
      }
    });
  });

  // نسخ تفاصيل المقابلة
  document.querySelectorAll('[data-copyiv]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const iv = all.filter(function (x) { return x.id === b.getAttribute('data-copyiv'); })[0];
      if (!iv) return;
      const text = ui('emp.iv.copyIntro', { name: (iv.with && iv.with.name) || '' }) + '\n' +
        ui('emp.iv.copyJob', { title: (iv.job && iv.job.title) || '' }) + '\n' +
        ui('emp.iv.copyWhen', { when: fmtDateTime(iv.when) }) + '\n' +
        ui('emp.iv.copyDuration', { n: iv.durationMin || 30 }) + '\n' +
        (iv.mode === 'online' ? ui('emp.iv.copyLink', { link: iv.link || '' }) : ui('emp.iv.copyPlace', { place: iv.location || '' }));
      try { await navigator.clipboard.writeText(text); toast(ui('emp.iv.copiedToast'), 'success'); }
      catch (e) { toast(ui('emp.iv.copyFailedToast'), 'error'); }
    });
  });

  function reload() { interviewsPage(); }

  document.querySelectorAll('[data-reschedule]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const id = b.getAttribute('data-reschedule');
      const item = all.filter(function (i) { return i.id === id; })[0];
      // إعادة جدولة مقابلة ملغية بترجّعها للحياة — لازم تتأكد الأول
      if (item && item.status === 'cancelled') {
        const ok = await confirmDialog(ui('emp.iv.reviveTitle'), ui('emp.iv.reviveBody', { name: (item.with && item.with.name) || '' }), ui('emp.iv.reviveOk'));
        if (!ok) return;
      }
      openModal({
        title: ui('emp.iv.rescheduleTitle'),
        body: '<div class="field"><label>' + esc(ui('emp.iv.newWhen')) + '</label>' + dtFields('newWhen', item ? item.when : '') + '</div>' +
              '<div class="field"><label>' + esc(ui('emp.iv.noteOptional')) + '</label><input class="input" id="newNote" /></div>',
        footer: '<button class="btn btn-primary" id="doReschedule">' + esc(ui('emp.iv.saveWhen')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#doReschedule').addEventListener('click', async function () {
            const when = dtFieldsValue(root, 'newWhen');
            if (!when) return toast(ui('emp.iv.pickTime'), 'error');
            // تحقق محلي قبل ما نكلم السيرفر: ميعاد فات = رسالة واضحة بدل خطأ من الشبكة
            if (new Date(when).getTime() < Date.now() - 60000) return toast(ui('emp.iv.errPast'), 'error');
            try {
              await api('/interviews/' + id, { method: 'PATCH', body: { when: when, notes: root.querySelector('#newNote').value } });
              close();
              toast(ui('emp.iv.timeChangedToast'), 'success');
              reload();
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  });

  document.querySelectorAll('[data-feedback]').forEach(function (b) {
    b.addEventListener('click', function () {
      const id = b.getAttribute('data-feedback');
      const cur = all.filter(function (x) { return x.id === id; })[0] || {};
      // «تعديل التقييم» كان بيفتح 5/5 وملاحظة فاضية ويضيّع اللي محفوظ
      const curScore = Number(cur.rating) || 5;
      const curNote = cur.feedbackComment || '';
      openModal({
        title: ui('emp.iv.feedbackTitle'),
        body: '<div class="field"><label>' + esc(ui('emp.iv.scoreLabel')) + '</label><select class="select" id="fbScore">' +
                [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '"' + (n === curScore ? ' selected' : '') + '>' + n + ' / 5</option>'; }).join('') + '</select></div>' +
              '<div class="field"><label>' + esc(ui('emp.iv.notesLabel')) + '</label><textarea class="textarea" id="fbNote" rows="3">' + esc(curNote) + '</textarea></div>',
        footer: '<button class="btn btn-primary" id="doFeedback">' + esc(ui('emp.iv.saveFeedback')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#doFeedback').addEventListener('click', async function () {
            try {
              await api('/interviews/' + id + '/feedback', { method: 'POST', body: { rating: Number(root.querySelector('#fbScore').value), comment: root.querySelector('#fbNote').value } });
              close();
              toast(ui('emp.iv.feedbackToast'), 'success');
              reload();
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  });

  document.querySelectorAll('[data-cancel]').forEach(function (b) {
    b.addEventListener('click', function () {
      const id = b.getAttribute('data-cancel');
      const item = all.filter(function (i) { return i.id === id; })[0];
      const who = item && item.with && item.with.name ? item.with.name : ui('emp.iv.unknownApplicant');
      // سبب الإلغاء اختياري وبيوصل للمتقدم في الإشعار
      openModal({
        title: ui('emp.iv.cancelTitle'),
        body: '<p class="small muted">' + esc(ui('emp.iv.cancelBody', { name: who })) + '</p>' +
              '<div class="field"><label>' + esc(ui('emp.iv.cancelReasonLabel')) + '</label>' +
              '<input class="input" id="cancelReason" maxlength="300" placeholder="' + esc(ui('emp.iv.cancelReasonPh')) + '" /></div>',
        footer: '<button class="btn btn-primary" id="doCancel">' + esc(ui('emp.iv.cancelOk')) + '</button>' +
                '<button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#doCancel').addEventListener('click', async function () {
            const reason = (root.querySelector('#cancelReason').value || '').trim();
            try {
              await api('/interviews/' + id, { method: 'PATCH', body: { status: 'cancelled', reason: reason } });
              close();
              toast(ui('emp.iv.cancelledToast'), 'success');
              reload();
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  });
}

// ============================================================
// عروض العمل: اللي بعتّه للمتقدمين وحالته
// ============================================================
// الفلاتر بتفضل زي ما هي بعد أي إجراء (تمديد/إلغاء)
let ofState = { filter: 'all', q: '', sort: 'new' };

export async function offersPage() {
  if (!guard()) return;
  let data;
  try {
    data = await api('/offers');
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.of.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="ofRetry">' + esc(ui('emp.of.retry')) + '</button></div>';
    const r = document.getElementById('ofRetry');
    if (r) r.addEventListener('click', function () { offersPage(); });
    return;
  }
  const list = data.offers || [];
  const chips = { sent: 'chip-info', pending: 'chip-info', accepted: 'chip-brand', signed: 'chip-brand', declined: 'chip-danger', cancelled: 'chip-danger', expired: 'chip-danger' };
  // «موقّع» حالة حقيقية (الطرفين وقّعوا) وكانت بتظهر بالإنجليزي «signed»
  const labels = {
    sent: ui('emp.of.stSent'), pending: ui('emp.of.stSent'), accepted: ui('emp.of.stAccepted'),
    signed: ui('emp.of.stSigned'),
    declined: ui('emp.of.stDeclined'), cancelled: ui('emp.of.stCancelled'), expired: ui('emp.of.stExpired')
  };
  let filter = ofState.filter || 'all';
  let q = ofState.q || '';
  let sort = ofState.sort || 'new';

  // العرض اللي فات ميعاده مكانش بيتحسب في «منتهية» ولا كان ليه فلتر،
  // والشيب كان بيقول «اتبعت» والخانة اللي جنبه «انتهى» في نفس السطر
  const isOpenStatus = function (o) { return o.status === 'sent' || o.status === 'pending'; };
  const expiredCount = list.filter(function (o) { return isOpenStatus(o) && o.expired; }).length;
  const pendingCount = list.filter(function (o) { return isOpenStatus(o) && !o.expired; }).length;
  const acceptedCount = list.filter(function (o) { return o.status === 'accepted'; }).length;
  const declinedCount = list.filter(function (o) { return o.status === 'declined'; }).length;
  const cancelledCount = list.filter(function (o) { return o.status === 'cancelled'; }).length;

  function daysLeft(when) {
    if (!when) return null;
    const ms = new Date(when).getTime() - Date.now();
    return ms <= 0 ? 0 : Math.ceil(ms / 86400000);
  }

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('emp.of.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('emp.of.sub')) + '</p></div>' +
      '<a class="btn btn-outline btn-sm" href="/employer/applicants" data-link>' + esc(ui('emp.of.applicants')) + '</a></div>' +
    '<div class="kpis mb-2">' +
      '<div class="stat"><div class="label">' + esc(ui('emp.of.kpiPending')) + '</div><div class="value">' + pendingCount + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.of.kpiAccepted')) + '</div><div class="value">' + acceptedCount + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.of.kpiDeclined')) + '</div><div class="value">' + declinedCount + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.of.kpiCancelled')) + '</div><div class="value">' + cancelledCount + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.of.kpiExpired')) + '</div><div class="value">' + expiredCount + '</div></div>' +
    '</div>' +
    '<div class="card mb-2"><div class="row">' +
      '<select class="select" id="offerFilter" style="max-width:190px">' +
        '<option value="all">' + esc(ui('emp.of.allStatuses')) + '</option>' +
        '<option value="sent">' + esc(ui('emp.of.stSent')) + '</option>' +
        '<option value="accepted">' + esc(ui('emp.of.stAccepted')) + '</option>' +
        '<option value="declined">' + esc(ui('emp.of.stDeclined')) + '</option>' +
        '<option value="cancelled">' + esc(ui('emp.of.stCancelled')) + '</option>' +
        '<option value="expired">' + esc(ui('emp.of.stExpired')) + '</option>' +
        '<option value="signed">' + esc(ui('emp.of.stSigned')) + '</option>' +
      '</select>' +
      '<input class="input" id="offerSearch" placeholder="' + esc(ui('emp.of.searchPlaceholder')) + '" style="max-width:230px" />' +
      '<select class="select" id="offerSort" style="max-width:190px">' +
        '<option value="new">' + esc(ui('emp.of.sortNew')) + '</option><option value="old">' + esc(ui('emp.of.sortOld')) + '</option>' +
        '<option value="salary">' + esc(ui('emp.of.sortSalary')) + '</option>' +
      '</select>' +
      '<button class="btn btn-ghost btn-sm" id="offerReset">' + esc(ui('emp.of.reset')) + '</button>' +
    '</div></div>' +
    '<div class="card"><div class="table-wrap"><table class="table table-cards"><thead><tr>' +
      '<th>' + esc(ui('emp.of.thApplicant')) + '</th><th>' + esc(ui('emp.of.thJob')) + '</th><th>' + esc(ui('emp.of.thSalary')) + '</th><th>' + esc(ui('emp.of.thStatus')) + '</th><th>' + esc(ui('emp.of.thCreated')) + '</th><th>' + esc(ui('emp.of.thReply')) + '</th><th></th>' +
    '</tr></thead><tbody id="offerRows"></tbody></table></div></div>';

  function render() {
    let rows = list.slice();
    if (filter !== 'all') rows = rows.filter(function (o) {
      if (filter === 'sent') return isOpenStatus(o) && !o.expired;
      if (filter === 'expired') return isOpenStatus(o) && !!o.expired;
      return o.status === filter;
    });
    if (q) {
      const term = q.toLowerCase();
      rows = rows.filter(function (o) {
        return String(o.seekerName || '').toLowerCase().indexOf(term) !== -1 ||
          String((o.job && o.job.title) || '').toLowerCase().indexOf(term) !== -1;
      });
    }
    if (sort === 'new') rows.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    if (sort === 'old') rows.sort(function (a, b) { return String(a.createdAt).localeCompare(String(b.createdAt)); });
    if (sort === 'salary') rows.sort(function (a, b) { return (Number(b.salary) || 0) - (Number(a.salary) || 0); });

    const body = document.getElementById('offerRows');
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7" class="muted">' +
        (list.length ? esc(ui('emp.of.emptyFiltered')) : esc(ui('emp.of.emptyAll'))) + '</td></tr>';
      return;
    }
    body.innerHTML = rows.map(function (o) {
      const left = daysLeft(o.expiresAt);
      const isOpen = isOpenStatus(o);
      const shownStatus = isOpen && o.expired ? 'expired' : o.status;
      const expiry = isOpen && left !== null
        ? (left === 0 ? '<span class="chip chip-danger">' + esc(ui('emp.of.expired')) + '</span>' : '<span class="small muted">' + esc(ui('emp.of.daysLeft', { n: uiPlural('emp.of.days', left) })) + '</span>')
        : (o.respondedAt ? '<span class="small muted">' + esc(fmtRelative(o.respondedAt)) + '</span>' : '<span class="small muted">—</span>');
      return '<tr><td data-label="' + esc(ui('emp.of.thApplicant')) + '"><strong>' + esc(o.seekerName || ui('emp.of.unknownApplicant')) + '</strong></td>' +
        '<td class="small" data-label="' + esc(ui('emp.of.thJob')) + '">' + esc((o.job && o.job.title) || '') + '</td>' +
        '<td class="small" data-label="' + esc(ui('emp.of.thSalary')) + '">' + (o.salary ? esc(fmtSalary(o.salary)) : '—') + '</td>' +
        '<td data-label="' + esc(ui('emp.of.thStatus')) + '"><span class="chip ' + (chips[shownStatus] || 'chip') + '">' + (labels[shownStatus] || shownStatus) + '</span></td>' +
        '<td class="small muted" data-label="' + esc(ui('emp.of.thCreated')) + '">' + esc(fmtDate(o.createdAt)) + '</td>' +
        '<td data-label="' + esc(ui('emp.of.thReply')) + '">' + expiry + '</td>' +
        '<td class="nowrap actions" data-label=""><button class="btn btn-outline btn-sm" data-offer="' + esc(o.id) + '">' + esc(ui('emp.of.details')) + '</button>' +
          (isOpen ? ' <button class="btn btn-ghost btn-sm" data-extend-offer="' + esc(o.id) + '">' + esc(ui('emp.of.extend')) + '</button>' +
            ' <button class="btn btn-ghost btn-sm" data-cancel-offer="' + esc(o.id) + '" style="color:var(--danger)">' + esc(ui('emp.of.cancel')) + '</button>' : '') +
        '</td></tr>';
    }).join('');
    bind();
  }

  function bind() {
    main().querySelectorAll('[data-offer]').forEach(function (b) {
      b.addEventListener('click', async function () {
        try {
          const res = await api('/offers/' + b.getAttribute('data-offer'));
          const o = res.offer || {};
          openModal({
            title: ui('emp.of.modalTitle'),
            body: '<div class="grid grid-2" style="gap:10px">' +
                '<div class="stat"><div class="label">' + esc(ui('emp.of.salaryLabel')) + '</div><div class="value" style="font-size:1rem">' + (o.salary ? esc(fmtSalary(o.salary)) : '—') + '</div></div>' +
                '<div class="stat"><div class="label">' + esc(ui('emp.of.statusLabel')) + '</div><div class="value" style="font-size:1rem">' + (labels[o.status] || o.status || '—') + '</div></div>' +
              '</div>' +
              (o.message ? '<p class="small mt-2">' + esc(o.message) + '</p>' : '') +
              (o.startDate ? '<p class="small muted">' + esc(ui('emp.of.startDate', { date: fmtDate(o.startDate) })) + '</p>' : '') +
              (o.expiresAt ? '<p class="small muted">' + esc(ui('emp.of.validUntil', { date: fmtDate(o.expiresAt) })) + '</p>' : '') +
              // سبب الرفض اللي المتقدم كتبه كان بيتسجل ومحدش بيشوفه
              (o.declineReason ? '<p class="small mt-1">' + esc(ui('emp.of.declineReason', { reason: o.declineReason })) + '</p>' : ''),
            footer: '<button class="btn btn-ghost" data-close>' + esc(ui('emp.of.close')) + '</button>'
          });
        } catch (err) { toast(err.message, 'error'); }
      });
    });
    // تمديد العرض: مدة من 1 لـ30 يوم، والسيرفر بيحسب الميعاد من الأبعد (دلوقتي أو الميعاد الحالي)
    main().querySelectorAll('[data-extend-offer]').forEach(function (b) {
      b.addEventListener('click', function () {
        const id = b.getAttribute('data-extend-offer');
        openModal({
          title: ui('emp.of.extendTitle'),
          body: '<p class="small muted">' + esc(ui('emp.of.extendBody')) + '</p>' +
            '<div class="field"><label>' + esc(ui('emp.of.extendDays')) + '</label>' +
            '<select class="select" id="extDays">' +
              '<option value="7">7</option><option value="14">14</option><option value="30">30</option>' +
            '</select></div>',
          footer: '<button class="btn btn-primary" id="doExtend">' + esc(ui('emp.of.extend')) + '</button>' +
                  '<button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
          onMount: function (root, close) {
            const btn = root.querySelector('#doExtend');
            btn.addEventListener('click', async function () {
              btn.disabled = true;
              try {
                const res = await api('/offers/' + id + '/extend', { method: 'POST', body: { days: Number(root.querySelector('#extDays').value) } });
                close();
                toast(ui('emp.of.extendedToast', { date: fmtDate(res.offer.expiresAt) }), 'success');
                offersPage();
              } catch (err) {
                toast(err.message, 'error');
                btn.disabled = false;
              }
            });
          }
        });
      });
    });

    main().querySelectorAll('[data-cancel-offer]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const ok = await confirmDialog(ui('emp.of.cancelTitle'), ui('emp.of.cancelBody'), ui('emp.of.cancelOk'));
        if (!ok) return;
        try {
          await api('/offers/' + b.getAttribute('data-cancel-offer') + '/cancel', { method: 'POST', body: {} });
          toast(ui('emp.of.cancelledToast'), 'success');
          offersPage();
        } catch (err) { toast(err.message || ui('emp.of.cancelFailedToast'), 'error'); }
      });
    });
  }

  document.getElementById('offerFilter').addEventListener('change', function (e) { filter = e.target.value; ofState.filter = filter; render(); });
  document.getElementById('offerSort').addEventListener('change', function (e) { sort = e.target.value; ofState.sort = sort; render(); });
  document.getElementById('offerSearch').addEventListener('input', function (e) { q = e.target.value.trim(); ofState.q = q; render(); });
  document.getElementById('offerReset').addEventListener('click', function () {
    filter = 'all'; q = ''; sort = 'new';
    ofState = { filter: 'all', q: '', sort: 'new' };
    document.getElementById('offerFilter').value = 'all';
    document.getElementById('offerSort').value = 'new';
    document.getElementById('offerSearch').value = '';
    render();
    toast(ui('emp.of.filtersCleared'));
  });

  // القيم المحفوظة تتحط في الفلاتر قبل أول رسم
  document.getElementById('offerFilter').value = filter;
  document.getElementById('offerSort').value = sort;
  document.getElementById('offerSearch').value = q;
  render();
}

// ============================================================
// إعدادات صاحب العمل: الإشعارات وبيانات الحساب
// ============================================================
export async function settingsPage() {
  if (!guard()) return;
  let prefs;
  try { prefs = await api('/me/notification-settings'); }
  catch (err) {
    if (location.pathname !== '/employer/settings') return;
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.set.loadFail')) + '</h2>' +
      '<button class="btn btn-primary" data-retry id="empPrefsRetry">' + esc(ui('emp.set.retry')) + '</button></div>';
    const retry = document.getElementById('empPrefsRetry');
    retry.addEventListener('click', function () { retry.disabled = true; settingsPage(); });
    return;
  }
  if (location.pathname !== '/employer/settings') return;
  const labels = {
    application: ui('emp.set.prefApplication'), message: ui('emp.set.prefMessage'), job: ui('emp.set.prefJob'),
    interview: ui('emp.set.prefInterview'), system: ui('emp.set.prefSystem')
  };
  const me = state.user || {};
  main().innerHTML =
    '<h1>' + esc(ui('emp.set.title')) + '</h1>' +
    '<div class="grid grid-2 mt-2">' +
      '<div class="card"><h2 class="mb-1">' + esc(ui('emp.set.notifications')) + '</h2>' +
        '<p class="muted small">' + esc(ui('emp.set.notificationsSub')) + '</p>' +
        '<label class="row-between" style="padding:10px 0;border-top:1px solid var(--line)">' +
          '<span><strong>' + esc(ui('emp.set.allPrefs')) + '</strong><div class="small muted">' + esc(ui('emp.set.allPrefsHint')) + '</div></span>' +
          '<input type="checkbox" id="allPrefs" ' + (Object.keys(labels).every(function (k) { return prefs.settings[k] !== false; }) ? 'checked' : '') + ' /></label>' +
        Object.keys(labels).map(function (k) {
          return '<label class="row-between" style="padding:10px 0;border-top:1px solid var(--line)">' +
            '<span>' + esc(labels[k]) + '</span>' +
            '<input type="checkbox" data-pref="' + k + '" ' + (prefs.settings[k] !== false ? 'checked' : '') + ' /></label>';
        }).join('') +
        '<div class="row mt-2"><button class="btn btn-primary btn-sm" id="saveEmpPrefs" disabled>' + esc(ui('emp.set.save')) + '</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="resetEmpPrefs" disabled>' + esc(ui('emp.set.reset')) + '</button>' +
        '<span class="small muted" id="prefsState" role="status"></span></div>' +
      '</div>' +
      '<div class="card"><h2 class="mb-1">' + esc(ui('emp.set.account')) + '</h2>' +
        '<p class="small mb-1"><strong>' + esc(me.name || '') + '</strong></p>' +
        '<p class="small muted" dir="ltr">' + esc(me.email || '') + '</p>' +
        '<div class="row mt-2" style="flex-wrap:wrap;gap:8px">' +
          '<a class="btn btn-outline btn-sm" href="/employer/company" data-link>' + esc(ui('emp.set.companyData')) + '</a>' +
          '<a class="btn btn-outline btn-sm" href="/employer/team" data-link>' + esc(ui('emp.set.team')) + '</a>' +
          '<a class="btn btn-outline btn-sm" href="/me/settings" data-link>' + esc(ui('emp.set.general')) + '</a>' +
        '</div>' +
      '</div>' +
    '</div>';

  const allBox = document.getElementById('allPrefs');
  const boxes = Array.from(main().querySelectorAll('[data-pref]'));
  const save = document.getElementById('saveEmpPrefs');
  const reset = document.getElementById('resetEmpPrefs');
  const status = document.getElementById('prefsState');
  let saved = prefs.settings;
  let pending = false;
  let message = '';
  function key(c) { return c.getAttribute('data-pref'); }
  function sync() {
    const count = boxes.filter(function (c) { return c.checked; }).length;
    const dirty = boxes.some(function (c) { return c.checked !== (saved[key(c)] !== false); });
    allBox.checked = count === boxes.length;
    allBox.indeterminate = count > 0 && count < boxes.length;
    allBox.disabled = pending;
    boxes.forEach(function (c) { c.disabled = pending; });
    save.disabled = reset.disabled = pending || !dirty;
    status.textContent = pending ? ui('emp.set.saving') : dirty ? ui('emp.set.unsaved') : message;
  }
  function paint() {
    boxes.forEach(function (c) { c.checked = saved[key(c)] !== false; });
    sync();
  }
  allBox.addEventListener('change', function () {
    boxes.forEach(function (c) { c.checked = allBox.checked; });
    sync();
  });
  boxes.forEach(function (c) { c.addEventListener('change', sync); });
  reset.addEventListener('click', function () { paint(); });
  sync();

  save.addEventListener('click', async function () {
    if (save.disabled) return;
    const body = {};
    boxes.forEach(function (c) {
      if (c.checked !== (saved[key(c)] !== false)) body[key(c)] = c.checked;
    });
    pending = true;
    sync();
    try {
      const res = await api('/me/notification-settings', { method: 'PATCH', body: body });
      saved = res.settings;
      message = ui('emp.set.savedAt', { t: fmtDateTime(new Date().toISOString()) });
      paint();
      if (save.isConnected) toast(ui('emp.set.savedToast'), 'success');
    } catch (err) {
      try {
        saved = (await api('/me/notification-settings')).settings;
        message = ui('emp.set.saveFail');
      } catch (e2) {
        message = ui('emp.set.saveUnverified');
      }
      paint();
      if (save.isConnected) toast(message, 'error');
    } finally {
      pending = false;
      sync();
    }
  });
}

// ============================================================
// تحليلات التوظيف: القمع، أداء الإعلانات، والاتجاه الأسبوعي
// ============================================================
export async function analyticsPage() {
  if (!guard()) return;
  // فلتر الفترة جاي من الرابط (?days=7|30|90 أو من غير فلتر = كل الفترة)،
  // عشان لو المستخدم عمل refresh يفضل على نفس الفترة اللي اختارها.
  const q = new URLSearchParams(location.search);
  const days = Math.max(0, Math.min(3650, Number(q.get('days')) || 0));
  let stats = null;
  try {
    stats = await api('/employer/stats' + (days ? '?days=' + days : ''));
  } catch (e) {
    // فشل التحميل: كارت عربي فيه زرار «جرّب تاني» بدل شاشة الخطأ العامة اللي من غير زرار
    main().innerHTML =
      '<div class="row-between mb-2"><h1 class="mb-0">' + esc(ui('emp.an.title')) + '</h1></div>' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('emp.an.loadFail')) + '</h3>' +
        '<p class="muted small">' + esc(ui('emp.an.loadFailBody')) + '</p>' +
        '<button class="btn btn-sm" id="anRetry" data-retry>' + esc(ui('emp.an.retry')) + '</button></div>';
    const rb = document.getElementById('anRetry');
    if (rb) rb.addEventListener('click', function () { rb.disabled = true; analyticsPage(); });
    return;
  }
  const totals = stats.totals || {};
  const funnel = stats.funnel || [];
  const maxFunnel = Math.max.apply(null, funnel.map(function (f) { return f.count; }).concat([1]));
  const weeks = stats.weeks || [];
  const maxWeek = Math.max.apply(null, weeks.map(function (w) { return w.count; }).concat([1]));
  const jobs = stats.byJob || [];
  const periodChips = [['7', 'emp.an.p7'], ['30', 'emp.an.p30'], ['90', 'emp.an.p90'], ['0', 'emp.an.pAll']].map(function (pr) {
    const on = String(days) === pr[0];
    return '<button class="btn btn-sm' + (on ? '' : ' btn-outline') + '" data-days="' + pr[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(ui(pr[1])) + '</button>';
  }).join('');
  const periodKey = { 7: 'emp.an.p7', 30: 'emp.an.p30', 90: 'emp.an.p90' }[days] || 'emp.an.pAll';
  const sub = days ? ui('emp.an.subPeriod', { p: ui(periodKey) }) : ui('emp.an.sub');
  const head =
    '<div class="row-between mb-2" style="gap:10px;flex-wrap:wrap;align-items:flex-start"><div><h1 class="mb-0">' + esc(ui('emp.an.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(sub) + '</p></div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' + periodChips +
        '<a class="btn btn-outline btn-sm" href="/employer/report' + (days ? '?days=' + days : '') + '" data-link>' + esc(ui('emp.an.print')) + '</a></div></div>';
  const bindPeriods = function () {
    main().querySelectorAll('[data-days]').forEach(function (b) {
      b.addEventListener('click', function () {
        const d = Number(b.getAttribute('data-days')) || 0;
        history.replaceState({}, '', '/employer/analytics' + (d ? '?days=' + d : ''));
        analyticsPage();
      });
    });
  };
  // صاحب عمل لسه منشرش حاجة: مفيش قمع ولا جدول يتقروا — نعرض خطوة واحدة بدل أرقام كلها صفر
  if (!(totals.jobs || 0)) {
    main().innerHTML = head +
      '<div class="card mt-2" style="text-align:center"><h3 class="mb-1">' + esc(ui('emp.an.emptyTitle')) + '</h3>' +
      '<p class="muted small">' + esc(ui('emp.an.emptyBody')) + '</p>' +
      '<a class="btn btn-primary btn-sm" href="/employer/jobs/new" data-link>' + esc(ui('emp.newJob')) + '</a></div>';
    bindPeriods();
    return;
  }

  main().innerHTML = head +
    '<div class="grid grid-3" style="gap:10px">' +
      '<div class="stat"><div class="label">' + esc(ui('emp.an.kpiPublished')) + '</div><div class="value">' + (totals.published || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(days ? ui('emp.an.kpiApplicantsPeriod') : ui('emp.an.kpiApplicants')) + '</div><div class="value">' + (totals.applicants || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.an.kpiHired')) + '</div><div class="value">' + (totals.hired || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.an.kpiInterviews')) + '</div><div class="value">' + (totals.interviews || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.an.kpiViews')) + '</div><div class="value">' + (totals.views || 0) + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('emp.an.kpiAvgScore')) + '</div><div class="value">' + (totals.applicants ? (totals.avgScore || 0) + '%' : '—') + '</div></div>' +
    '</div>' +
    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('emp.an.funnel')) + '</h3>' +
      '<p class="muted small" style="margin:0 0 8px">' + esc(ui('emp.an.funnelNote')) + '</p>' +
      funnel.map(function (f) {
        const w = Math.round((f.count / maxFunnel) * 100);
        return '<div class="row-between small" style="margin:6px 0"><span style="min-width:110px">' + esc(funnelPhrase(f)) + '</span>' +
          '<div style="flex:1;background:var(--line);height:10px;border-radius:6px;overflow:hidden;margin:0 10px">' +
            (f.count ? '<div style="width:' + Math.max(6, w) + '%;height:100%;background:var(--brand)"></div>' : '') + '</div>' +
          '<strong>' + funnelPercent(f, funnelBase(funnel)) + '</strong></div>';
      }).join('') +
    '</div>' +
    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('emp.an.weeks')) + '</h3>' +
      (weeks.length ? '<div class="row" style="align-items:flex-end;gap:8px;height:150px">' +
        weeks.map(function (w) {
          // الأسبوع اللي فيه صفر مش بيترسم له عمود: عمود 6px كان بيبان كأن فيه بيانات
          const bar = w.count
            ? '<div style="height:' + Math.max(6, Math.round((w.count / maxWeek) * 110)) + 'px;background:var(--brand);border-radius:6px 6px 0 0"></div>'
            : '<div style="height:2px;background:var(--line);border-radius:2px" aria-hidden="true"></div>';
          return '<div style="flex:1;text-align:center" title="' + esc((w.from && w.to ? fmtDate(w.from) + ' — ' + fmtDate(w.to) + ' · ' : '') + ui('emp.an.weekCount', { n: w.count })) + '">' +
            bar +
            '<div class="small ' + (w.count ? '' : 'muted') + '" style="margin-top:4px">' + w.count + '</div>' +
            '<div class="small ' + (w.current ? '' : 'muted') + '" style="font-size:11px;white-space:nowrap;font-weight:' + (w.current ? '700' : '400') + '" title="' + esc((w.current ? ui('emp.an.thisWeek') + ': ' : '') + (w.from && w.to ? fmtDate(w.from) + ' — ' + fmtDate(w.to) : '')) + '">' + esc(w.label || '') + '</div></div>';
        }).join('') + '</div>' : '<p class="muted small mb-0">' + esc(ui('emp.an.noData')) + '</p>') +
    '</div>' +
    '<div class="card mt-2"><h3 class="mb-1">' + esc(ui('emp.an.perJob')) + '</h3><div class="table-wrap"><table class="table"><thead><tr>' +
      '<th>' + esc(ui('emp.an.thJob')) + '</th><th>' + esc(ui('emp.an.thStatus')) + '</th><th>' + esc(ui('emp.an.thViews')) + '</th><th>' + esc(ui('emp.an.thApplicants')) + '</th><th>' + esc(ui('emp.an.thShortlisted')) + '</th><th>' + esc(ui('emp.an.thHired')) + '</th><th>' + esc(ui('emp.an.thConversion')) + '</th></tr></thead><tbody>' +
      (jobs.length ? jobs.map(function (j) {
        // إعلان لسه مفيش له مشاهدات: «0%» تحويل كلام غلط — بنكتب «—»
        const conv = j.views ? Math.round((j.applicants / j.views) * 100) + '%' : '—';
        const st = JOB_STATUS_CHIP[j.status] || ['emp.status.draft', 'badge-applied'];
        return '<tr><td><a href="/employer/jobs/' + esc(j.id) + '/applicants" data-link>' + esc(j.title) + '</a></td>' +
          '<td><span class="badge ' + st[1] + '">' + esc(ui(st[0])) + '</span></td>' +
          '<td>' + j.views + '</td><td>' + j.applicants + '</td><td>' + j.shortlisted + '</td><td>' + j.hired + '</td>' +
          '<td' + (j.views ? '' : ' class="muted" title="' + esc(ui('emp.an.noViews')) + '"') + '>' + conv + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="muted">' + esc(ui('emp.an.noJobs')) + '</td></tr>') +
    '</tbody></table></div></div>';
  bindPeriods();
}

// حالة الإعلان جوه جدول التحليلات — نفس ألوان الحالات المستخدمة في باقي الصفحات
const JOB_STATUS_CHIP = {
  published: ['emp.status.published', 'badge-offer'],
  draft: ['emp.status.draft', 'badge-applied'],
  pending_review: ['emp.status.review', 'badge-shortlisted'],
  closed: ['emp.status.closed', 'badge-withdrawn'],
  scheduled: ['emp.status.scheduled', 'badge-screening']
};

// ============================================================
// صفحة المتقدم — لينك دائم لكل متقدم فيه كل حاجة عن الطلب:
// الملف، التوافق، الإجابات، الخط الزمني، وملاحظات فريق التوظيف.
// ============================================================
// عدّاد المتقدمين: ٣-١٠ بالكلام عشان الرقم ما يتقريش صفر، والباقي أرقام عادي.
// الكلمات هنا مش من i18n لأن t() بترجّع المصفوفة كنص واحد، فالفهرسة بتطلع حرف.
const APPLICANT_WORDS = ['ثلاثة متقدمين', 'أربعة متقدمين', 'خمسة متقدمين', 'ستة متقدمين',
  'سبعة متقدمين', 'ثمانية متقدمين', 'تسعة متقدمين', 'عشرة متقدمين'];
function applicantCountText(n, hint) {
  if (n >= 3 && n <= 10) return ui('emp.app.countLine', { n: APPLICANT_WORDS[n - 3], hint: hint });
  return ui('emp.app.countLine', { n: uiPlural('emp.app.applicantChip', n), hint: hint });
}

export async function applicantPage(ctx) {
  if (!guard()) return;
  const id = ctx.params.id;
  let data;
  try {
    data = await api('/applications/' + encodeURIComponent(id));
  } catch (err) {
    // قبل كده: فشل تحميل الطلب كان بيسيب الصفحة فاضية من غير أي رسالة
    const msg = String((err && err.message) || '');
    // 404 مش عطل مؤقت: زرار «جرّب تاني» هنا بيكدب على المستخدم — الطلب مش هيرجع بالتكرار
    const gone = !!(err && err.status === 404);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui(gone ? 'emp.apd.notFound' : 'emp.apd.loadFail')) + '</h2>' +
      '<p class="small muted">' + esc(gone ? ui('emp.apd.notFoundBody') : (/[\u0600-\u06FF]/.test(msg) ? msg : ui('emp.apd.loadFailBody'))) + '</p>' +
      '<div class="row" style="justify-content:center">' +
        (gone ? '' : '<button class="btn btn-primary btn-sm" id="apdRetry">' + esc(ui('emp.apd.retry')) + '</button>') +
        '<a class="btn btn-ghost btn-sm" href="/employer/applicants" data-link>' + esc(ui('emp.apd.backAll')) + '</a></div></div>';
    const r = document.getElementById('apdRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; applicantPage(ctx); });
    return;
  }
  const app = data.application;
  let myOffer = null;
  try {
    const offersData = await api('/offers');
    myOffer = (offersData.offers || []).filter(function (o) { return o.applicationId === app.id; })
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); })[0] || null;
  } catch (e) { myOffer = null; }
  const a = app.applicant || {};
  const m = app.match || { total: 0, parts: {}, matchedSkills: [], missingSkills: [] };
  const partLabel = {
    skills: ui('emp.m.partSkills'), years: ui('emp.apd.partYears'),
    city: ui('emp.m.partLocation'), location: ui('emp.m.partLocation'),
    education: ui('emp.m.education'), title: ui('emp.apd.partTitle'),
    profile: ui('emp.m.partProfile'), salary: ui('emp.of.salaryLabel')
  };
  const offerStatusText = {
    sent: ui('emp.apd.offerPending'), accepted: ui('emp.apd.offerAccepted'),
    declined: ui('emp.apd.offerDeclined'), cancelled: ui('emp.apd.offerCancelled')
  };

  main().innerHTML =
    '<div class="row-between mb-2"><div>' +
      '<a class="small muted" data-link href="/employer/applicants">&larr; ' + esc(ui('emp.apd.backAll')) + '</a>' +
      '<h1 class="mb-0">' + esc(a.name || ui('emp.of.unknownApplicant')) + '</h1>' +
      '<p class="muted mb-0">' + esc(a.title || '') + (a.city ? ' — ' + esc(a.city) : '') +
        ' · ' + esc(ui('emp.apd.appliedTo')) + ' <a data-link href="/employer/jobs/' + esc(app.jobId) + '/applicants">' + esc(app.job ? app.job.title : '') + '</a>' +
        ' · ' + fmtRelative(app.createdAt) + '</p>' +
    '</div><div class="row">' + badge(app.status) +
      '<button class="btn btn-outline btn-sm" id="printApp">' + esc(ui('emp.apd.print')) + '</button></div></div>' +

    '<div class="grid grid-3 mb-2" style="align-items:start">' +
      '<div class="card"><div class="stat"><div class="label">' + esc(ui('emp.apd.matchScore')) + '</div><div class="value">' + (m.total || 0) + '%</div></div>' +
        '<div class="mt-2">' + Object.keys(m.parts || {}).map(function (k) {
          const raw = Number(m.parts[k]) || 0;
          const v = Math.max(0, Math.min(100, Math.round(raw > 1 ? raw : raw * 100)));
          return '<div class="small row-between"><span>' + esc(partLabel[k] || k) + '</span><strong>' + v + '%</strong></div>' +
            '<div style="height:6px;background:var(--line);border-radius:6px;margin-bottom:6px;overflow:hidden">' +
            '<div style="height:6px;width:' + v + '%;background:var(--brand);border-radius:6px"></div></div>';
        }).join('') + '</div></div>' +

      '<div class="card"><h3 class="mt-0">' + esc(ui('emp.apd.contact')) + '</h3>' +
        '<p class="small mb-1">' + esc(ui('emp.apd.email')) + ': <strong dir="ltr" style="display:inline-block">' + esc(a.email || '—') + '</strong></p>' +
        '<p class="small mb-1">' + esc(ui('emp.apd.phone')) + ': <strong dir="ltr" style="display:inline-block">' + esc(a.phone || '—') + '</strong></p>' +
        '<p class="small mb-1">' + esc(ui('emp.apd.yearsLabel')) + ': <strong>' + (a.years || 0) + '</strong></p>' +
        '<p class="small mb-1">' + esc(ui('emp.m.partProfile')) + ': <strong>\u2066' + (a.completeness || 0) + '%\u2069</strong></p>' +
        (a.cvFile ? '<a class="btn btn-outline btn-sm mt-2" href="/api/me/cv?userId=' + esc(a.id) + '" target="_blank" rel="noopener">' + esc(ui('emp.apd.downloadCv')) + '</a>' : '<p class="small muted mb-0">' + esc(ui('emp.apd.noCv')) + '</p>') +
        ((app.attachments || []).length
          ? '<div class="mt-2"><strong class="small">' + esc(ui('emp.apd.attachments')) + '</strong>' +
            (app.attachments || []).map(function (f, i) {
              return '<div class="small"><a href="/api/applications/' + esc(app.id) + '/attachments/' + i + '" target="_blank" rel="noopener">' + esc(f.name) + '</a>' +
                ' <span class="muted">(' + esc(String(Math.round((f.size || 0) / 1024))) + ' ك.ب)</span></div>';
            }).join('') + '</div>'
          : '') +
      '</div>' +

      '<div class="card"><h3 class="mt-0">' + esc(ui('emp.apd.quick')) + '</h3>' +
        '<label class="small muted">' + esc(ui('emp.apd.moveStage')) + '</label>' +
        '<select class="select mb-2" id="stageSelect">' +
          [app.status].concat(APP_NEXT[app.status] || []).map(function (s) {
            return '<option value="' + s + '" ' + (s === app.status ? 'selected' : '') + '>' +
              LABELS.stage[s] + (s === app.status ? ' (' + ui('emp.apd.currentStage') + ')' : '') + '</option>';
          }).join('') + '</select>' +
        '<button class="btn btn-primary btn-sm mb-2" id="stageSave">' + esc(ui('emp.apd.saveStage')) + '</button>' +
        '<div class="row"><button class="btn btn-outline btn-sm" id="starBtn">' + esc(app.starred ? ui('emp.m.starred') : ui('emp.m.star')) + '</button>' +
        '<select class="select" id="ratingSelect" style="max-width:110px">' +
          [0,1,2,3,4,5].map(function (r) {
            return '<option value="' + r + '" ' + ((app.rating || 0) === r ? 'selected' : '') + '>' +
              (r === 1 ? '1 ' + uiNoun('rating.stars', 'one')
                : r === 2 ? '2 ' + uiNoun('rating.stars', 'two')
                : r ? uiPlural('rating.stars', r) : ui('emp.apd.noRating')) + '</option>';
          }).join('') +
        '</select></div>' +
        '<div class="row mt-2"><button class="btn btn-outline btn-sm" id="inviteBtn">' + esc(ui('emp.apd.invite')) + '</button>' +
        '<button class="btn btn-primary btn-sm" id="offerBtn">' + esc(ui('emp.apd.sendOfferBtn')) + '</button></div>' +
      '</div>' +
    '</div>' +

    // الاختبار التقني: الدرجة الأول، وبعدها الإجابات سؤال بسؤال (مطوية).
    // من غير أي وصف للدرجة — الرقم والإجابات، والتقييم لصاحب العمل.
    (app.quiz ? '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('emp.quiz.title')) + ' — ' + esc(app.quiz.skill) + '</h3>' +
      '<div class="grid grid-3" style="gap:10px">' +
        '<div class="stat"><div class="label">' + esc(ui('emp.quiz.score')) + '</div><div class="value">' + fmtNum(app.quiz.score) + '٪</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.quiz.correct')) + '</div><div class="value">' + fmtNum(app.quiz.correct) + ' / ' + fmtNum(app.quiz.total) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.quiz.at')) + '</div><div class="value" style="font-size:1rem">' + (app.quiz.at ? fmtRelative(app.quiz.at) : '—') + '</div></div>' +
      '</div>' +
      ((app.quiz.detail || []).length
        ? '<details class="mt-2"><summary class="small" style="cursor:pointer">' + esc(ui('emp.quiz.answersToggle', { n: fmtNum((app.quiz.detail || []).length) })) + '</summary>' +
          '<div class="mt-2">' + (app.quiz.detail || []).map(function (item, i) {
            const ok = item.picked !== null && item.picked === item.correct;
            const pickText = item.picked !== null && item.options[item.picked] !== undefined ? item.options[item.picked] : ui('emp.quiz.noAnswer');
            return '<div class="small" style="border-top:1px solid var(--line);padding:8px 0">' +
              '<div><strong>' + fmtNum(i + 1) + '.</strong> ' + esc(item.q) + '</div>' +
              '<div style="color:' + (ok ? 'var(--brand)' : 'var(--danger)') + '">' + esc(ui('emp.quiz.picked')) + ': ' + esc(pickText) + '</div>' +
              (ok ? '' : '<div class="muted">' + esc(ui('emp.quiz.correctWas')) + ': ' + esc(item.options[item.correct] || '—') + '</div>') +
            '</div>';
          }).join('') + '</div></details>'
        : '') +
    '</div>' : '') +
    (myOffer ? '<div class="card mb-2" style="border-color:var(--brand)"><div class="row-between">' +
      '<h3 class="mt-0 mb-0">' + esc(ui('emp.apd.offerSent')) + '</h3>' +
      '<span class="chip ' + (myOffer.status === 'accepted' ? 'chip-brand' : (myOffer.status === 'declined' || myOffer.status === 'cancelled') ? 'chip-danger' : 'chip-info') + '">' +
        esc(offerStatusText[myOffer.status] || myOffer.status) + '</span></div>' +
      '<div class="grid grid-3 mt-2" style="gap:10px">' +
        '<div class="stat"><div class="label">' + esc(ui('emp.of.salaryLabel')) + '</div><div class="value" style="font-size:1.05rem">' + fmtSalary(myOffer.salary) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.apd.startWork')) + '</div><div class="value" style="font-size:1.05rem">' + (myOffer.startDate ? fmtDate(myOffer.startDate) : '—') + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('emp.apd.validUntil')) + '</div><div class="value" style="font-size:1.05rem">' + (myOffer.expiresAt ? fmtDate(myOffer.expiresAt) : '—') + '</div></div>' +
      '</div>' +
      '<p class="small muted mt-1 mb-0">' + esc(ui('emp.apd.probation', { n: uiPlural('emp.apd.months', myOffer.probationMonths || 3) })) +
        (myOffer.benefits ? ' · ' + esc(myOffer.benefits) : '') +
        (myOffer.status === 'sent' ? ' · ' + ui('emp.apd.offerDaysLeft', { n: uiPlural('emp.apd.days', daysLeft(myOffer.expiresAt)) }) : '') + '</p>' +
      (myOffer.status === 'sent' ? '<div class="row mt-2"><button class="btn btn-ghost btn-sm" id="cancelOfferBtn" style="color:var(--danger)">' + esc(ui('emp.of.cancelOk')) + '</button>' +
        '<span class="small muted">' + esc(ui('emp.apd.notReplied')) + '</span></div>' : '') +
    '</div>' : '') +
    '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('emp.apd.teamNotes')) + '</h3>' +
      '<textarea class="input" id="notesBox" rows="3" placeholder="' + esc(ui('emp.apd.notesPlaceholder')) + '">' + esc(app.notes || '') + '</textarea>' +
      '<div class="row mt-2"><button class="btn btn-primary btn-sm" id="notesSave">' + esc(ui('emp.apd.saveNote')) + '</button>' +
        '<span class="small muted">' + esc(ui('emp.apd.notesPrivate')) + '</span></div></div>' +

    '<div class="grid grid-2 mb-2" style="align-items:start">' +
      '<div class="card"><h3 class="mt-0">' + esc(ui('emp.m.partSkills')) + '</h3>' +
        '<p class="small mb-1">' + esc(ui('emp.apd.matchedLabel')) + '</p><div class="chips">' +
          ((m.matchedSkills || []).length ? m.matchedSkills.map(function (s) { return '<span class="chip chip-ok">' + esc(s) + '</span>'; }).join('') : '<span class="muted small">' + esc(ui('emp.apd.noneShort')) + '</span>') + '</div>' +
        '<p class="small mb-1 mt-2">' + esc(ui('emp.apd.missingLabel')) + '</p><div class="chips">' +
          ((m.missingSkills || []).length ? m.missingSkills.map(function (s) { return '<span class="chip">' + esc(s) + '</span>'; }).join('') : '<span class="muted small">' + esc(ui('emp.apd.noneShort')) + '</span>') + '</div></div>' +

      '<div class="card"><h3 class="mt-0">' + esc(ui('emp.apd.timelineTitle')) + '</h3>' +
        ((app.timeline || []).slice().reverse().map(function (t) {
          return '<div class="row-between small" style="padding:6px 0;border-bottom:1px solid var(--line)">' +
            '<span>' + esc(LABELS.stage[t.status] || t.status) + (t.note ? ' — ' + esc(t.note) : '') + '</span>' +
            '<span class="muted nowrap">' + fmtRelative(t.at) + '</span></div>';
        }).join('') || '<p class="small muted mb-0">' + esc(ui('emp.apd.noTimeline')) + '</p>') + '</div>' +
    '</div>' +

    '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('emp.apd.coverTitle')) + '</h3>' +
      '<p class="mb-0" style="white-space:pre-wrap">' + (app.coverLetter ? esc(app.coverLetter) : '<span class="muted">' + esc(ui('emp.apd.noCover')) + '</span>') + '</p></div>' +

    ((app.answers || []).length ? '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('emp.m.answers')) + '</h3>' +
      app.answers.map(function (ans) {
        return '<div class="mb-2"><p class="small muted mb-1">' + esc(ans.question || ans.q || '') + '</p>' +
          '<p class="mb-0">' + esc(ans.answer || ans.a || '') + '</p></div>';
      }).join('') + '</div>' : '') +

    (app.techTestAnswer ? '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('emp.apd.techTitle')) + '</h3>' +
      '<p class="mb-0" style="white-space:pre-wrap">' + esc(app.techTestAnswer) + '</p></div>' : '');

  function daysLeft(when) {
    if (!when) return '—';
    const ms = new Date(when).getTime() - Date.now();
    return ms <= 0 ? '0' : String(Math.ceil(ms / 86400000));
  }

  const offerBtn = document.getElementById('offerBtn');
  if (offerBtn) offerBtn.addEventListener('click', function () {
    const defaultStart = new Date(Date.now() + 14 * 86400000);
    openModal({
      title: ui('emp.apd.offerModalTitle', { name: a.name || ui('emp.of.unknownApplicant') }),
      body:
        '<label class="small muted">' + esc(ui('emp.apd.salaryMonthly')) + '</label>' +
        '<input class="input mb-2" id="ofSalary" type="text" inputmode="numeric" min="0" placeholder="' + esc(ui('emp.apd.salaryPh')) + '" />' +
        '<label class="small muted">' + esc(ui('emp.apd.startDateLabel')) + '</label>' +
        '<input class="input mb-2" id="ofStart" type="date" value="' + defaultStart.toISOString().slice(0, 10) + '" />' +
        '<label class="small muted">' + esc(ui('emp.apd.probationLabel')) + '</label>' +
        '<input class="input mb-2" id="ofProbation" type="text" inputmode="numeric" min="0" max="12" value="3" />' +
        '<label class="small muted">' + esc(ui('emp.apd.benefitsLabel')) + '</label>' +
        '<input class="input mb-2" id="ofBenefits" placeholder="' + esc(ui('emp.apd.benefitsPh')) + '" />' +
        '<label class="small muted">' + esc(ui('emp.apd.expiresLabel')) + '</label>' +
        '<input class="input mb-2" id="ofExpires" type="date" value="' + new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) + '" />' +
        '<label class="small muted">' + esc(ui('emp.apd.noteApplicantLabel')) + '</label>' +
        '<textarea class="textarea" id="ofNotes" rows="2"></textarea>',
      footer: '<button class="btn btn-primary" id="ofSend">' + esc(ui('emp.apd.sendOffer')) + '</button>' +
        '<button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
      onMount: function (root, closeFn) {
        root.querySelector('#ofSend').addEventListener('click', async function () {
          const btn = root.querySelector('#ofSend');
          const salary = parseNum(root.querySelector('#ofSalary').value);
          if (!salary || salary <= 0) { toast(ui('emp.apd.needSalary')); root.querySelector('#ofSalary').focus(); return; }
          const expVal = root.querySelector('#ofExpires').value;
          if (expVal && new Date(expVal + 'T23:59:59').getTime() < Date.now()) { toast(ui('emp.apd.errExpiryPast'), 'error'); root.querySelector('#ofExpires').focus(); return; }
          const startVal = root.querySelector('#ofStart').value;
          if (startVal && new Date(startVal + 'T00:00:00').getTime() < Date.now() - 86400000) { toast(ui('emp.apd.errStartPast'), 'error'); root.querySelector('#ofStart').focus(); return; }
          btn.disabled = true;
          try {
            await api('/applications/' + encodeURIComponent(id) + '/offer', {
              method: 'POST',
              body: {
                salary: salary,
                startDate: root.querySelector('#ofStart').value || null,
                probationMonths: parseNum(root.querySelector('#ofProbation').value) || 0,
                benefits: root.querySelector('#ofBenefits').value,
                expiresAt: root.querySelector('#ofExpires').value || null,
                notes: root.querySelector('#ofNotes').value
              }
            });
            closeFn();
            toast(ui('emp.apd.offerSentToast'));
            applicantPage(ctx);
          } catch (err) {
            btn.disabled = false;
            toast(err.message || ui('emp.apd.offerFailToast'));
          }
        });
      }
    });
  });

  const cancelOffer = document.getElementById('cancelOfferBtn');
  if (cancelOffer) cancelOffer.addEventListener('click', async function () {
    const ok = await confirmDialog(ui('emp.of.cancelTitle'), ui('emp.of.cancelBody'), ui('emp.of.cancelOk'));
    if (!ok) return;
    try {
      await api('/offers/' + encodeURIComponent(myOffer.id) + '/cancel', { method: 'POST', body: {} });
      toast(ui('emp.of.cancelledToast'));
      applicantPage(ctx);
    } catch (err) { toast(err.message || ui('emp.of.cancelFailedToast')); }
  });


  async function patch(body, msg) {
    await api('/applications/' + encodeURIComponent(id), { method: 'PATCH', body: body });
    toast(msg);
    applicantPage(ctx);
  }
  document.getElementById('stageSave').addEventListener('click', async function () {
    const btn = document.getElementById('stageSave');
    btn.disabled = true;
    try {
      await patch({ status: document.getElementById('stageSelect').value }, ui('emp.apd.stageToast'));
    } catch (err) {
      btn.disabled = false;
      toast(err.message || ui('emp.apd.stageFailToast'));
    }
  });
  document.getElementById('starBtn').addEventListener('click', function () {
    patch({ starred: !app.starred }, app.starred ? ui('emp.apd.unstarToast') : ui('emp.apd.starToast'));
  });
  document.getElementById('ratingSelect').addEventListener('change', function (e) {
    patch({ rating: Number(e.target.value) }, ui('emp.apd.ratingToast'));
  });
  document.getElementById('notesSave').addEventListener('click', function () {
    patch({ notes: document.getElementById('notesBox').value }, ui('emp.apd.noteToast'));
  });
  document.getElementById('inviteBtn').addEventListener('click', function () {
    const when = new Date(Date.now() + 86400000);
    openModal({
      title: ui('emp.apd.invite'),
      body: '<label class="small muted">' + esc(ui('emp.m.when')) + '</label>' + dtFields('ivWhen', when.toISOString()) +
        '<label class="small muted">' + esc(ui('emp.apd.whereLabel')) + '</label><input class="input mb-2" id="ivWhere" value="' + esc(ui('emp.m.online')) + '" />' +
        '<label class="small muted">' + esc(ui('emp.apd.noteLabel')) + '</label><input class="input" id="ivNote" placeholder="' + esc(ui('emp.apd.optional')) + '" />',
      footer: '<button class="btn btn-primary" id="ivSend">' + esc(ui('emp.apd.sendInvite')) + '</button>' +
        '<button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
      onMount: function (root, closeFn) {
        root.querySelector('#ivSend').addEventListener('click', async function () {
          const btn = root.querySelector('#ivSend');
          const ivIso = dtFieldsValue(root, 'ivWhen');
          if (ivIso && new Date(ivIso).getTime() < Date.now() - 60000) { toast(ui('emp.iv.errPast'), 'error'); return; }
          btn.disabled = true;
          try {
            await api('/applications/' + encodeURIComponent(id) + '/interview', {
              method: 'POST',
              body: {
                when: dtFieldsValue(root, 'ivWhen'),
                place: root.querySelector('#ivWhere').value,
                note: root.querySelector('#ivNote').value
              }
            });
            closeFn();
            toast(ui('emp.apd.inviteToast'));
            applicantPage(ctx);
          } catch (err) {
            btn.disabled = false;
            toast(err.message || ui('emp.apd.inviteFailToast'));
          }
        });
      }
    });
  });
  document.getElementById('printApp').addEventListener('click', function () { window.print(); });
}

// ============================================================
// مقارنة المتقدمين — جدول جانب بعض لـ2–4 متقدمين، مع تظليل
// الأعلى في كل معيار وتفصيل المهارات المتوافقة والناقصة.
// ============================================================
export async function comparePage(ctx) {
  if (!guard()) return;
  const params = new URLSearchParams(location.search);
  const rawIds = (params.get('ids') || '').split(',').filter(Boolean);
  const ids = rawIds.slice(0, 4);
  // أكتر من 4: بنقول إن الباقي اتشال بدل ما يختفي في سكوت
  const trimmed = Math.max(0, rawIds.length - ids.length);

  if (ids.length < 2) {
    main().innerHTML =
      '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('emp.cmp.title')) + '</h1>' +
        '<p class="muted mb-0">' + esc(ui('emp.cmp.sub')) + '</p></div></div>' +
      '<div class="empty"><div class="icon">⚖️</div><h2>' + esc(ui('emp.cmp.needTwo')) + '</h2>' +
        '<p>' + esc(ui('emp.cmp.needTwoBody')) + '</p>' +
        '<a class="btn btn-primary" data-link href="/employer/applicants">' + esc(ui('emp.iv.applicants')) + '</a></div>';
    return;
  }

  let data;
  try {
    data = await api('/employer/compare?ids=' + encodeURIComponent(ids.join(',')));
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.cmp.errTitle')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('emp.cmp.errBody')) + '</p>' +
      '<div class="row" style="justify-content:center"><button class="btn btn-primary" id="cmpRetry" data-retry>' + esc(ui('emp.cmp.retry')) + '</button>' +
      '<a class="btn btn-ghost" data-link href="/employer/applicants">' + esc(ui('emp.cmp.backToApplicants')) + '</a></div></div>';
    const retry = document.getElementById('cmpRetry');
    if (retry) retry.addEventListener('click', function () { retry.disabled = true; comparePage(); });
    return;
  }
  const cands = data.candidates || [];
  if (cands.length < 2) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('emp.cmp.notAvailable')) + '</h2>' +
      '<p>' + esc(ui('emp.cmp.notAvailableBody')) + '</p>' +
      '<a class="btn btn-primary" data-link href="/employer/applicants">' + esc(ui('emp.cmp.backToApplicants')) + '</a></div>';
    return;
  }

  const criteria = data.criteria || ['total', 'skills', 'years', 'education', 'location', 'profile'];
  const label = {
    total: ui('emp.cmp.cTotal'), skills: ui('emp.cmp.cSkills'), years: ui('emp.cmp.cYears'),
    education: ui('emp.cmp.cEducation'), location: ui('emp.cmp.cLocation'), profile: ui('emp.cmp.cProfile')
  };
  // الدرجات بتيجي نقاط (المهارات من 50، الخبرة من 20، الباقي من 10) وكانت بتتعرض كأنها نسب:
  // متقدم عنده 25 من 50 كان مكتوب جنبه 25% وهو في الحقيقة نص المهارات. بنحوّل لنسبة من أعلى درجة.
  const PART_MAX = { total: 100, skills: 50, years: 20, education: 10, location: 10, profile: 10 };
  function valueOf(c, key) {
    const raw = key === 'total'
      ? (c.match ? c.match.total : 0)
      : (c.match && c.match.parts ? (c.match.parts[key] || 0) : 0);
    const max = PART_MAX[key] || 100;
    return Math.round(((Number(raw) || 0) / max) * 100);
  }
  function bestOf(key) {
    let best = -1;
    cands.forEach(function (c) { const v = valueOf(c, key); if (v > best) best = v; });
    return best;
  }
  const bestCand = cands.filter(function (c) { return c.id === data.best; })[0];
  // ليه ده أفضل واحد؟ بنقول أنهي معايير هو الأول فيها بدل شيب من غير تفسير
  const bestStrengths = bestCand ? criteria.filter(function (k) {
    return bestOf(k) > 0 && valueOf(bestCand, k) === bestOf(k);
  }).map(function (k) { return label[k]; }) : [];
  // مقارنة متقدمين على وظيفتين مختلفتين: الدرجات مش على نفس الأساس
  const jobIds = cands.map(function (c) { return c.jobId; }).filter(Boolean);
  const multiJob = jobIds.filter(function (v, i, arr) { return arr.indexOf(v) === i; }).length > 1;

  main().innerHTML =
    '<div class="row-between mb-2" style="gap:10px;flex-wrap:wrap"><div>' +
      '<a class="small muted" data-link href="/employer/applicants">&larr; ' + esc(ui('emp.cmp.allApplicants')) + '</a>' +
      '<h1 class="mb-0">' + esc(ui('emp.cmp.heading', { n: uiPlural('emp.cmp.count', cands.length) })) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('emp.cmp.hintBest')) + ' <strong>' +
        esc(bestCand && bestCand.applicant ? bestCand.applicant.name : '—') + '</strong>' +
        (bestStrengths.length ? ' — ' + esc(ui('emp.cmp.bestWhy', { list: bestStrengths.join('، ') })) : '') + '</p>' +
      (multiJob ? '<p class="small" style="color:var(--danger);margin:6px 0 0">' + esc(ui('emp.cmp.multiJob')) + '</p>' : '') +
      (trimmed ? '<p class="small mt-1">' + esc(uiPlural('emp.cmp.trimmed', trimmed)) + '</p>' : '') +
    '</div><div class="row no-print">' +
      '<button class="btn btn-outline btn-sm" id="copyCompare">' + esc(ui('emp.cmp.copyLink')) + '</button>' +
      '<button class="btn btn-outline btn-sm" id="printCompare">' + esc(ui('emp.cmp.print')) + '</button></div></div>' +

    '<div class="card table-wrap"><table class="table"><thead><tr><th style="min-width:130px">' + esc(ui('emp.cmp.thCriterion')) + '</th>' +
      cands.map(function (c) {
        const a = c.applicant || {};
        return '<th style="min-width:170px">' +
          '<div class="row" style="gap:8px;align-items:center">' + avatar(a) +
          '<a data-link href="/employer/applicants/' + esc(c.id) + '">' + esc(a.name || ui('emp.cmp.applicantFallback')) + '</a></div>' +
          '<div class="small muted">' + esc(a.title || '') + '</div>' +
          (c.job && c.job.title ? '<div class="small muted">' + esc(ui('emp.cmp.forJob', { job: c.job.title })) + '</div>' : '') +
          (c.id === data.best ? '<span class="badge badge-ok">' + esc(ui('emp.cmp.best')) + '</span>' : '') +
          ' <button class="btn btn-ghost btn-sm no-print" data-drop="' + esc(c.id) + '" title="' + esc(ui('emp.cmp.dropTitle')) + '">' + esc(ui('emp.cmp.drop')) + '</button></th>';
      }).join('') + '</tr></thead><tbody>' +

      criteria.map(function (key) {
        const best = bestOf(key);
        return '<tr><td class="small muted">' + esc(label[key] || key) + '</td>' +
          cands.map(function (c) {
            const v = valueOf(c, key);
            const isBest = v === best && best > 0;
            return '<td>' + (isBest ? '<strong style="color:var(--brand)">' : '') + v + '%' + (isBest ? '</strong>' : '') + '</td>';
          }).join('') + '</tr>';
      }).join('') +

      '<tr><td class="small muted">' + esc(ui('emp.cmp.rowStage')) + '</td>' + cands.map(function (c) {
        return '<td>' + badge(c.status) + '</td>';
      }).join('') + '</tr>' +

      '<tr><td class="small muted">' + esc(ui('emp.cmp.rowMatched')) + '</td>' + cands.map(function (c) {
        const ms = (c.match && c.match.matchedSkills) || [];
        return '<td class="small">' + (ms.length ? ms.map(function (x) { return '<span class="chip chip-ok">' + esc(x) + '</span>'; }).join(' ') : '<span class="muted">—</span>') + '</td>';
      }).join('') + '</tr>' +

      '<tr><td class="small muted">' + esc(ui('emp.cmp.rowMissing')) + '</td>' + cands.map(function (c) {
        const ms = (c.match && c.match.missingSkills) || [];
        return '<td class="small">' + (ms.length ? ms.map(function (x) { return '<span class="chip">' + esc(x) + '</span>'; }).join(' ') : '<span class="muted">—</span>') + '</td>';
      }).join('') + '</tr>' +

      '<tr><td class="small muted">' + esc(ui('emp.cmp.rowYears')) + '</td>' + cands.map(function (c) {
        const a = c.applicant || {};
        return '<td>' + esc(a.years ? uiPlural('emp.cmp.yearsUnit', a.years) : ui('emp.cmp.noYears')) + '</td>';
      }).join('') + '</tr>' +

      '<tr><td class="small muted">' + esc(ui('emp.cmp.rowCity')) + '</td>' + cands.map(function (c) {
        return '<td class="small">' + esc((c.applicant || {}).city || '—') + '</td>';
      }).join('') + '</tr>' +

      '<tr><td class="small muted">' + esc(ui('emp.cmp.rowAction')) + '</td>' + cands.map(function (c) {
        return '<td><a class="btn btn-outline btn-sm" data-link href="/employer/applicants/' + esc(c.id) + '">' + esc(ui('emp.cmp.openFile')) + '</a></td>';
      }).join('') + '</tr>' +
    '</tbody></table></div>' +
    '<p class="small muted mt-2">' + esc(ui('emp.cmp.scaleNote')) + '</p>';

  // شيل متقدم من المقارنة من غير ما ترجع لصفحة المتقدمين وتختار من الأول
  main().querySelectorAll('[data-drop]').forEach(function (b) {
    b.addEventListener('click', function () {
      const id = b.getAttribute('data-drop');
      const next = ids.filter(function (x) { return x !== id; });
      const url = '/employer/compare' + (next.length ? '?ids=' + next.join(',') : '');
      try { history.replaceState({}, '', url); } catch (e) { /* متصفح قديم */ }
      comparePage();
      // دوسة غلط على «شيل» كانت بتضيّع المتقدم من المقارنة على طول — «تراجع» بيرجّعه بترتيبه
      toast(ui('emp.cmp.removed'), 'success', {
        action: ui('common.undo'),
        onAction: function () {
          try { history.replaceState({}, '', '/employer/compare?ids=' + ids.join(',')); } catch (e) { /* متصفح قديم */ }
          comparePage();
        }
      });
    });
  });

  document.getElementById('printCompare').addEventListener('click', function () { window.print(); });
  document.getElementById('copyCompare').addEventListener('click', async function () {
    const url = location.origin + '/employer/compare?ids=' + cands.map(function (c) { return c.id; }).join(',');
    try {
      await navigator.clipboard.writeText(url);
      toast(ui('emp.cmp.copyToast'), 'success');
    } catch (e) {
      // المتصفح رفض الحافظة: مربع فيه اللينك محدد بدل ما نرميه في توست
      openModal({
        title: ui('emp.cmp.copyTitle'),
        body: '<p class="small muted">' + esc(ui('emp.cmp.copyBody')) + '</p>' +
          '<input class="input" id="cmpLinkBox" readonly value="' + esc(url) + '" dir="ltr" />',
        footer: '<button class="btn btn-primary btn-sm" data-close>' + esc(ui('common.close')) + '</button>',
        onMount: function (root) {
          const box = root.querySelector('#cmpLinkBox');
          if (box) { box.focus(); box.select(); }
        }
      });
    }
  });
}
