// ============================================================
// pages-public.js — صفحات الزوار: الرئيسية، الوظائف، تفاصيل
// الوظيفة، الشركات، إزاي بيشتغل، الدخول والتسجيل.
// ============================================================

import {
  state, api, esc, icon, avatar, jobLogo, badge, fmtDate, fmtRelative,
  fmtSalary, fmtMoney, LABELS, toast, openModal, navigate, el, loading, formData, arPhrase, arNoun, skillLabel, fmtNum, parseNum, dlFileName
} from './core.js';
import { t, tPlural, noun, getLang } from './i18n-keys.js';

const main = function () { return document.getElementById('main'); };

// صيغة عدد النجوم: «1 نجمة» / «2 نجمتين» / «5 نجوم»
function starLabel(n) {
  return n === 1 ? '1 ' + noun('rating.stars', 'one')
    : n === 2 ? '2 ' + noun('rating.stars', 'two')
    : tPlural('rating.stars', n);
}

// سطر الميتا في كارت الوظيفة: الشركة · المدينة · الطريقة · النوع
// من غير تكرار: لما مدينة الشركة نفسها «عن بعد»، الطريقة ما تتكتبش تاني
function jobMeta(j) {
  const parts = [
    j.company ? j.company.name : '',
    j.city,
    LABELS.mode[j.workMode] || j.workMode,
    LABELS.type[j.type] || j.type
  ].filter(function (x) { return x && String(x).trim(); });
  const seen = {};
  const uniq = parts.filter(function (x) {
    const k = String(x).trim();
    if (seen[k]) return false;
    seen[k] = 1;
    return true;
  });
  return uniq.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('<span>·</span>');
}

function jobCard(j, opts) {
  const o = opts || {};
  return '<a class="job-card card-hover" href="/jobs/' + esc(j.id) + '" data-link>' +
    '<div class="top">' + jobLogo(j.company) +
      '<div style="flex:1;min-width:0">' +
        '<div class="job-title">' + esc(j.title) + '</div>' +
        '<div class="job-meta">' + jobMeta(j) + '</div>' +
      '</div>' +
      (j.featured ? '<span class="chip chip-accent">' + esc(t('pub.card.featured')) + '</span>' : '') +
    '</div>' +
    '<div class="job-tags">' + (j.skills || []).slice(0, 5).map(function (s) { return skillLabel(s); }).map(function (s) {
      return '<span class="chip">' + esc(s) + '</span>';
    }).join('') + '</div>' +
    '<div class="job-foot">' +
      '<span class="salary">' + esc(fmtSalary(j.salaryMin, j.salaryMax)) + '</span>' +
      '<span class="row" style="gap:8px">' +
        '<span class="muted small">' + esc(fmtRelative(j.createdAt)) + ' · ' + arPhrase(j.applicants || 0, t('pub.card.applicant1'), t('pub.card.applicant2'), t('pub.card.applicantMany')) + '</span>' +
        (o.compare ? '<span class="chip chip-click" data-compare="' + esc(j.id) + '">' + esc(t('pub.card.compare')) + '</span>' : '') +
      '</span>' +
    '</div>' +
  '</a>';
}

// كارت الوظيفة المشابهة: بيقول ليه هي مشابهة وكام توافقها معاك
function similarCard(j) {
  return '<a class="job-card card-hover" href="/jobs/' + esc(j.id) + '" data-link>' +
    '<div class="top">' + jobLogo(j.company) +
      '<div style="flex:1;min-width:0">' +
        '<div class="job-title">' + esc(j.title) + '</div>' +
        '<div class="job-meta">' +
          '<span>' + esc(j.company ? j.company.name : '') + '</span>' +
          '<span>·</span><span>' + esc(j.city) + '</span>' +
          '<span>·</span><span>' + esc(LABELS.mode[j.workMode] || j.workMode) + '</span>' +
        '</div>' +
      '</div>' +
      (typeof j.matchScore === 'number' ? '<span class="chip chip-brand">' + esc(t('pub.card.match', { n: fmtNum(j.matchScore) })) + '</span>' : '') +
    '</div>' +
    ((j.reasons && j.reasons.length) ? '<div class="chips">' + j.reasons.map(function (r) {
      return '<span class="chip chip-info">' + esc(r) + '</span>';
    }).join('') + '</div>' : '') +
    '<div class="job-foot">' +
      '<span class="salary">' + esc(fmtSalary(j.salaryMin, j.salaryMax)) + '</span>' +
      '<span class="muted small">' + esc(fmtRelative(j.createdAt)) + ' · ' + arPhrase(j.applicants || 0, t('pub.card.applicant1'), t('pub.card.applicant2'), t('pub.card.applicantMany')) + '</span>' +
    '</div>' +
  '</a>';
}

// ---------- الرئيسية ----------

export async function homePage() {
  const [stats, meta, featured, latest] = await Promise.all([
    api('/stats'), api('/jobs/meta'),
    api('/jobs?featured=1&limit=6'), api('/jobs?limit=5&sort=newest')
  ]);

  main().innerHTML =
    '<section class="hero">' +
      '<h1>' + esc(t('pub.home.title')) + '</h1>' +
      '<p>' + esc(t('pub.home.lead')) + '</p>' +
      '<form class="hero-search" id="heroSearch">' +
        '<div class="search-input" style="flex:2;min-width:200px">' +
          '<span class="icon">' + icon('search') + '</span>' +
          '<input class="input" name="q" placeholder="' + esc(t('pub.home.searchPh')) + '" aria-label="' + esc(t('pub.home.searchAria')) + '" />' +
        '</div>' +
        '<select class="select" name="city" style="flex:1;min-width:140px" aria-label="' + esc(t('pub.home.cityAria')) + '">' +
          '<option value="">' + esc(t('pub.home.allCities')) + '</option>' +
          meta.cities.map(function (c) { return '<option value="' + esc(c.value) + '">' + esc(c.value) + '</option>'; }).join('') +
        '</select>' +
        '<button class="btn btn-primary btn-lg" type="submit">' + esc(t('pub.home.searchBtn')) + '</button>' +
      '</form>' +
      '<div class="hero-stats">' +
        '<div><strong>' + fmtNum(stats.jobs) + '</strong><span>' + esc(arNoun(stats.jobs, t('pub.home.statJobsOne'), t('pub.home.statJobsTwo'), t('pub.home.statJobsMany'))) + '</span></div>' +
        '<div><strong>' + fmtNum(stats.companies) + '</strong><span>' + esc(arNoun(stats.companies, t('pub.home.statCoOne'), t('pub.home.statCoTwo'), t('pub.home.statCoMany'))) + '</span></div>' +
        '<div><strong>' + fmtNum(stats.applications) + '</strong><span>' + esc(arNoun(stats.applications, t('pub.home.statApOne'), t('pub.home.statApTwo'), t('pub.home.statApMany'))) + '</span></div>' +
        '<div><strong>' + fmtNum(stats.hired) + '</strong><span>' + esc(t('pub.home.statHired')) + '</span></div>' +
      '</div>' +
    '</section>' +

    '<section class="section">' +
      '<div class="section-head"><h2>' + esc(t('pub.home.deptsTitle')) + '</h2>' +
        '<a href="/jobs" data-link class="small">' + esc(t('pub.home.seeAllJobs')) + ' ' + icon('arrow', 15) + '</a></div>' +
      '<div class="cat-grid">' +
        meta.depts.slice(0, 8).map(function (d) {
          return '<a class="cat" href="/jobs?dept=' + encodeURIComponent(d.value) + '" data-link>' +
            '<strong>' + esc(LABELS.dept[d.value] || d.value) + '</strong>' +
            '<span>' + esc(arPhrase(d.count, t('pub.co.jobOne'), t('pub.co.jobTwo'), t('pub.co.jobMany'))) + '</span></a>';
        }).join('') +
      '</div>' +
    '</section>' +

    '<section class="section">' +
      '<div class="section-head"><h2>' + esc(t('pub.home.featuredTitle')) + '</h2>' +
        '<a href="/jobs?featured=1" data-link class="small">' + esc(t('pub.home.allFeatured')) + ' ' + icon('arrow', 15) + '</a></div>' +
      '<div class="stack">' + featured.jobs.map(jobCard).join('') + '</div>' +
    '</section>' +

    '<section class="section">' +
      '<div class="section-head"><h2>' + esc(t('pub.home.latestTitle')) + '</h2></div>' +
      '<div class="stack">' + latest.jobs.map(jobCard).join('') + '</div>' +
    '</section>' +

    '<section class="section">' +
      '<div class="section-head"><h2>' + esc(t('pub.home.howTitle')) + '</h2></div>' +
      '<div class="steps">' +
        '<div class="step"><div class="num">' + fmtNum(1) + '</div><h3>' + esc(t('pub.home.step1Title')) + '</h3>' +
          '<p class="muted">' + esc(t('pub.home.step1Body')) + '</p></div>' +
        '<div class="step"><div class="num">' + fmtNum(2) + '</div><h3>' + esc(t('pub.home.step2Title')) + '</h3>' +
          '<p class="muted">' + esc(t('pub.home.step2Body')) + '</p></div>' +
        '<div class="step"><div class="num">' + fmtNum(3) + '</div><h3>' + esc(t('pub.home.step3Title')) + '</h3>' +
          '<p class="muted">' + esc(t('pub.home.step3Body')) + '</p></div>' +
      '</div>' +
    '</section>' +

    '<section class="section">' +
      '<div class="cta-band">' +
        '<div><h2 class="mb-1">' + esc(t('pub.home.ctaTitle')) + '</h2>' +
          '<p class="muted mb-0">' + esc(t('pub.home.ctaBody')) + '</p></div>' +
        '<div class="row"><a class="btn btn-outline" href="/register" data-link>' + esc(t('pub.home.ctaEmployer')) + '</a>' +
        '<a class="btn btn-primary" href="/employer/jobs/new" data-link>' + esc(t('pub.home.ctaPost')) + '</a></div>' +
      '</div>' +
    '</section>';

  document.getElementById('heroSearch').addEventListener('submit', function (e) {
    e.preventDefault();
    const data = formData(e.target);
    const params = new URLSearchParams();
    if (data.q) params.set('q', data.q);
    if (data.city) params.set('city', data.city);
    navigate('/jobs' + (params.toString() ? '?' + params.toString() : ''));
  });
}

// ---------- الوظائف ----------

const FILTER_KEYS = ['q', 'city', 'type', 'mode', 'seniority', 'dept', 'skill', 'company', 'minSalary',
  'sort', 'page', 'featured', 'verified', 'postedDays', 'lat', 'lng', 'maxKm'];

function readFilters() {
  const params = new URLSearchParams(location.search);
  const f = {};
  FILTER_KEYS.forEach(function (k) { f[k] = params.get(k) || ''; });
  if (!f.sort) f.sort = 'newest';
  if (!f.page) f.page = '1';
  return f;
}

function writeFilters(f) {
  const params = new URLSearchParams();
  Object.keys(f).forEach(function (k) {
    if (f[k] && !(k === 'sort' && f[k] === 'newest') && !(k === 'page' && f[k] === '1')) params.set(k, f[k]);
  });
  const qs = params.toString();
  history.replaceState({}, '', '/jobs' + (qs ? '?' + qs : ''));
}

export async function jobsPage() {
  const filters = readFilters();
  const [meta] = await Promise.all([api('/jobs/meta')]);

  main().innerHTML =
    '<div class="row-between mb-2">' +
      '<div><h1 class="mb-0">' + esc(t('pub.jobs.title')) + '</h1><p class="muted mb-0" id="resultCount">' + esc(t('pub.jobs.loading')) + '</p></div>' +
      '<div class="row">' +
        '<button class="btn btn-outline btn-sm" id="compareBar">' + esc(t('pub.jobs.compareCount', { n: fmtNum(0) })) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="bulkApplyBtn">' + esc(t('pub.jobs.bulkApply')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="saveSearchBtn">' + icon('bookmark', 15) + ' ' + esc(t('pub.jobs.saveSearch')) + '</button>' +
      '</div>' +
    '</div>' +
    '<button class="btn btn-outline btn-block filters-toggle" id="filtersToggle">' +
      icon('filter', 15) + ' ' + esc(t('pub.jobs.filtersToggle')) + '</button>' +
    '<div class="jobs-layout">' +
      '<aside class="filters collapsed" id="filtersAside">' +
        '<div class="card">' +
          '<div class="search-input mb-1">' +
            '<span class="icon">' + icon('search') + '</span>' +
            '<input class="input" id="qInput" list="qSuggest" placeholder="' + esc(t('pub.jobs.searchPh')) + '" value="' + esc(filters.q) + '" />' +
            '<datalist id="qSuggest"></datalist>' +
          '</div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fCity')) + '</h4><div class="filter-list" data-filter="city">' +
            '<label><input type="radio" name="city" value="" ' + (filters.city ? '' : 'checked') + ' /> ' + esc(t('pub.jobs.allCities')) + '<span class="count">' + fmtNum((meta.total || 0)) + '</span></label>' +
            meta.cities.map(function (c) {
              return '<label><input type="radio" name="city" value="' + esc(c.value) + '" ' + (filters.city === c.value ? 'checked' : '') + ' /> ' + esc(c.value) + '<span class="count">' + fmtNum(c.count) + '</span></label>';
            }).join('') +
          '</div></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fMode')) + '</h4><div class="filter-list" data-filter="mode">' +
            '<label><input type="radio" name="mode" value="" ' + (filters.mode ? '' : 'checked') + ' /> ' + esc(t('pub.jobs.all')) + '<span class="count">' + fmtNum((meta.total || 0)) + '</span></label>' +
            meta.modes.map(function (c) {
              return '<label><input type="radio" name="mode" value="' + esc(c.value) + '" ' + (filters.mode === c.value ? 'checked' : '') + ' /> ' + esc(LABELS.mode[c.value] || c.value) + '<span class="count">' + fmtNum(c.count) + '</span></label>';
            }).join('') +
          '</div></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fType')) + '</h4><div class="filter-list" data-filter="type">' +
            '<label><input type="radio" name="type" value="" ' + (filters.type ? '' : 'checked') + ' /> ' + esc(t('pub.jobs.all')) + '<span class="count">' + fmtNum((meta.total || 0)) + '</span></label>' +
            meta.types.map(function (c) {
              return '<label><input type="radio" name="type" value="' + esc(c.value) + '" ' + (filters.type === c.value ? 'checked' : '') + ' /> ' + esc(LABELS.type[c.value] || c.value) + '<span class="count">' + fmtNum(c.count) + '</span></label>';
            }).join('') +
          '</div></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fSeniority')) + '</h4><div class="filter-list" data-filter="seniority">' +
            '<label><input type="radio" name="seniority" value="" ' + (filters.seniority ? '' : 'checked') + ' /> ' + esc(t('pub.jobs.all')) + '</label>' +
            meta.seniorities.map(function (c) {
              return '<label><input type="radio" name="seniority" value="' + esc(c.value) + '" ' + (filters.seniority === c.value ? 'checked' : '') + ' /> ' + esc(LABELS.seniority[c.value] || c.value) + '<span class="count">' + fmtNum(c.count) + '</span></label>';
            }).join('') +
          '</div></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fMinSalary')) + '</h4>' +
            '<input class="input" type="text" inputmode="numeric" id="minSalary" placeholder="' + esc(t('pub.jobs.minSalaryPh')) + '" value="' + esc(fmtNum(filters.minSalary || '')) + '" />' +
          '</div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fPosted')) + '</h4>' +
            '<select class="select" id="postedDays">' +
              '<option value="">' + esc(t('pub.jobs.anyTime')) + '</option>' +
              '<option value="1" ' + (filters.postedDays === '1' ? 'selected' : '') + '>' + esc(t('pub.jobs.last24')) + '</option>' +
              '<option value="7" ' + (filters.postedDays === '7' ? 'selected' : '') + '>' + esc(t('pub.jobs.lastWeek')) + '</option>' +
              '<option value="30" ' + (filters.postedDays === '30' ? 'selected' : '') + '>' + esc(t('pub.jobs.lastMonth')) + '</option>' +
            '</select></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fVerified')) + '</h4>' +
            '<label class="check"><input type="checkbox" id="verifiedOnly" ' + (filters.verified === '1' ? 'checked' : '') + ' /> ' + esc(t('pub.jobs.verifiedOnly')) + '</label></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fDistance')) + '</h4>' +
            '<div class="row"><input class="input" type="text" inputmode="numeric" id="maxKm" placeholder="' + esc(t('pub.jobs.kmPh')) + '" style="max-width:90px" value="' + esc(filters.maxKm || '') + '" />' +
            '<button class="btn btn-outline btn-sm" id="geoBtn">' + esc(t('pub.jobs.geoBtn')) + '</button></div>' +
            '<div class="hint" id="geoHint">' + esc(filters.lat ? t('pub.jobs.geoOn') : t('pub.jobs.geoHint')) + '</div></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fCompany')) + '</h4>' +
            '<select class="select" id="companyFilter"><option value="">' + esc(t('pub.jobs.allCompanies')) + '</option>' +
              meta.companies.map(function (c) {
                return '<option value="' + esc(c.id) + '" ' + (filters.company === c.id ? 'selected' : '') + '>' + esc(c.name) + ' (' + fmtNum(c.count) + ')</option>';
              }).join('') +
            '</select></div>' +
          '<div class="filter-group"><h4>' + esc(t('pub.jobs.fSkill')) + '</h4><div class="row">' +
            meta.skills.slice(0, 12).map(function (sk) {
              return '<span class="chip chip-click ' + (filters.skill === sk.value ? 'chip-brand' : '') + '" data-skill-chip="' + esc(sk.value) + '">' +
                esc(sk.value) + '</span>';
            }).join('') +
          '</div></div>' +
          // الزرار بيظهر بس لما يكون فيه فلتر شغال: بمفيش فلاتر الكليك عليه بيعيد نفس الصفحة
          (FILTER_KEYS.some(function (k) { return k !== 'sort' && k !== 'page' && filters[k]; })
            ? '<button class="btn btn-ghost btn-sm btn-block" id="clearFilters">' + esc(t('pub.jobs.clearFilters')) + '</button>'
            : '') +
        '</div>' +
      '</aside>' +
      '<div>' +
        '<div class="list-toolbar">' +
          '<select class="select" id="sortSelect" style="max-width:200px" aria-label="' + esc(t('pub.jobs.sortLabel')) + '">' +
            ['newest', 'salary', 'deadline', 'oldest', 'relevance'].map(function (k) {
              return '<option value="' + k + '" ' + (filters.sort === k ? 'selected' : '') + '>' + esc(t('pub.jobs.sort_' + k)) + '</option>';
            }).join('') +
          '</select>' +
          '<div id="activeChips" class="row"></div>' +
        '</div>' +
        '<div id="jobList">' + loading(t('pub.jobs.loadingList')) + '</div>' +
        '<div class="pagination" id="pagination"></div>' +
      '</div>' +
    '</div>';

  async function load() {
    writeFilters(filters);
    const params = new URLSearchParams();
    Object.keys(filters).forEach(function (k) {
      if (!filters[k]) return;
      const v = k === 'minSalary' ? parseNum(filters[k]) : filters[k];
      if (k === 'minSalary' && !(isFinite(v) && v > 0)) return;
      params.set(k, String(v));
    });
    params.set('limit', '8');
    let data;
    try {
      data = await api('/jobs?' + params.toString());
    } catch (err) {
      // قبل كده: فشل الطلب = القائمة تفضل «بيحمّل…» للأبد من غير أي رسالة
      document.getElementById('resultCount').textContent = err.message;
      document.getElementById('jobList').innerHTML =
        '<div class="empty"><div class="icon">⚠️</div><h3>' + esc(t('pub.jobs.loadFailTitle')) + '</h3>' +
        '<p>' + esc(t('pub.jobs.loadFailBody')) + '</p>' +
        '<button class="btn btn-outline btn-sm" id="retryJobs">' + esc(t('pub.jobs.retry')) + '</button></div>';
      const rb = document.getElementById('retryJobs');
      if (rb) rb.addEventListener('click', function () { document.getElementById('resultCount').textContent = t('pub.jobs.loading'); load(); });
      document.getElementById('pagination').innerHTML = '';
      return;
    }
    document.getElementById('resultCount').textContent = tPlural('pub.jobs.resultCount', data.total);
    const list = document.getElementById('jobList');
    list.innerHTML = data.jobs.length
      ? data.jobs.map(function (j) {
          return jobCard(j, { compare: true });
        }).join('')
      : '<div class="empty"><div class="icon">🔍</div><h3>' + esc(t('pub.jobs.emptyTitle')) + '</h3><p>' + esc(t('pub.jobs.emptyBody')) + '</p></div>';

    // أزرار الصفحات
    const pg = document.getElementById('pagination');
    if (data.pages > 1) {
      let html = '<button class="page-btn" data-page="' + (data.page - 1) + '" ' + (data.page === 1 ? 'disabled' : '') + '>' + esc(t('pub.jobs.prev')) + '</button>';
      for (let i = 1; i <= data.pages; i++) {
        html += '<button class="page-btn ' + (i === data.page ? 'active' : '') + '" data-page="' + i + '">' + fmtNum(i) + '</button>';
      }
      html += '<button class="page-btn" data-page="' + (data.page + 1) + '" ' + (data.page === data.pages ? 'disabled' : '') + '>' + esc(t('pub.jobs.next')) + '</button>';
      pg.innerHTML = html;
      pg.querySelectorAll('[data-page]').forEach(function (b) {
        b.addEventListener('click', function () {
          filters.page = b.getAttribute('data-page');
          load();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });
    } else pg.innerHTML = '';

    document.querySelectorAll('[data-compare]').forEach(function (chip) {
      // التحديد محفوظ في compareIds — لازم يبان على الكارت بعد أي إعادة رسم
      if (compareIds.indexOf(chip.getAttribute('data-compare')) !== -1) chip.classList.add('chip-brand');
      chip.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const id = chip.getAttribute('data-compare');
        const i = compareIds.indexOf(id);
        if (i === -1) { compareIds.push(id); chip.classList.add('chip-brand'); }
        else { compareIds.splice(i, 1); chip.classList.remove('chip-brand'); }
        refreshCompare();
      });
    });

    // شرائح الفلاتر النشطة
    const chips = document.getElementById('activeChips');
    const active = Object.keys(filters).filter(function (k) {
      return filters[k] && ['sort', 'page', 'lat', 'lng'].indexOf(k) === -1;
    });
    chips.innerHTML = active.map(function (k) {
      const label = k === 'q' ? t('pub.jobs.chipSearch', { v: filters[k] })
        : k === 'maxKm' ? t('pub.jobs.chipDistance', { n: filters[k] })
        : k === 'postedDays' ? t('pub.jobs.chipPosted', { n: tPlural('pub.jobs.dayUnit', Number(filters[k])) })
        : k === 'minSalary' ? t('pub.jobs.chipSalary', { n: fmtNum(parseNum(filters[k])) })
        : (LABELS[k] && LABELS[k][filters[k]]) || filters[k];
      return '<span class="chip chip-brand">' + esc(label) + '<span class="x" data-clear="' + k + '">×</span></span>';
    }).join('');
    chips.querySelectorAll('[data-clear]').forEach(function (x) {
      x.addEventListener('click', function () {
        const key = x.getAttribute('data-clear');
        filters[key] = '';
        // المسافة والموقع مرتبطين: شيل المسافة مع الموقع
        if (key === 'maxKm') { filters.lat = ''; filters.lng = ''; }
        filters.page = '1';
        // لازم نكتب الفلاتر في الـURL قبل إعادة الرسم، وإلا الصفحة تقرا القديم وترجّع نفس الفلتر
        writeFilters(filters);
        jobsPage();
      });
    });
  }

  document.querySelectorAll('.filter-list input[type=radio]').forEach(function (input) {
    input.addEventListener('change', function () {
      filters[input.name] = input.value;
      filters.page = '1';
      load();
    });
  });
  document.getElementById('qInput').addEventListener('input', function (e) {
    clearTimeout(window.__qTimer);
    window.__qTimer = setTimeout(function () {
      filters.q = e.target.value;
      filters.page = '1';
      load();
    }, 350);
  });
  document.getElementById('minSalary').addEventListener('change', function (e) {
    const v = parseNum(e.target.value);
    filters.minSalary = isFinite(v) && v > 0 ? String(v) : '';
    e.target.value = filters.minSalary ? fmtNum(filters.minSalary) : '';
    filters.page = '1';
    load();
  });
  document.getElementById('sortSelect').addEventListener('change', function (e) {
    filters.sort = e.target.value;
    load();
  });
  document.getElementById('postedDays').addEventListener('change', function (e) {
    filters.postedDays = e.target.value;
    filters.page = '1';
    load();
  });
  document.getElementById('verifiedOnly').addEventListener('change', function (e) {
    filters.verified = e.target.checked ? '1' : '';
    filters.page = '1';
    load();
  });
  document.getElementById('geoBtn').addEventListener('click', function () {
    if (!navigator.geolocation) return toast(t('pub.jobs.geoUnsupported'), 'error');
    navigator.geolocation.getCurrentPosition(function (pos) {
      filters.lat = pos.coords.latitude.toFixed(4);
      filters.lng = pos.coords.longitude.toFixed(4);
      if (!filters.maxKm) filters.maxKm = '30';
      document.getElementById('maxKm').value = filters.maxKm;
      document.getElementById('geoHint').textContent = t('pub.jobs.geoOn');
      load();
    }, function () { toast(t('pub.jobs.geoFailed'), 'error'); });
  });
  document.getElementById('maxKm').addEventListener('change', function (e) {
    const km = parseNum(e.target.value);
    filters.maxKm = isFinite(km) && km > 0 ? String(km) : '';
    // المسافة محتاجة موقع الأول — قبل كده كان بيكتب رقم ومفيش أي حاجة بتحصل
    if (!filters.lat) {
      if (filters.maxKm) toast(t('pub.jobs.needGeoFirst'), 'error');
      return;
    }
    filters.page = '1';
    load();
  });

  let compareIds = [];
  const compareBtn = document.getElementById('compareBar');
  function refreshCompare() {
    compareBtn.textContent = t('pub.jobs.compareCount', { n: fmtNum(compareIds.length) });
  }
  compareBtn.addEventListener('click', function () {
    if (compareIds.length < 2) return toast(t('pub.jobs.needTwo'), 'error');
    navigate('/compare?ids=' + compareIds.join(','));
  });
  document.getElementById('bulkApplyBtn').addEventListener('click', function () {
    if (!state.user) return navigate('/login?next=/jobs');
    if (!compareIds.length) return toast(t('pub.jobs.needOne'), 'error');
    openModal({
      title: t('pub.jobs.bulkTitle', { n: tPlural('pub.jobs.jobUnit', compareIds.length) }),
      body: '<p class="small muted">' + esc(t('pub.jobs.bulkBody')) + '</p>' +
        '<div class="field"><label>' + esc(t('pub.jobs.bulkCoverLabel')) + '</label><textarea class="textarea" id="bulkCover" rows="4"></textarea></div>',
      footer: '<button class="btn btn-primary" id="bulkSend">' + esc(t('pub.jobs.bulkSend')) + '</button><button class="btn btn-ghost" data-close>' + esc(t('common.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#bulkSend').addEventListener('click', async function () {
          try {
            const res = await api('/applications/bulk-apply', {
              method: 'POST',
              body: { jobIds: compareIds.slice(), coverLetter: root.querySelector('#bulkCover').value, source: 'bulk' }
            });
            close();
            toast(t('pub.jobs.bulkSent', { n: tPlural('pub.jobs.appUnit', res.created), skipped: res.skipped ? t('pub.jobs.bulkSkipped', { n: '\u2066' + res.skipped + '\u2069' }) : '' }), 'success');
            compareIds = [];
            refreshCompare();
            navigate('/me/applications');
          } catch (e) { toast(e.message, 'error'); }
        });
      }
    });
  });

  const fToggle = document.getElementById('filtersToggle');
  fToggle.addEventListener('click', function () {
    const aside = document.getElementById('filtersAside');
    aside.classList.toggle('collapsed');
    fToggle.textContent = aside.classList.contains('collapsed') ? t('pub.jobs.showFilters') : t('pub.jobs.hideFilters');
  });
  document.getElementById('companyFilter').addEventListener('change', function (e) {
    filters.company = e.target.value;
    filters.page = '1';
    load();
  });
  document.querySelectorAll('[data-skill-chip]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      const v = chip.getAttribute('data-skill-chip');
      filters.skill = filters.skill === v ? '' : v;
      filters.page = '1';
      load();
      document.querySelectorAll('[data-skill-chip]').forEach(function (c) {
        c.classList.toggle('chip-brand', c.getAttribute('data-skill-chip') === filters.skill);
      });
    });
  });
  const suggestBox = document.getElementById('qSuggest');
  document.getElementById('qInput').addEventListener('input', function (e) {
    const term = e.target.value.trim();
    if (term.length < 2) return;
    fetch('/api/jobs/suggest?q=' + encodeURIComponent(term))
      .then(function (r) { return r.json(); })
      .then(function (data) {
        suggestBox.innerHTML = data.suggestions.map(function (sug) {
          return '<option value="' + esc(sug.value) + '"></option>';
        }).join('');
      })
      .catch(function () {});
  });
  const clearAllBtn = document.getElementById('clearFilters');
  if (clearAllBtn) clearAllBtn.addEventListener('click', function () {
    const empty = {};
    FILTER_KEYS.forEach(function (k) { empty[k] = ''; });
    empty.sort = 'newest';
    empty.page = '1';
    writeFilters(empty);
    jobsPage();
  });
  document.getElementById('saveSearchBtn').addEventListener('click', function () {
    if (!state.user) return navigate('/login?next=/jobs');
    openModal({
      title: t('pub.jobs.saveSearchTitle'),
      body: '<div class="field"><label>' + esc(t('pub.jobs.searchName')) + '</label><input class="input" id="ssName" value="' +
        esc((filters.q || t('pub.jobs.allJobsFallback')) + (filters.city ? ' ' + t('pub.jobs.inCity', { city: filters.city }) : '')) + '" /></div>' +
        '<label class="check"><input type="checkbox" id="ssAlerts" checked /> ' + esc(t('pub.jobs.alertNewJobs')) + '</label>' +
        '<div class="error-text" id="ssErr" hidden></div>',
      footer: '<button class="btn btn-primary" id="ssSave">' + esc(t('pub.jobs.saveBtn')) + '</button><button class="btn btn-ghost" data-close>' + esc(t('common.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#ssSave').addEventListener('click', async function () {
          const btn = root.querySelector('#ssSave');
          const errBox = root.querySelector('#ssErr');
          if (btn.disabled) return; // دبل كليك كان بيعمل بحثين محفوظين بنفس الاسم
          btn.disabled = true;
          if (errBox) { errBox.hidden = true; errBox.textContent = ''; }
          try {
            await api('/saved-searches', {
              method: 'POST',
              body: {
                name: root.querySelector('#ssName').value,
                query: { q: filters.q, city: filters.city, type: filters.type, mode: filters.mode, dept: filters.dept, skill: filters.skill },
                alerts: root.querySelector('#ssAlerts').checked
              }
            });
          } catch (err) {
            // قبل كده: فشل الحفظ كان بيبلع الخطأ والنافذة تفضل مفتوحة من غير أي كلمة
            const m = String((err && err.message) || '');
            if (errBox) {
              errBox.textContent = /[\u0600-\u06FF]/.test(m) ? m : t('pub.jobs.searchSaveFail');
              errBox.hidden = false;
            } else {
              toast(t('pub.jobs.searchSaveFail'), 'error');
            }
            btn.disabled = false;
            return;
          }
          close();
          toast(t('pub.jobs.searchSaved'), 'success');
        });
      }
    });
  });

  await load();
// توصيات مخصصة (بند 490)
  if (state.user && state.user.role === 'seeker') {
    api('/me/recommended-jobs').then(function (res) {
      if (!res.jobs || !res.jobs.length) return;
      main().insertAdjacentHTML('afterbegin',
        '<div class="card mb-2" style="background:var(--surface-2)"><div class="row-between mb-1">' +
          '<strong>' + esc(t('pub.jobs.suggested')) + '</strong><span class="muted small">' + esc(t('pub.jobs.suggestedHint')) + '</span></div>' +
          '<div class="stack">' + res.jobs.slice(0, 3).map(function (j) {
            return '<a class="job-card" href="/jobs/' + esc(j.id) + '" data-link>' +
              '<div class="top"><div style="flex:1;min-width:0">' +
                '<div class="job-title">' + esc(j.title) + '</div>' +
                '<div class="job-meta"><span>' + esc(j.company ? j.company.name : '') + '</span><span>·</span><span>' + esc(j.city) + '</span>' +
                '<span>·</span><span>' + esc(LABELS.mode[j.workMode] || j.workMode || '') + '</span></div>' +
              '</div><span class="chip chip-brand">' + esc(j.reason) + '</span></div>' +
              '<div class="job-foot">' +
                '<span class="salary">' + esc(fmtSalary(j.salaryMin, j.salaryMax)) + '</span>' +
                '<span class="muted small">' + esc(j.createdAt ? fmtRelative(j.createdAt) : '') + '</span>' +
              '</div></a>';
          }).join('') + '</div></div>');
    }).catch(function () {});
  }

}


// عزل اتجاهي لأي رقمين في نص عربي (نفس قاعدة fmtSalary)
const LRI = '\u2066';
const PDI = '\u2069';

// ---------- تفاصيل الوظيفة ----------

export async function jobPage(ctx) {
  let job;
  try {
    job = (await api('/jobs/' + ctx.params.id)).job;
  } catch (err) {
    const closed = /غير منشورة/.test(err.message || '');
    main().innerHTML = '<div class="empty" style="max-width:520px;margin:40px auto">' +
      '<div class="icon">' + (closed ? '🔒' : '🔍') + '</div>' +
      '<h2>' + esc(closed ? t('pub.job.closedTitle') : t('pub.job.notFoundTitle')) + '</h2>' +
      '<p>' + esc(closed ? t('pub.job.closedBody') : t('pub.job.notFoundBody')) + '</p>' +
      '<div class="row" style="justify-content:center">' +
        '<a class="btn btn-primary" href="/jobs" data-link>' + esc(t('pub.job.otherJobs')) + '</a>' +
        (closed ? '<a class="btn btn-outline" href="/me/applications" data-link>' + esc(t('me.ap.myApps')) + '</a>' : '') +
      '</div></div>';
    return;
  }
  const c = job.company || {};

  main().innerHTML =
    '<a href="/jobs" data-link class="small">' + icon('arrow', 15) + ' ' + esc(t('pub.job.backToJobs')) + '</a>' +
    '<div class="card mt-2">' +
      '<div class="job-hero">' + jobLogo(c, true) +
        '<div style="flex:1;min-width:220px">' +
          '<h1 class="mb-0">' + esc(job.title) + '</h1>' +
          '<div class="job-meta mt-1">' +
            '<span>' + icon('building', 14) + ' ' + esc(c.name || '') + '</span>' +
            '<span>' + icon('location', 14) + ' ' + esc(job.city) + '</span>' +
            '<span>' + icon('clock', 14) + ' ' + esc(LABELS.type[job.type] || job.type) + '</span>' +
            '<span>' + icon('money', 14) + ' ' + esc(fmtSalary(job.salaryMin, job.salaryMax)) + '</span>' +
          '</div>' +
          '<div class="job-tags">' +
            '<span class="chip chip-brand">' + esc(LABELS.mode[job.workMode] || job.workMode) + '</span>' +
            '<span class="chip">' + esc(LABELS.seniority[job.seniority] || job.seniority) + '</span>' +
            '<span class="chip">' + esc(LABELS.dept[job.dept] || job.dept) + '</span>' +
            (job.featured ? '<span class="chip chip-accent">' + esc(t('pub.job.featured')) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="stack" style="min-width:200px">' +
          (job.myApplication
            ? '<div class="card" style="padding:12px;background:var(--brand-100)"><strong>' + esc(t('pub.job.appliedCard')) + '</strong><div class="mt-1">' + badge(job.myApplication.status) + '</div><a class="btn btn-outline btn-sm mt-1" href="/me/applications" data-link>' + esc(t('pub.job.followApp')) + '</a></div>'
            : (state.user && state.user.role === 'seeker')
              ? '<button class="btn btn-primary btn-lg" id="applyBtn">' + esc(t('pub.job.applyOneClick')) + '</button>'
              : state.user
                ? '<div class="card" style="padding:12px;background:var(--surface-2)"><span class="small muted">' + esc(t('pub.job.seekerOnly')) +
                  esc(state.user.role === 'employer' ? t('pub.job.employerRole') : t('pub.job.adminRole')) + '.</span></div>'
                : '<a class="btn btn-primary btn-lg" href="/login?next=/jobs/' + esc(job.id) + '" data-link>' + esc(t('pub.job.loginToApply')) + '</a>') +
          '<button class="btn btn-outline" id="saveBtn">' + icon('bookmark', 16) + ' ' + esc(job.saved ? t('pub.job.savedBtn') : t('pub.job.saveBtn')) + '</button>' +
          '<button class="btn btn-outline btn-sm" id="alertBtn">' +
            esc(job.alertCoveredBy ? t('pub.job.alertActive', { name: job.alertCoveredBy.name }) : t('pub.job.alertCreate')) + '</button>' +
          '<div class="row no-print">' +
            '<button class="btn btn-outline btn-sm" id="shareBtn">' + esc(t('pub.job.copyLink')) + '</button>' +
            '<a class="btn btn-outline btn-sm" id="waBtn" target="_blank" rel="noopener">' + esc(t('pub.job.whatsapp')) + '</a>' +
            '<button class="btn btn-outline btn-sm" id="printJob">' + esc(t('pub.job.print')) + '</button>' +
            '<button class="btn btn-ghost btn-sm" id="reportBtn"' + (job.reportedByMe ? ' data-reported="1"' : '') + '>' +
              esc(job.reportedByMe ? t('pub.job.reportedBtn') : t('pub.job.report')) + '</button>' +
          '</div>' +
          (job.isOwner ? '<a class="btn btn-outline btn-sm" href="/employer/jobs/' + esc(job.id) + '/edit" data-link>' + esc(t('pub.job.editJob')) + '</a>' +
            '<a class="btn btn-outline btn-sm" href="/employer/jobs/' + esc(job.id) + '/applicants" data-link>' + esc(t('pub.job.applicantsCount', { n: fmtNum(job.applicants) })) + '</a>' : '') +
        '</div>' +
      '</div>' +
      '<div class="divider"></div>' +
      '<div class="grid grid-3" style="gap:10px">' +
        '<div class="stat"><div class="label">' + esc(t('pub.job.deadlineLabel')) + '</div><div class="value" style="font-size:1.1rem">' + fmtDate(job.deadline) + '</div><div class="delta">' + esc(t('pub.job.daysLeft', { n: fmtNum(job.daysLeft) })) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(t('pub.job.yearsLabel')) + '</div><div class="value" style="font-size:1.1rem">' + (job.minYears ? esc(tPlural('pub.job.yearsUnit', job.minYears)) : esc(t('pub.job.noYearsReq'))) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(t('pub.job.educationLabel')) + '</div><div class="value" style="font-size:1.1rem">' + esc(LABELS.education[job.education] || job.education) + '</div></div>' +
      '</div>' +
      (job.salaryMin || job.salaryMax
        ? '<div class="card mt-2" style="background:var(--surface-2)"><div class="row-between">' +
          '<div><strong>' + esc(t('pub.job.netTitle')) + '</strong><div class="muted small">' + esc(t('pub.job.netHint')) + '</div></div>' +
          '<div class="text-end"><div class="salary" id="netSalary">—</div>' +
            '<div class="muted small" id="netSalaryBase">—</div>' +
            '<div class="muted small" id="marketRange">—</div></div></div></div>'
        : '') +
      '<div class="row mt-2"><a class="btn btn-outline btn-sm" target="_blank" rel="noopener" id="mapLink">' + esc(t('pub.job.mapLink')) + '</a></div>' +
    '</div>' +

    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h2>' + esc(t('pub.job.descTitle')) + '</h2><div class="prose">' + esc(job.description) + '</div></div>' +
      '<div class="stack">' +
        '<div class="card"><h3>' + esc(t('pub.job.skillsTitle')) + '</h3><div class="job-tags">' +
          (job.skills || []).map(function (s) { return '<span class="chip chip-brand">' + esc(skillLabel(s)) + '</span>'; }).join('') +
        '</div></div>' +
        '<div class="card"><h3>' + esc(t('pub.job.aboutCompany')) + '</h3><p class="muted">' + esc(c.about || '') + '</p>' +
          '<div class="row"><span class="chip">' + esc(c.industry || '') + '</span>' + (c.size ? '<span class="chip"><bdi dir="ltr">' + esc(c.size) + '</bdi></span>' : '') +
          (c.verified ? '<span class="chip chip-info">' + esc(t('pub.job.verified')) + '</span>' : '') + '</div>' +
          '<a class="btn btn-outline btn-sm mt-2" href="/companies/' + esc(c.id) + '" data-link>' + esc(t('pub.job.companyPage')) + '</a></div>' +
        '<div class="card"><h3>' + esc(t('pub.job.statsTitle')) + '</h3>' +
          '<div class="row-between small"><span class="muted">' + esc(t('pub.job.statApplicants')) + '</span><strong>' + fmtNum(job.applicants) + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(t('pub.job.statViews')) + '</span><strong>' + fmtNum(job.views) + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(t('pub.job.statPublished')) + '</span><strong>' + fmtDate(job.createdAt) + '</strong></div>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<section class="section"><h2>' + esc(t('pub.job.qaTitle')) + '</h2>' +
      '<div id="qaList" class="stack"></div>' +
      (state.user
        ? '<form class="card mt-2" id="qaForm"><label>' + esc(t('pub.job.askLabel')) + '</label>' +
          '<textarea class="textarea" name="text" rows="2" maxlength="500" placeholder="' + esc(t('pub.job.askPlaceholder')) + '"></textarea>' +
          '<button class="btn btn-outline btn-sm mt-1" type="submit">' + esc(t('pub.job.sendQuestion')) + '</button></form>'
        : '<p class="small muted mt-2">' + esc(t('pub.job.loginToAsk')) + '</p>') +
    '</section>' +

    '<section class="section"><div class="row-between mb-1">' +
      '<h2 class="mb-0">' + esc(t('pub.job.similarTitle')) + '</h2>' +
      (job.dept ? '<a class="btn btn-ghost btn-sm" data-link href="/jobs?dept=' + encodeURIComponent(job.dept) + '">' + esc(t('pub.job.seeAllDept', { dept: LABELS.dept[job.dept] || t('pub.job.deptFallback') })) + '</a>' : '') +
    '</div>' +
    (job.similar && job.similar.length
      ? '<div class="stack">' + job.similar.map(similarCard).join('') + '</div>'
      : '<div class="empty">' + esc(t('pub.job.noSimilar')) + ' <a data-link href="/jobs">' + esc(t('pub.job.seeAllJobs')) + '</a></div>') +
    '</section>';

  // المشاهدة بتتسجل بطلب صريح، وللزائر كمان؛ ومعرّف الجلسة بيمنع العد المكرر
  try {
    let sid = sessionStorage.getItem('wz_view_sid');
    if (!sid) {
      sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('wz_view_sid', sid);
    }
    api('/jobs/' + job.id + '/view', { method: 'POST', body: { sid: sid } }).catch(function () {});
  } catch (e) { /* التخزين مقفول: منعدّها من غير معرّف جلسة */ }

  const netEl = document.getElementById('netSalary');
  if (netEl) {
    const min = job.salaryMin || 0;
    const max = job.salaryMax || 0;
    const avg = Math.round((min + max) / 2);
    // نفس حساب صفحة المزايا (تأمين 11% وشريحة ضريبية) بدل ضرب ثابت ×0.78
    // اللي كان بيدي رقم مختلف عن اللي المستخدم يشوفه في مكان تاني
    const netOf = function (v) {
      const insurance = Math.round(v * 0.11);
      const taxable = Math.max(0, v - insurance - 4000);
      return Math.max(0, v - insurance - Math.round(taxable * 0.15));
    };
    netEl.textContent = t('pub.job.money', { n: fmtNum(netOf(avg)) });
    // الرقم ده صافي متوسط النطاق — لازم يتقال عشان مايتقريش كأنه صافي الحد الأدنى
    const baseEl = document.getElementById('netSalaryBase');
    if (baseEl) {
      baseEl.textContent = t('pub.job.netBase', { avg: t('pub.job.money', { n: fmtNum(avg) }) }) +
        (min && max ? t('pub.job.netMin', { min: fmtNum(netOf(min)) }) : '');
    }
    api('/insights').then(function (ins) {
      const row = (ins.depts || []).filter(function (d) { return d.dept === job.dept; })[0];
      const marketEl = document.getElementById('marketRange');
      if (row && marketEl) {
        marketEl.textContent = t('pub.job.marketRange', { range: t('pub.job.money', { n: fmtNum(row.min) }) + ' - ' + t('pub.job.money', { n: fmtNum(row.max) }) });
      }
    }).catch(function () {});
  }
  const mapLink = document.getElementById('mapLink');
  mapLink.href = 'https://www.google.com/maps/search/' + encodeURIComponent((c.name || '') + ' ' + (job.city || ''));
  mapLink.textContent = t('pub.job.mapText', { company: c.name || t('pub.job.companyFallback'), city: job.city || '' });

  const qaList = document.getElementById('qaList');
  async function loadQA() {
    let data;
    try {
      data = await api('/jobs/' + job.id + '/questions');
    } catch (e) {
      // قبل كده كان الفشل بيسيب الصندوق فاضي في سكوت وكأن مفيش أسئلة
      qaList.innerHTML = '<div class="empty"><p class="small muted">' + esc(t('pub.job.qaLoadFail')) + '</p>' +
        '<button class="btn btn-outline btn-sm" id="qaRetry">' + esc(t('pub.job.qaRetry')) + '</button></div>';
      const r = document.getElementById('qaRetry');
      if (r) r.addEventListener('click', function () { r.disabled = true; loadQA(); });
      return;
    }
    qaList.innerHTML = data.questions.length
      ? data.questions.map(function (q) {
          return '<div class="card"><strong>' + esc(q.text) + '</strong>' +
            '<div class="muted small">' + esc(q.askerName) + ' · ' + fmtRelative(q.createdAt) + '</div>' +
            (q.answer ? '<div class="mt-1" style="background:var(--brand-100);padding:8px;border-radius:8px"><strong>' + esc(t('pub.job.qaAnswerPrefix')) + '</strong> ' + esc(q.answer) + '</div>' : '<div class="small muted mt-1">' + esc(t('pub.job.qaNoAnswer')) + '</div>') +
            '</div>';
        }).join('')
      : '<div class="empty">' + esc(t('pub.job.qaEmpty')) + '</div>';
  }
  // تحميل الأسئلة بيتعمل بعد ربط كل الأزرار — لو استنيناه هنا، الصفحة بتظهر
  // وفيه لحظة الأزرار (قدّم/حفظ/تنبيه/مشاركة) مابتعملش حاجة لحد ما الطلب يرجع.
  const qaForm = document.getElementById('qaForm');
  if (qaForm) {
    qaForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const text = e.target.querySelector('[name=text]').value.trim();
      if (!text) { toast(t('pub.job.needQuestion'), 'error'); e.target.querySelector('[name=text]').focus(); return; }
      const sendBtn = e.target.querySelector('button[type=submit]');
      if (sendBtn) sendBtn.disabled = true;
      try {
        await api('/jobs/' + job.id + '/questions', { method: 'POST', body: { text: text } });
        e.target.reset();
        toast(t('pub.job.questionSent'), 'success');
        loadQA();
      } catch (err) {
        // السؤال كان بيتبعت ويختفي في سكوت لو فشل
        const m = String((err && err.message) || '');
        toast(/[\u0600-\u06FF]/.test(m) ? m : t('pub.job.questionFail'), 'error');
      } finally {
        if (sendBtn) sendBtn.disabled = false;
      }
    });
  }

  const applyBtn = document.getElementById('applyBtn');
  if (applyBtn) applyBtn.addEventListener('click', function () { openApplyModal(job); });

  document.getElementById('saveBtn').addEventListener('click', async function () {
    if (!state.user) return navigate('/login?next=/jobs/' + job.id);
    const btn = document.getElementById('saveBtn');
    if (btn.disabled) return; // دبل كليك كان بيبعت حفظ/إلغاء مرتين
    btn.disabled = true;
    try {
      if (job.saved) {
        await api('/jobs/' + job.id + '/save', { method: 'DELETE' });
        job.saved = false;
        toast(t('pub.job.unsavedToast'), 'success');
      } else {
        await api('/jobs/' + job.id + '/save', { method: 'POST' });
        job.saved = true;
        toast(t('pub.job.savedToast'), 'success');
      }
      btn.innerHTML = icon('bookmark', 16) + ' ' + esc(job.saved ? t('pub.job.savedBtn') : t('pub.job.saveBtn'));
    } catch (e) {
      const m = String((e && e.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : t('pub.job.saveFail'), 'error');
    } finally {
      btn.disabled = false;
    }
  });

  const waBtn = document.getElementById('waBtn');
  waBtn.href = 'https://wa.me/?text=' + encodeURIComponent(job.title + ' — ' + (c.name || '') + '\n' + location.origin + '/jobs/' + job.id);
  document.getElementById('printJob').addEventListener('click', function () { window.print(); });
  document.getElementById('reportBtn').addEventListener('click', function () {
    if (!state.user) return navigate('/login?next=/jobs/' + job.id);
    // بلّغ قبل كده ولسه مفتوح — منفتحش مودال تاني ونقول له الحقيقة
    if (job.reportedByMe) return toast(t('pub.job.reportedAlready'), 'error');
    openModal({
      title: t('pub.job.reportTitle'),
      body: '<div class="field"><label>' + esc(t('pub.job.reportReason')) + '</label><select class="select" id="repReason">' +
        [1, 2, 3, 4, 5].map(function (n) {
          return '<option>' + esc(t('pub.job.reason' + n)) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="field"><label id="repNoteLabel">' + esc(t('pub.job.reportNote')) + '</label><textarea class="textarea" id="repNote" rows="3"></textarea></div>',
      footer: '<button class="btn btn-danger" id="sendReport">' + esc(t('pub.job.reportSend')) + '</button><button class="btn btn-ghost" data-close>' + esc(t('common.cancel')) + '</button>',
      onMount: function (root, close) {
        const sendBtn = root.querySelector('#sendReport');
        const reasonSel = root.querySelector('#repReason');
        const noteEl = root.querySelector('#repNote');
        // «أخرى» من غير تفاصيل مش إبلاغ مفيد — لازم يقول إيه المشكلة
        function syncNote() {
          const other = reasonSel.selectedIndex === 4;
          noteEl.placeholder = other ? t('pub.job.reportNoteRequired') : t('pub.job.reportNotePh');
          // العنوان لازم يقول «مطلوب» لما نطلب التفاصيل، مش «اختياري» والتحقق يرفض
          const lab = root.querySelector('#repNoteLabel');
          if (lab) lab.textContent = other ? t('pub.job.reportNoteLabelRequired') : t('pub.job.reportNote');
        }
        reasonSel.addEventListener('change', syncNote);
        syncNote();
        sendBtn.addEventListener('click', async function () {
          const note = (noteEl.value || '').trim();
          if (reasonSel.selectedIndex === 4 && note.length < 10) {
            toast(t('pub.job.reportNeedNote'), 'error');
            noteEl.focus();
            return;
          }
          // الزرار بيتقفل أثناء الإرسال — قبل كده الضغطتين كانوا بيعملوا إبلاغين
          sendBtn.disabled = true;
          try {
            await api('/jobs/' + job.id + '/report', {
              method: 'POST',
              body: { reason: reasonSel.value, note: note }
            });
            job.reportedByMe = true;
            const rb = document.getElementById('reportBtn');
            if (rb) { rb.textContent = t('pub.job.reportedBtn'); rb.setAttribute('data-reported', '1'); }
            close();
            toast(t('pub.job.reportSent'), 'success');
          } catch (err) {
            // رسالة السيرفر العربي («بلّغت قبل كده») بدل سكوت أو فقاعة إنجليزي
            toast(err.message, 'error');
            if (/قبل كده/.test(err.message || '')) {
              job.reportedByMe = true;
              const rb = document.getElementById('reportBtn');
              if (rb) { rb.textContent = t('pub.job.reportedBtn'); rb.setAttribute('data-reported', '1'); }
              close();
            }
          } finally {
            sendBtn.disabled = false;
          }
        });
      }
    });
  });
  const alertBtn = document.getElementById('alertBtn');
  if (alertBtn) alertBtn.addEventListener('click', async function () {
    if (!state.user) return navigate('/login?next=/jobs/' + job.id);
    if (state.user.role !== 'seeker') return toast(t('pub.job.alertsSeekerOnly'), 'error');
    if (job.alertCoveredBy) return navigate('/me/saved');
    const name = t('pub.job.alertName', { title: job.title, city: job.city || '' }).slice(0, 80);
    try {
      await api('/saved-searches', {
        method: 'POST',
        body: {
          name: name, alerts: true,
          query: { q: '', city: job.city || '', type: job.type || '', mode: job.workMode || '', dept: job.dept || '', skill: '' }
        }
      });
      job.alertCoveredBy = { name: name };
      alertBtn.textContent = t('pub.job.alertActive', { name: name });
      toast(t('pub.job.alertMade'), 'success');
    } catch (e) { toast(e.message, 'error'); }
  });
  document.getElementById('shareBtn').addEventListener('click', async function () {
    const url = location.origin + '/jobs/' + job.id;
    try {
      await navigator.clipboard.writeText(url);
      toast(t('pub.job.linkCopied'), 'success');
    } catch (e) {
      openModal({ title: t('pub.job.jobLinkTitle'), body: '<input class="input" value="' + esc(url) + '" readonly />' });
    }
  });
  // آخر حاجة: الأسئلة والأجوبة بتحمّل في الخلفية
  loadQA().catch(function () {});

  // المزايا وتقدير الراتب (بند 494) والاختبار التقني (بند 493)
  api('/jobs/' + job.id + '/benefits').then(function (res) {
    if (!res || !res.salary.average) return;
    main().insertAdjacentHTML('beforeend',
      '<div class="card mt-2"><h3 class="mb-1">' + esc(t('pub.job.salaryCard')) + '</h3>' +
        '<div class="grid grid-3" style="gap:10px">' +
          '<div class="stat"><div class="label">' + esc(t('pub.job.grossEst')) + '</div><div class="value" style="font-size:1rem">' + fmtMoney(res.salary.average) + '</div></div>' +
          '<div class="stat"><div class="label">' + esc(t('pub.job.insuranceLine', { n: fmtNum(11) })) + '</div><div class="value" style="font-size:1rem">' + fmtMoney(res.estimate.insurance) + '</div></div>' +
          '<div class="stat"><div class="label">' + esc(t('pub.job.netEst')) + '</div><div class="value" style="font-size:1rem">' + fmtMoney(res.estimate.net) + '</div></div>' +
        '</div>' +
        ((res.benefits || []).length ? '<div class="row mt-2">' + res.benefits.map(function (b) {
          return '<span class="chip chip-brand">' + esc(b) + '</span>';
        }).join('') + '</div>' : '') +
        '<p class="small muted mt-1">' + esc(res.note) + '</p></div>');
  }).catch(function () {});

  if (job.myApplication && job.quiz) {
    main().insertAdjacentHTML('beforeend',
      '<div class="card mt-2"><h3 class="mb-1">' + esc(t('pub.job.quizTitle')) + '</h3>' +
        '<p class="small muted">' + esc(t('pub.job.quizSub', { skill: job.quiz.skill, n: fmtNum(job.quiz.questions) })) + '</p>' +
        '<button class="btn btn-primary btn-sm" id="startQuiz">' + esc(t('pub.job.quizStart')) + '</button></div>');
    document.getElementById('startQuiz').addEventListener('click', async function () {
      const bank = await api('/skills/test/' + encodeURIComponent(job.quiz.skill));
      const qs = bank.questions || [];
      openModal({
        title: t('pub.job.quizModalTitle', { skill: job.quiz.skill }),
        wide: true,
        body: qs.map(function (q, i) {
          return '<div class="field"><label>' + (i + 1) + '. ' + esc(q.q) + '</label>' +
            q.options.map(function (opt, oi) {
              return '<label class="check"><input type="radio" name="q' + i + '" value="' + oi + '" /> ' + esc(opt) + '</label>';
            }).join('') + '</div>';
        }).join(''),
        footer: '<button class="btn btn-primary" id="submitQuiz">' + esc(t('pub.job.quizSubmit')) + '</button><button class="btn btn-ghost" data-close>' + esc(t('common.close')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#submitQuiz').addEventListener('click', async function () {
            const answers = qs.map(function (q, i) {
              const picked = root.querySelector('input[name=q' + i + ']:checked');
              return picked ? Number(picked.value) : -1;
            });
            try {
              const res = await api('/jobs/' + job.id + '/quiz/submit', { method: 'POST', body: { answers: answers } });
              close();
              toast(t('pub.job.quizScore', { score: fmtNum(res.result.score), c: fmtNum(res.result.correct), n: fmtNum(res.result.total) }), 'success');
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  }

function openApplyModal(job) {
  if (!state.user) return navigate('/login?next=/jobs/' + job.id);
  if (state.user.role !== 'seeker') return toast(t('pub.apply.seekerOnly'), 'error');
  const questions = (job.questions || []).map(function (q) {
    return '<div class="field"><label>' + esc(q.text) + (q.required ? ' <span style="color:var(--danger)">*</span>' : '') + '</label>' +
      '<textarea class="textarea" name="q_' + esc(q.id) + '" data-q="' + esc(q.text) + '"' +
      (q.required ? ' data-required="1" aria-required="true"' : '') + ' rows="2"></textarea>' +
      (q.required ? '<div class="hint">' + esc(t('pub.apply.questionRequired')) + '</div>' : '') + '</div>';
  }).join('');
  const hasCv = state.user.cvFile;

  openModal({
    title: t('pub.apply.title', { job: job.title }),
    wide: true,
    body:
      '<div class="card mb-2" style="background:var(--surface-2)">' +
        '<div class="row-between"><div><strong>' + esc(state.user.name) + '</strong>' +
        '<div class="muted small">' + esc(state.user.title || t('pub.apply.noTitle')) + ' · ' + esc(state.user.city || '') + '</div></div>' +
        '<span class="chip ' + (hasCv ? 'chip-brand' : 'chip-danger') + '">' + (hasCv ? esc(t('pub.apply.cvAttached', { name: LRI + esc(state.user.cvFile.name) + PDI })) : esc(t('pub.apply.noCv'))) + '</span></div>' +
        (hasCv ? '' : '<p class="small muted mt-1 mb-0">' + esc(t('pub.apply.noCvHintPre')) + ' <a href="/me/profile" data-link>' + esc(t('pub.apply.noCvHintLink')) + '</a>' + esc(t('pub.apply.noCvHintPost')) + '</p>') +
      '</div>' +
      '<div class="field"><label>' + esc(t('pub.apply.coverLabel')) + '</label>' +
        '<textarea class="textarea" id="coverLetter" placeholder="' + esc(t('pub.apply.coverPh')) + '"></textarea>' +
        '<div class="hint">' + esc(t('pub.apply.coverHint')) + '</div></div>' +
      (job.techTest && job.techTest.prompt
        ? '<div class="field"><label>' + esc(t('pub.apply.techLabel')) + (job.techTest.required ? ' *' : ' ' + esc(t('pub.apply.optional'))) + '</label>' +
          '<div class="card mb-1" style="background:var(--surface-2)"><span class="small">' + esc(job.techTest.prompt) + '</span></div>' +
          '<textarea class="textarea" id="techAnswer" rows="4" placeholder="' + esc(t('pub.apply.techPh')) + '"></textarea></div>'
        : '') +
      questions +
      '<div class="field"><label>' + esc(t('pub.apply.filesLabel')) + '</label>' +
        '<input type="file" id="applyFiles" multiple hidden />' +
        '<div class="row" style="gap:8px;align-items:center">' +
          '<button type="button" class="btn btn-outline btn-sm" id="pickFiles">' + esc(t('pub.apply.pickFiles')) + '</button>' +
          '<span class="small muted" id="filesName">' + esc(t('pub.apply.noFiles')) + '</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="clearFiles" hidden>' + esc(t('pub.apply.clearFiles')) + '</button>' +
        '</div></div>' +
      '<div id="applyPreview" class="card mb-2" style="background:var(--surface-2)">' +
        '<strong class="small">' + esc(t('pub.apply.previewTitle')) + '</strong>' +
        '<div class="small muted" id="previewText">' + esc(t('pub.apply.previewBody')) + '</div></div>' +
      '<div id="applyError"></div>',
    footer: '<button class="btn btn-primary" id="submitApply">' + esc(t('pub.apply.submit')) + '</button><button class="btn btn-ghost" data-close>' + esc(t('common.cancel')) + '</button>',
    onMount: function (root, close) {
      const previewBox = root.querySelector('#previewText');
      function refreshPreview() {
        if (!previewBox) return;
        const cover = (root.querySelector('#coverLetter').value || '').trim();
        const answers = Array.from(root.querySelectorAll('[data-q]')).filter(function (t) { return t.value.trim(); });
        const files = root.querySelector('#applyFiles').files;
        const bits = [];
        bits.push(t('pub.apply.prevName', { name: state.user.name }));
        bits.push(hasCv ? t('pub.apply.prevCv', { name: LRI + state.user.cvFile.name + PDI }) : t('pub.apply.prevNoCv'));
        bits.push(cover ? t('pub.apply.prevCover', { text: (cover.length > 90 ? cover.slice(0, 90) + '…' : cover) }) : t('pub.apply.prevNoCover'));
        bits.push(t('pub.apply.prevAnswers', { n: fmtNum(answers.length), total: fmtNum((job.questions || []).length) }));
        if (files && files.length) bits.push(t('pub.apply.prevFiles', { list: Array.from(files).map(function (x) { return LRI + x.name + PDI; }).join('، ') }));
        previewBox.innerHTML = '<ul class="small" style="margin:6px 0 0;padding-inline-start:18px">' +
          bits.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>';
      }
      root.querySelector('#coverLetter').addEventListener('input', refreshPreview);
      root.querySelectorAll('[data-q]').forEach(function (t) { t.addEventListener('input', refreshPreview); });
      root.querySelector('#pickFiles').addEventListener('click', function () { root.querySelector('#applyFiles').click(); });
      root.querySelector('#clearFiles').addEventListener('click', function () {
        root.querySelector('#applyFiles').value = '';
        syncFiles();
        refreshPreview();
      });
      function syncFiles() {
        const inp = root.querySelector('#applyFiles');
        const nameEl = root.querySelector('#filesName');
        const clr = root.querySelector('#clearFiles');
        const files = inp.files;
        if (files && files.length) {
          nameEl.textContent = Array.from(files).map(function (f) { return f.name; }).join('، ');
          clr.hidden = false;
        } else {
          nameEl.textContent = t('pub.apply.noFiles');
          clr.hidden = true;
        }
      }
      root.querySelector('#applyFiles').addEventListener('change', function () { syncFiles(); refreshPreview(); });
      refreshPreview();
      root.querySelector('#submitApply').addEventListener('click', async function () {
        const btn = root.querySelector('#submitApply');
        const errBox = root.querySelector('#applyError');
        // تحقق قبل الإرسال: الأسئلة والاختبار المطلوبين
        root.querySelectorAll('.is-error').forEach(function (el) { el.classList.remove('is-error'); el.removeAttribute('aria-invalid'); });
        const missing = [];
        root.querySelectorAll('[data-required="1"]').forEach(function (t) {
          if (!t.value.trim()) { missing.push(t); t.classList.add('is-error'); t.setAttribute('aria-invalid', 'true'); }
        });
        const tech = root.querySelector('#techAnswer');
        if (tech && !tech.value.trim()) { missing.push(tech); tech.classList.add('is-error'); tech.setAttribute('aria-invalid', 'true'); }
        if (missing.length) {
          const names = missing.slice(0, 2).map(function (el) { return el.getAttribute('data-q') || t('pub.apply.techName'); });
          errBox.innerHTML = '<div class="error-text">' +
            (missing.length === 1
              ? esc(t('pub.apply.missingOne', { name: names[0] }))
              : esc(t('pub.apply.missingMany', { n: fmtNum(missing.length), names: names.join(' · ') })) + (missing.length > 2 ? ' …' : '')) +
            '</div>';
          missing[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
          missing[0].focus({ preventScroll: true });
          return;
        }
        errBox.innerHTML = '';
        btn.disabled = true;
        btn.textContent = t('pub.apply.sending');
        let appId = null;
        let matchTotal = 0;
        // قراءة الملفات مرة واحدة، ونفس القراءة بتتستخدم في إعادة المحاولة
        async function readPickedFiles() {
          const picked = root.querySelector('#applyFiles').files;
          const out = [];
          for (const f of Array.from(picked || []).slice(0, 3)) {
            const dataUrl = await new Promise(function (resolve, reject) {
              const fr = new FileReader();
              fr.onload = function () { resolve(fr.result); };
              fr.onerror = function () { reject(new Error(f.name)); };
              fr.readAsDataURL(f);
            });
            out.push({ name: f.name, type: f.type, data: dataUrl });
          }
          return out;
        }
        // الطلب نفسه اتبعت بس المرفقات لأ: مينفعش نقول «تم الإرسال» والـCV ضايع
        function showAttachError(err) {
          const reason = String((err && err.message) || '');
          errBox.innerHTML = '<div class="error-text">' + esc(t('pub.apply.attachFailed', { reason: reason })) + '</div>' +
            '<button class="btn btn-outline btn-sm mt-1" id="retryAttach">' + esc(t('pub.apply.attachRetry')) + '</button>';
          btn.disabled = false;
          btn.textContent = t('pub.apply.submit');
          const retry = root.querySelector('#retryAttach');
          if (!retry) return;
          retry.addEventListener('click', async function () {
            retry.disabled = true;
            try {
              const again = await readPickedFiles();
              await api('/applications/' + appId + '/attachments', { method: 'POST', body: { files: again } });
            } catch (e2) {
              retry.disabled = false;
              showAttachError(e2);
              return;
            }
            close();
            toast(t('pub.apply.sent', { n: fmtNum(matchTotal) + '٪' }), 'success');
            navigate('/me/applications');
          });
        }
        const answers = Array.from(root.querySelectorAll('[data-q]')).map(function (t) {
          return { q: t.getAttribute('data-q'), a: t.value.trim() };
        }).filter(function (a) { return a.a; });
        try {
          const res = await api('/jobs/' + job.id + '/apply', {
            method: 'POST',
            body: {
              coverLetter: root.querySelector('#coverLetter').value, answers: answers, source: 'job-page',
              techTestAnswer: root.querySelector('#techAnswer') ? root.querySelector('#techAnswer').value : ''
            }
          });
          appId = res.application.id;
          matchTotal = res.match.total;
          const payload = await readPickedFiles();
          if (payload.length) {
            try {
              await api('/applications/' + appId + '/attachments', { method: 'POST', body: { files: payload } });
            } catch (attachErr) {
              showAttachError(attachErr);
              return;
            }
          }
          close();
          toast(t('pub.apply.sent', { n: fmtNum(matchTotal) + '٪' }), 'success');
          navigate('/me/applications');
        } catch (e) {
          root.querySelector('#applyError').innerHTML = '<div class="error-text">' + esc(e.message) + '</div>';
          btn.disabled = false;
          btn.textContent = t('pub.apply.submit');
        }
      });
    }
  });

  }
}


// ---------- الشركات ----------

export async function companiesPage() {
  const { companies } = await api('/companies');
  const all = companies || [];
  const totalJobs = all.reduce(function (n, c) { return n + (c.jobs || 0); }, 0);
  const state = { q: '', sort: 'jobs', hiringOnly: false };

  function render() {
    const q = state.q.trim().toLowerCase();
    let rows = all.filter(function (c) {
      if (state.hiringOnly && !c.jobs) return false;
      if (!q) return true;
      // البحث كان على الاسم والصناعة بس — مدينة زي «الإسكندرية» مكانتش بتلاقي حاجة
      return (String(c.name) + ' ' + String(c.industry || '') + ' ' + String(c.city || '')).toLowerCase().indexOf(q) !== -1;
    });
    if (state.sort === 'name') rows = rows.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
    else rows = rows.slice().sort(function (a, b) { return (b.jobs || 0) - (a.jobs || 0); });

    const count = document.getElementById('companyCount');
    if (count) {
      count.textContent = t('companies.count', { shown: fmtNum(rows.length), total: tPlural('companies.company', all.length) }) +
        (state.hiringOnly ? ' · ' + t('companies.onlyHiring') : '') + (q ? ' · ' + t('companies.searchLabel', { q: state.q.trim() }) : '');
    }

    const box = document.getElementById('companyList');
    box.innerHTML = rows.length ? rows.map(function (c) {
      return '<a class="card card-hover" href="/companies/' + esc(c.id) + '" data-link style="color:inherit">' +
        '<div class="row">' + jobLogo(c) + '<div><strong>' + esc(c.name) + '</strong>' +
        '<div class="muted small">' + esc(c.industry) + '</div></div>' +
        (c.followed ? '<span class="chip chip-brand" style="margin-inline-start:auto">' + esc(t('companies.following')) + '</span>' : '') + '</div>' +
        '<p class="small muted mt-2">' + esc((c.about || '').length > 110 ? (c.about || '').slice(0, 110) + '…' : (c.about || '')) + '</p>' +
        '<div class="row" style="flex-wrap:wrap"><span class="chip chip-brand">' + tPlural('companies.jobChip', c.jobs || 0) + '</span>' +
        (c.verified ? '<span class="chip chip-info">' + esc(t('companies.verified')) + '</span>' : '') +
        (c.lastJobAt ? '<span class="chip">' + esc(t('companies.lastJob', { when: fmtRelative(c.lastJobAt) })) + '</span>' : '') +
        '</div></a>';
    }).join('') : '<div class="empty">' + esc(t('companies.empty')) + '<div class="mt-1"><button class="btn btn-outline btn-sm" id="clearCompanySearch">' + esc(t('companies.clearSearch')) + '</button></div></div>';

    const clr = document.getElementById('clearCompanySearch');
    if (clr) clr.addEventListener('click', function () {
      state.q = ''; state.hiringOnly = false;
      const qi = document.getElementById('companyQ');
      if (qi) qi.value = '';
      render();
    });
  }

  main().innerHTML =
    '<h1>' + esc(t('companies.title')) + '</h1>' +
    '<p class="muted">' + tPlural('companies.company', all.length) + ' · ' + tPlural('companies.jobsPublished', totalJobs) + '</p>' +
    (getLang() === 'en' ? '<p class="sum-note">' + esc(t('companies.contentNote')) + '</p>' : '') +
    '<div class="card mb-2" style="background:var(--surface-2)"><div class="row" style="flex-wrap:wrap;gap:6px">' +
      '<input class="input" id="companyQ" placeholder="' + esc(t('companies.searchPlaceholder')) + '" style="max-width:240px" />' +
      '<select class="select" id="companySort" style="max-width:180px">' +
        '<option value="jobs">' + esc(t('companies.sortJobs')) + '</option>' +
        '<option value="name">' + esc(t('companies.sortName')) + '</option>' +
      '</select>' +
      '<button class="btn btn-outline btn-sm" id="hiringOnly">' + esc(t('companies.hiringNow')) + '</button>' +
    '</div><div class="sum-note mt-1" id="companyCount"></div></div>' +
    '<div class="grid grid-3" id="companyList"></div>';

  render();
  document.getElementById('companyQ').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  document.getElementById('companySort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
  document.getElementById('hiringOnly').addEventListener('click', function (e) {
    state.hiringOnly = !state.hiringOnly;
    e.currentTarget.classList.toggle('btn-primary', state.hiringOnly);
    e.currentTarget.classList.toggle('btn-outline', !state.hiringOnly);
    render();
  });
}

export async function companyPage(ctx) {
  const sortParam = new URLSearchParams(location.search).get('rev') || 'newest';
  let data;
  try {
    data = await api('/companies/' + ctx.params.id);
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    // 404 يعني الشركة مش موجودة خلاص — «جرّب تاني» هنا بيكدب على المستخدم
    const gone = !!(err && err.status === 404);
    main().innerHTML = '<div class="empty" style="max-width:520px;margin:40px auto">' +
      '<div class="icon">' + icon('building', 26) + '</div>' +
      '<h2>' + esc(t(gone ? 'pub.co.notFound' : 'pub.co.loadFail')) + '</h2>' +
      '<p class="small muted">' + esc(gone ? t('pub.co.notFoundBody') : (arabic ? msg : t('pub.co.loadFailBody'))) + '</p>' +
      '<div class="row" style="justify-content:center">' +
        (gone ? '' : '<button class="btn btn-primary btn-sm" id="coRetry" data-retry>' + esc(t('pub.co.retry')) + '</button>') +
        '<a class="btn btn-ghost btn-sm" href="/companies" data-link>' + esc(t('pub.co.all')) + '</a></div></div>';
    const r = document.getElementById('coRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; companyPage(ctx); });
    return;
  }
  const c = data.company;
  const en = new URLSearchParams(location.search).get('lang') === 'en';
  const name = en && c.nameEn ? c.nameEn : c.name;
  const about = en && c.aboutEn ? c.aboutEn : c.about;
  const industry = en && c.industryEn ? c.industryEn : c.industry;
  let reviewsFailed = false;
  const reviews = await api('/companies/' + c.id + '/reviews?sort=' + encodeURIComponent(sortParam))
    .catch(function () { reviewsFailed = true; return { reviews: [], average: null, count: 0, distribution: {} }; });
  const dist = reviews.distribution || {};
  const maxBar = Math.max.apply(null, [1].concat([5, 4, 3, 2, 1].map(function (n) { return dist[n] || 0; })));

  main().innerHTML =
    '<a href="/companies" data-link class="small">' + icon('arrow', 15) + ' ' + esc(t('pub.co.all')) + '</a>' +
    // لون الشركة بيتحط على اللوجو بس — مش على الكارت، عشان الأزرار تفضل بلون الموقع الأخضر
    '<div class="card mt-2"><div class="row">' +
      (c.logoUrl ? '<img src="' + esc(c.logoUrl) + '" alt="" style="width:64px;height:64px;border-radius:14px;object-fit:cover" />' : jobLogo(c, true)) +
      '<div style="flex:1"><h1 class="mb-0">' + esc(name) + '</h1>' +
      '<div class="muted">' + esc(industry) + ' · ' + esc(c.city) + (c.size ? ' · <bdi dir="ltr">' + esc(c.size) + '</bdi>' : '') + '</div>' +
      (data.jobs.length ? '<div class="small muted mt-1">' + esc(t('pub.co.lastJob', { when: esc(fmtRelative((data.jobs.slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); })[0] || {}).createdAt)) })) + '</div>' : '') +
      (reviewsFailed ? '<div class="small mt-1" style="color:var(--danger)">' + esc(t('pub.co.reviewsFail')) + '</div>'
        : reviews.average ? '<div class="small mt-1">' + esc(t('pub.co.ratingSummary', { avg: fmtNum(reviews.average), count: fmtNum(reviews.count) })) + '</div>'
        : '<div class="small muted mt-1">' + esc(t('pub.co.noRatings')) + '</div>') + '</div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' +
        '<button class="btn ' + (data.following ? 'btn-outline' : 'btn-primary') + ' btn-sm" id="followBtn">' +
          esc(data.following ? t('pub.co.following') : t('pub.co.follow')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="shareCompany">' + esc(t('pub.co.copyLink')) + '</button>' +
      '</div>' +
    '</div>' +
      '<div class="grid grid-4 mt-2" style="gap:10px">' +
        '<div class="stat"><div class="label">' + esc(t('pub.co.statJobs')) + '</div><div class="value" style="font-size:1.15rem">' + fmtNum(data.jobs.length) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(t('pub.co.statAvg')) + '</div><div class="value" style="font-size:1.15rem">' + (reviews.average ? fmtNum(reviews.average) + ' / ' + fmtNum(5) : '—') + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(t('pub.co.statReviews')) + '</div><div class="value" style="font-size:1.15rem">' + fmtNum(reviews.count) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(t('pub.co.statFollowers')) + '</div><div class="value" style="font-size:1.15rem">' + fmtNum((c.followers || 0)) + '</div></div>' +
      '</div>' +
      '<p class="mt-2">' + esc(about) + '</p>' +
      '<div class="row"><span class="chip chip-brand">' + esc(arPhrase(data.jobs.length, t('pub.co.jobsOne'), t('pub.co.jobsTwo'), t('pub.co.jobsMany'))) + '</span>' +
      (c.verified ? '<span class="chip chip-info">' + esc(t('pub.co.verified')) + '</span>' : '') +
      '<span class="chip">' + esc(t('pub.co.followersCount', { n: fmtNum((c.followers || 0)) })) + '</span>' +
      (c.website ? '<a class="chip chip-click" href="' + esc(c.website) + '" target="_blank" rel="noopener">' + esc(t('pub.co.website')) + '</a>' : '') +
      (c.nameEn || c.aboutEn ? '<a class="chip chip-click" href="?lang=' + (en ? 'ar' : 'en') + '">' + esc(en ? t('pub.co.langAr') : 'English') + '</a>' : '') +
      '</div>' +
      ((c.photos || []).length ? '<h3 class="mt-3">' + esc(t('pub.co.photos')) + '</h3><div class="row" style="gap:8px;flex-wrap:wrap">' +
        c.photos.map(function (src) {
          return '<img src="' + esc(src) + '" alt="" style="width:150px;height:110px;object-fit:cover;border-radius:10px" />';
        }).join('') + '</div>' : '') +
    '</div>' +

    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h3 class="mt-0">' + esc(t('pub.co.reviewsTitle')) + '</h3>' +
        (reviews.count
          ? '<div class="stack mt-1" style="gap:4px">' + [5, 4, 3, 2, 1].map(function (n) {
              const v = dist[n] || 0;
              const pct = Math.round((v / maxBar) * 100);
              return '<div class="row" style="gap:8px;align-items:center"><span class="small" style="min-width:44px">' + n + ' ★</span>' +
                '<div style="flex:1;height:8px;border-radius:99px;background:var(--surface-2)"><div style="width:' + pct + '%;height:8px;border-radius:99px;background:var(--brand)"></div></div>' +
                '<span class="small muted" style="min-width:28px">' + v + '</span></div>';
            }).join('') + '</div>'
          : '') +
        '<div class="row mt-2" style="gap:6px;flex-wrap:wrap">' +
          [['newest', t('pub.co.sortNewest')], ['highest', t('pub.co.sortHighest')], ['lowest', t('pub.co.sortLowest')]].map(function (o) {
            // تغيير الترتيب كان بيلغي اختيار اللغة (?lang=en)
            return '<a class="chip chip-click ' + (sortParam === o[0] ? 'chip-brand' : '') + '" href="?rev=' + o[0] + (en ? '&lang=en' : '') + '">' + esc(o[1]) + '</a>';
          }).join('') +
        '</div>' +
        '<div class="divider"></div>' +
        (reviews.reviews.length ? reviews.reviews.map(function (r) {
          return '<div style="padding:10px 0;border-top:1px solid var(--line)">' +
            '<strong class="small">' + esc(r.author) + '</strong>' + (r.role ? ' · <span class="muted small">' + esc(r.role) + '</span>' : '') +
            (r.mine ? ' <span class="chip chip-brand">' + esc(t('pub.co.yourReview')) + '</span>' : '') +
            ' <span class="small">' + '★'.repeat(r.rating) + '</span>' +
            '<div class="small muted">' + esc(r.text) + '</div></div>';
        }).join('') : '<div class="empty">' + esc(t('pub.co.empty')) +
          (state.user ? '<div class="mt-1"><button class="btn btn-primary btn-sm" id="firstReview">' + esc(t('pub.co.firstReview')) + '</button></div>' : '<div class="small muted mt-1">' + esc(t('pub.co.signToReview')) + '</div>') +
          '</div>') +
        (reviews.count ? '<div class="row mt-2">' + (state.user ? '<button class="btn btn-outline btn-sm" id="addReview">' + esc(t('pub.co.addReview')) + '</button>' : '') + '</div>' : '') +
      '</div>' +

      '<div class="stack">' +
        '<div class="card"><h3 class="mt-0">' + esc(t('pub.co.quickFacts')) + '</h3>' +
          '<div class="row-between small"><span class="muted">' + esc(t('pub.co.field')) + '</span><strong>' + esc(industry || '—') + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(t('pub.co.size')) + '</span><strong>' + (c.size ? '<bdi dir="ltr">' + esc(c.size) + '</bdi>' : '—') + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(t('pub.co.city')) + '</span><strong>' + esc(c.city || '—') + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(t('pub.co.website')) + '</span><strong>' + (c.website ? '<a href="' + esc(c.website) + '" target="_blank" rel="noopener">' + esc(t('pub.co.visit')) + '</a>' : '—') + '</strong></div>' +
          (data.jobs.length ? '<a class="btn btn-outline btn-sm mt-2" data-link href="/jobs?company=' + encodeURIComponent(c.id) + '">' + esc(t('pub.co.seeAllCompanyJobs', { n: fmtNum(data.jobs.length) })) + '</a>' : '') +
        '</div>' +
        ((data.similar || []).length
          ? '<div class="card"><h3 class="mt-0">' + esc(t('pub.co.similar')) + '</h3>' + data.similar.map(function (x) {
              return '<a class="row-between" style="padding:8px 0;border-top:1px solid var(--line)" data-link href="/companies/' + esc(x.id) + '">' +
                '<div><strong class="small">' + esc(x.name) + '</strong>' +
                '<div class="muted small">' + x.why.map(esc).join(' · ') + (x.openJobs ? ' · ' + esc(arPhrase(x.openJobs, t('pub.co.jobOne'), t('pub.co.jobTwo'), t('pub.co.jobMany'))) : '') + '</div></div>' +
                (x.verified ? '<span class="chip chip-info">' + esc(t('pub.co.verified')) + '</span>' : '') + '</a>';
            }).join('') + '</div>'
          : '') +
      '</div>' +
    '</div>' +

    '<div class="row-between mt-3"><h2 class="mb-0">' + esc(t('pub.co.openJobs')) + '</h2>' +
      (data.jobs.length ? '<div class="row" style="gap:6px">' +
        '<button class="btn btn-ghost btn-sm" id="companyCsv">' + esc(t('pub.co.exportCsv')) + '</button>' +
        '<a class="btn btn-ghost btn-sm" data-link href="/jobs?company=' + encodeURIComponent(c.id) + '">' + esc(t('pub.co.seeAll')) + '</a></div>' : '') + '</div>' +
    (data.jobs.length ? '<div class="stack mt-1">' + data.jobs.map(jobCard).join('') + '</div>'
      : '<div class="empty mt-1">' + esc(t('pub.co.noJobs')) + '</div>');

  document.getElementById('followBtn').addEventListener('click', async function () {
    if (!state.user) return navigate('/login?next=' + encodeURIComponent(location.pathname));
    const fbtn = document.getElementById('followBtn');
    if (fbtn && fbtn.disabled) return;
    if (fbtn) fbtn.disabled = true;
    try {
      if (data.following) {
        await api('/companies/' + c.id + '/follow', { method: 'DELETE' });
        toast(t('pub.co.unfollowed', { name: c.name || t('pub.co.theCompany') }), 'success', {
          action: t('pub.co.undo'),
          onAction: async function () {
            await api('/companies/' + c.id + '/follow', { method: 'POST' });
            toast(t('pub.co.refollowed', { name: c.name || t('pub.co.theCompany') }), 'success');
            companyPage(ctx);
          }
        });
        const btn = document.getElementById('followBtn');
        if (btn) { btn.textContent = t('pub.co.follow'); btn.classList.remove('btn-outline'); btn.classList.add('btn-primary'); }
        data.following = false;
        // عدّاد المتابعين كان بيفضل زي ما هو بعد إلغاء المتابعة (رقم مش مطابق للزرار)
        companyPage(ctx);
        return;
      }
      await api('/companies/' + c.id + '/follow', { method: 'POST' });
      toast(t('pub.co.followed', { name: c.name || t('pub.co.theCompany') }), 'success');
      companyPage(ctx);
    } catch (err) {
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : t('pub.co.followFail'), 'error');
      if (fbtn) fbtn.disabled = false;
    }
  });

  const companyCsv = document.getElementById('companyCsv');
  if (companyCsv) companyCsv.addEventListener('click', function () {
    const rows = [[t('pub.co.csvJob'), t('pub.co.city'), t('pub.co.csvMode'), t('pub.co.csvType'), t('pub.co.csvSalary'), t('pub.co.csvDeadline'), t('pub.co.csvLink')]].concat(data.jobs.map(function (j) {
      return [j.title, j.city || '', LABELS.mode[j.workMode] || '', LABELS.type[j.type] || '', fmtSalary(j.salaryMin, j.salaryMax), j.deadline ? fmtDate(j.deadline) : '', location.origin + '/jobs/' + j.id];
    }));
    const body = rows.map(function (r) { return r.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = dlFileName(t('pub.co.csvFile') + '-' + String(c.name || ''), 'wazefni-companies') + '.csv';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(t('pub.co.exported', { list: arPhrase(data.jobs.length, t('pub.co.jobOne'), t('pub.co.jobTwo'), t('pub.co.jobMany')) }), 'success');
  });

  document.getElementById('shareCompany').addEventListener('click', async function () {
    const url = location.origin + '/companies/' + c.id;
    try { await navigator.clipboard.writeText(url); toast(t('pub.co.linkCopied'), 'success'); }
    catch (e) {
      // المودال ده كان من غير زرار إغلاق ومن غير تحديد للّينك
      openModal({
        title: t('pub.co.linkTitle'),
        body: '<p class="small muted">' + esc(t('pub.co.copyBody')) + '</p>' +
          '<input class="input" id="coLinkBox" dir="ltr" value="' + esc(url) + '" readonly />',
        footer: '<button class="btn btn-primary btn-sm" data-close>' + esc(t('common.close')) + '</button>',
        onMount: function (root) {
          const box = root.querySelector('#coLinkBox');
          if (box) { box.focus(); box.select(); }
        }
      });
    }
  });

  const addBtn = document.getElementById('addReview') || document.getElementById('firstReview');
  if (addBtn) addBtn.addEventListener('click', function () {
    if (!state.user) return navigate('/login?next=' + encodeURIComponent(location.pathname));
    openModal({
      title: t('pub.co.reviewTitle'),
      body: '<div class="field"><label>' + esc(t('pub.co.reviewRating')) + '</label><select class="select" id="revRating">' +
        [5, 4, 3, 2, 1].map(function (n) { return '<option value="' + n + '">' + starLabel(n) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label>' + esc(t('pub.co.prevRole')) + '</label><input class="input" id="revRole" /></div>' +
        '<div class="field"><label>' + esc(t('pub.co.experience')) + '</label><textarea class="textarea" id="revText" rows="4" placeholder="' + esc(t('pub.co.expPh')) + '"></textarea></div>',
      footer: '<button class="btn btn-primary" id="saveReview">' + esc(t('pub.co.save')) + '</button><button class="btn btn-ghost" data-close>' + esc(t('common.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#saveReview').addEventListener('click', async function () {
          const send = root.querySelector('#saveReview');
          if (send.disabled) return;
          send.disabled = true;
          try {
            await api('/companies/' + c.id + '/reviews', {
              method: 'POST',
              body: {
                rating: Number(root.querySelector('#revRating').value),
                role: root.querySelector('#revRole').value,
                text: root.querySelector('#revText').value
              }
            });
            close();
            toast(t('pub.co.reviewSaved'), 'success');
            companyPage(ctx);
          } catch (err) {
            const m = String((err && err.message) || '');
            toast(/[\u0600-\u06FF]/.test(m) ? m : t('pub.co.reviewFail'), 'error');
            send.disabled = false;
          }
        });
      }
    });
  });
}

export async function aboutPage() {
  main().innerHTML =
    '<h1>' + esc(t('pub.about.title')) + '</h1>' +
    '<div class="grid grid-2 mt-2">' +
      '<div class="card"><h2>' + esc(t('pub.about.seekerTitle')) + '</h2><ol>' +
        '<li>' + esc(t('pub.about.s1')) + '</li>' +
        '<li>' + esc(t('pub.about.s2')) + '</li>' +
        '<li>' + esc(t('pub.about.s3')) + '</li>' +
        '<li>' + esc(t('pub.about.s4')) + '</li>' +
        '<li>' + esc(t('pub.about.s5')) + '</li></ol></div>' +
      '<div class="card"><h2>' + esc(t('pub.about.empTitle')) + '</h2><ol>' +
        '<li>' + esc(t('pub.about.e1')) + '</li>' +
        '<li>' + esc(t('pub.about.e2')) + '</li>' +
        '<li>' + esc(t('pub.about.e3')) + '</li>' +
        '<li>' + esc(t('pub.about.e4')) + '</li>' +
        '<li>' + esc(t('pub.about.e5')) + '</li></ol></div>' +
    '</div>' +
    '<div class="card mt-2"><h2>' + esc(t('pub.about.faq')) + '</h2>' +
      '<h4>' + esc(t('pub.about.q1')) + '</h4><p class="muted">' + esc(t('pub.about.a1')) + '</p>' +
      '<h4>' + esc(t('pub.about.q2')) + '</h4><p class="muted">' + esc(t('pub.about.a2')) + '</p>' +
      '<h4>' + esc(t('pub.about.q3')) + '</h4><p class="muted">' + esc(t('pub.about.a3')) + '</p>' +
    '</div>';
}

// ---------- الدخول والتسجيل ----------

export async function loginPage() {
  const params = new URLSearchParams(location.search);
  const next = params.get('next') || '';
  main().innerHTML =
    '<div style="max-width:460px;margin:30px auto">' +
      '<div class="card">' +
        '<h1 class="mb-1">' + esc(t('pub.auth.loginTitle')) + '</h1>' +
        '<p class="muted">' + esc(t('pub.auth.loginLead')) + '</p>' +
        '<form id="loginForm">' +
          '<div class="field"><label for="email">' + esc(t('pub.auth.email')) + '</label>' +
            '<input class="input" id="email" name="email" type="email" autocomplete="email" required /></div>' +
          '<div class="field"><label for="password">' + esc(t('pub.auth.password')) + '</label>' +
            '<input class="input" id="password" name="password" type="password" autocomplete="current-password" required /></div>' +
          '<div id="loginError"></div>' +
          '<button class="btn btn-primary btn-block" type="submit">' + esc(t('pub.auth.loginBtn')) + '</button>' +
        '</form>' +
        '<form id="twoFaForm" class="hidden mt-2">' +
          '<p class="small muted">' + esc(t('pub.auth.twoFaBody')) + '</p>' +
          '<div class="field"><label for="twoFaCode">' + esc(t('pub.auth.code')) + '</label>' +
            '<input class="input" id="twoFaCode" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456" required /></div>' +
          '<div id="twoFaError"></div>' +
          '<button class="btn btn-primary btn-block" type="submit">' + esc(t('pub.auth.twoFaBtn')) + '</button>' +
        '</form>' +
        '<div class="divider"></div>' +
        '<p class="small muted mb-2">' + esc(t('pub.auth.demoLead')) + '</p>' +
        '<div class="role-demo">' +
          '<button type="button" class="role-btn" data-demo="seeker">' +
            '<span class="role-title">' + esc(t('pub.auth.roleSeeker')) + '</span>' +
            '<span class="role-note">' + esc(t('pub.auth.roleSeekerNote')) + '</span>' +
          '</button>' +
          '<button type="button" class="role-btn" data-demo="employer">' +
            '<span class="role-title">' + esc(t('pub.auth.roleEmployer')) + '</span>' +
            '<span class="role-note">' + esc(t('pub.auth.roleEmployerNote')) + '</span>' +
          '</button>' +
          '<button type="button" class="role-btn" data-demo="admin">' +
            '<span class="role-title">' + esc(t('pub.auth.roleAdmin')) + '</span>' +
            '<span class="role-note">' + esc(t('pub.auth.roleAdminNote')) + '</span>' +
          '</button>' +
        '</div>' +
        '<p class="small muted mt-2">' + esc(t('pub.auth.demoNote')) + '</p>' +
        '<p class="small muted mt-2 mb-0">' + esc(t('pub.auth.noAccount')) + ' <a href="/register" data-link>' + esc(t('pub.auth.registerNow')) + '</a></p>' +
      '</div>' +
    '</div>';

  let twoFaTicket = '';

  document.getElementById('twoFaForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const code = document.getElementById('twoFaCode').value;
    try {
      const res = await api('/auth/2fa', { method: 'POST', body: { ticket: twoFaTicket, code: code } });
      state.user = res.user;
      window.__wz.refreshHeader();
      toast(t('pub.auth.welcome', { name: res.user.name }), 'success');
      navigate(next || (res.user.role === 'employer' ? '/employer' : res.user.role === 'admin' ? '/admin' : '/me/applications'));
    } catch (err) {
      document.getElementById('twoFaError').innerHTML = '<div class="error-text mb-1">' + esc(err.message) + '</div>';
    }
  });

  document.getElementById('loginForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const data = formData(e.target);
    try {
      const res = await api('/auth/login', { method: 'POST', body: data });
      if (res.twoFactorRequired) {
        twoFaTicket = res.ticket;
        document.getElementById('loginForm').classList.add('hidden');
        document.getElementById('twoFaForm').classList.remove('hidden');
        document.getElementById('twoFaCode').focus();
        return;
      }
      state.user = res.user;
      window.__wz.refreshHeader();
      toast(t('pub.auth.welcome', { name: res.user.name }), 'success');
      const target = next || (res.user.role === 'employer' ? '/employer' : res.user.role === 'admin' ? '/admin' : '/me/applications');
      navigate(target);
    } catch (err) {
      document.getElementById('loginError').innerHTML = '<div class="error-text mb-1">' + esc(err.message) + '</div>';
    }
  });

  document.querySelectorAll('[data-demo]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const role = b.getAttribute('data-demo');
      const all = document.querySelectorAll('[data-demo]');
      all.forEach(function (x) { x.disabled = true; });
      try {
        const res = await api('/auth/demo', { method: 'POST', body: { role: role } });
        state.user = res.user;
        window.__wz.refreshHeader();
        toast(t('pub.auth.signedInAs', { name: res.user.name }), 'success');
        navigate(next || (res.user.role === 'employer' ? '/employer' : res.user.role === 'admin' ? '/admin' : '/me/applications'));
      } catch (err) {
        document.getElementById('loginError').innerHTML = '<div class="error-text mb-1">' + esc(err.message) + '</div>';
      } finally {
        all.forEach(function (x) { x.disabled = false; });
      }
    });
  });
}

export async function registerPage() {
  main().innerHTML =
    '<div style="max-width:560px;margin:30px auto">' +
      '<div class="card">' +
        '<h1 class="mb-1">' + esc(t('pub.auth.registerTitle')) + '</h1>' +
        '<p class="small muted" id="regChecking">' + esc(t('pub.auth.checking')) + '</p>' +
        '<div class="card hidden" id="regClosedNote" style="background:var(--bg-soft);border:1px solid var(--line);padding:12px;margin-bottom:14px">' +
          '<strong class="small">' + esc(t('pub.auth.closedTitle')) + '</strong>' +
          '<p class="small muted mb-0">' + esc(t('pub.auth.closedBodyPre')) + ' ' +
            '<a href="/login" data-link>' + esc(t('pub.auth.loginTitle')) + '</a>' + esc(t('pub.auth.closedBodyPost')) + '</p>' +
        '</div>' +
        '<div id="regBody" class="hidden">' +
        '<p class="muted">' + esc(t('pub.auth.chooseRole')) + '</p>' +
        '<form id="regForm">' +
          '<div class="row mb-2" id="roleToggle">' +
            '<button type="button" class="btn btn-primary" data-role="seeker">' + esc(t('pub.auth.roleSeeker')) + '</button>' +
            '<button type="button" class="btn btn-outline" data-role="employer">' + esc(t('pub.auth.roleEmployer')) + '</button>' +
          '</div>' +
          '<input type="hidden" name="role" value="seeker" />' +
          '<div class="field"><label>' + esc(t('pub.auth.fullName')) + '</label><input class="input" name="name" required /></div>' +
          '<div class="field"><label>' + esc(t('pub.auth.email')) + '</label><input class="input" name="email" type="email" required /></div>' +
          '<div class="field"><label>' + esc(t('pub.auth.password')) + '</label><input class="input" name="password" type="password" minlength="6" required />' +
            '<div class="hint">' + esc(t('pub.auth.passwordHint')) + '</div></div>' +
          '<div class="field"><label>' + esc(t('pub.co.city')) + '</label><input class="input" name="city" /></div>' +
          '<div id="employerFields" class="hidden">' +
            '<div class="field"><label>' + esc(t('pub.auth.companyName')) + '</label><input class="input" name="companyName" /></div>' +
            '<div class="field"><label>' + esc(t('pub.auth.jobTitle')) + '</label><input class="input" name="jobTitle" /></div>' +
          '</div>' +
          '<label class="row small mb-2" style="gap:8px;align-items:flex-start;cursor:pointer">' +
            '<input type="checkbox" name="acceptTerms" id="acceptTerms" required style="margin-top:3px" />' +
            '<span>' + esc(t('pub.auth.agreePre')) + ' <a href="/terms" data-link>' + esc(t('pub.auth.termsLink')) + '</a>' + esc(t('pub.auth.agreeMid')) + ' <a href="/privacy" data-link>' + esc(t('pub.auth.privacyLink')) + '</a>' + esc(t('pub.auth.agreePost')) + '</span>' +
          '</label>' +
          '<div id="regError"></div>' +
          '<button class="btn btn-primary btn-block" type="submit">' + esc(t('pub.auth.createBtn')) + '</button>' +
        '</form>' +
        '</div>' +
        '<p class="small muted mt-2 mb-0">' + esc(t('pub.auth.hasAccount')) + ' <a href="/login" data-link>' + esc(t('pub.auth.signIn')) + '</a></p>' +
      '</div>' +
    '</div>';

  const roleInput = document.querySelector('#regForm [name=role]');
  document.querySelectorAll('[data-role]').forEach(function (b) {
    b.addEventListener('click', function () {
      const role = b.getAttribute('data-role');
      roleInput.value = role;
      document.querySelectorAll('[data-role]').forEach(function (x) {
        x.className = 'btn ' + (x === b ? 'btn-primary' : 'btn-outline');
      });
      document.getElementById('employerFields').classList.toggle('hidden', role !== 'employer');
    });
  });

  // التسجيل مقفول في النسخة التجريبية، لكن الفورم كان ظاهر زي ما هو: المستخدم
  // بيملاه كله وبعدين ياخد خطأ. بنخفي الفورم ونسيب تنبيه + زرار الدخول.
  // الفورم مخفي من أول لحظة لحد ما نعرف التسجيل مفتوح ولا لأ: قبل كده كان
  // بيظهر لحظة، فممكن حد يبدأ يكتب بيانات في فورم هيتقفل في وشه.
  function settle(open) {
    const checking = document.getElementById('regChecking');
    if (checking) checking.classList.add('hidden');
    const body = document.getElementById('regBody');
    const note = document.getElementById('regClosedNote');
    if (open) {
      if (body) body.classList.remove('hidden');
      if (note) note.classList.add('hidden');
      return;
    }
    if (body) body.classList.add('hidden');
    if (note) {
      note.innerHTML = '<strong class="small">' + esc(t('pub.auth.closedTitle')) + '</strong>' +
        '<p class="small muted mb-2">' + esc(t('pub.auth.closedBodyPre')) + '</p>' +
        '<a class="btn btn-primary btn-sm" href="/login" data-link>' + esc(t('pub.auth.closedCta')) + '</a>';
      note.classList.remove('hidden');
    }
  }
  api('/auth/config').then(function (cfg) {
    settle(!!(cfg && cfg.registrationOpen === true));
  }).catch(function () { settle(true); });

  document.getElementById('regForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    try {
      const res = await api('/auth/register', { method: 'POST', body: formData(e.target) });
      state.user = res.user;
      window.__wz.refreshHeader();
      toast(t('pub.auth.created'), 'success');
      navigate(res.user.role === 'employer' ? '/employer' : '/me/profile');
    } catch (err) {
      document.getElementById('regError').innerHTML = '<div class="error-text mb-1">' + esc(err.message) + '</div>';
    }
  });
}

// ---------- الملف العام للباحث ----------

export async function publicProfilePage(ctx) {
  const id = ctx && ctx.params ? ctx.params.id : '';
  let data;
  try {
    data = await api('/p/' + id);
  } catch (err) {
    // اللينك العام بيتشارك بره التطبيق — أي لينك غلط لازم يقول «الملف غير موجود» مش شاشة بيضاء
    const missing = /مش موجود|غير موجود|404/.test(String(err.message || ''));
    main().innerHTML = '<div class="empty"><h2>' + esc(t(missing ? 'pub.pf.notFound' : 'pub.pf.loadErr')) + '</h2>' +
      // «الملف غير موجود» جاية في العنوان، فمش محتاجة تتكرر في سطر تحته
      (missing ? '' : '<p>' + esc(err.message || '') + '</p>') + '<div class="row" style="justify-content:center">' +
      (missing ? '' : '<button class="btn btn-primary" id="pfRetry">' + esc(t('pub.pf.retry')) + '</button>') +
      '<a class="btn btn-outline" href="/jobs" data-link>' + esc(t('pub.pf.seeJobs')) + '</a></div></div>';
    const r = document.getElementById('pfRetry');
    if (r) r.addEventListener('click', function () { publicProfilePage(ctx); });
    return;
  }
  const p = data.profile || {};
  const subtitle = [p.title, p.city].filter(Boolean).join(' · ');
  main().innerHTML =
    '<div class="card">' +
      '<div class="row">' +
        (p.avatarUrl
          ? '<img src="' + esc(p.avatarUrl) + '" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover" />'
          : avatar({ name: p.name, avatarColor: '#0e7c66' }, 'lg')) +
        '<div style="flex:1">' +
          '<h1 class="mb-0">' + esc(p.name) + '</h1>' +
          (subtitle ? '<div class="muted">' + esc(subtitle) + '</div>' : '') +
          '<div class="row mt-1">' +
            (p.openToWork ? '<span class="chip chip-brand">' + esc(t('pub.pf.openToWork')) + '</span>' : '<span class="chip">' + esc(t('pub.pf.notAvailable')) + '</span>') +
            '<span class="chip">' + esc(p.years ? arPhrase(p.years, t('pub.pf.yearOne'), t('pub.pf.yearTwo'), t('pub.pf.yearMany')) : t('pub.pf.noYears')) + '</span>' +
            '<span class="chip">' + esc(t('pub.pf.completeness', { n: fmtNum(p.completeness) + '٪' })) + '</span>' +
          '</div>' +
        '</div>' +
        '<button class="btn btn-outline btn-sm" id="copyProfile">' + esc(t('pub.pf.copyLink')) + '</button>' +
      '</div>' +
      (p.contact
        ? '<div class="divider"></div><div class="row"><span class="chip">' + esc(p.contact.email || '') + '</span>' +
          (p.contact.phone ? '<span class="chip" dir="ltr">' + esc(p.contact.phone) + '</span>' : '') + '</div>'
        : (p.contactHidden ? '<p class="small muted mt-2">' + esc(t('pub.pf.contactHidden')) + '</p>' : '')) +
      (p.videoUrl ? '<div class="mt-2"><a class="btn btn-outline btn-sm" href="' + esc(p.videoUrl) + '" target="_blank" rel="noopener">' + esc(t('pub.pf.video')) + '</a></div>' : '') +
      // صاحب عمل مقيّد بيشوف ملف ناقص — لازم يعرف السبب بدل ما يفتكر إن المتقدم فاضي
      (p.restricted ? '<p class="small mt-2" style="color:var(--danger)">' + esc(t('pub.pf.restricted')) + '</p>' : '') +
      // صاحب الملف نفسه بيشوف إيه اللي مخفي عن أصحاب العمل
      ((p.hiddenSections || []).length ? '<p class="small muted mt-2">' + esc(t('pub.pf.hiddenNote', { list: p.hiddenSections.map(function (k) { return t('pub.pf.sec_' + k); }).join('، ') })) + '</p>' : '') +
    '</div>' +
    (p.bio ? '<div class="card mt-2"><h2>' + esc(t('pub.pf.bio')) + '</h2><p>' + esc(p.bio) + '</p></div>' : '') +
    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h3>' + esc(t('pub.pf.experience')) + '</h3>' +
        ((p.experience || []).length ? '<ul class="timeline">' + p.experience.map(function (e) {
          return '<li><strong>' + esc(e.role) + ' — ' + esc(e.company) + '</strong>' +
            '<span class="when">' + esc(e.from || '') + ' - ' + esc(e.current ? t('pub.pf.now') : (e.to || '')) + '</span>' +
            (e.desc ? '<div class="small muted">' + esc(e.desc) + '</div>' : '') + '</li>';
        }).join('') + '</ul>' : '<p class="muted small">' + esc(t('pub.pf.noExp')) + '</p>') +
      '</div>' +
      '<div class="stack">' +
        '<div class="card"><h3>' + esc(t('pub.pf.skills')) + '</h3>' +
          ((p.skills || []).length
            ? '<div class="job-tags">' + p.skills.map(function (s) { return '<span class="chip chip-brand">' + esc(skillLabel(s)) + '</span>'; }).join('') + '</div>'
            : '<p class="muted small">' + esc(t('pub.pf.noSkills')) + '</p>') +
        '</div>' +
        ((p.links || []).length ? '<div class="card"><h3>' + esc(t('pub.pf.links')) + '</h3><ul class="small">' +
          p.links.map(function (l) {
            const url = String(l.url || '');
            const safe = /^https?:\/\//i.test(url) ? url : '';
            return '<li>' + (safe ? '<a href="' + esc(safe) + '" target="_blank" rel="noopener">' + esc(l.label || safe) + '</a>' : esc((l.label || '') + ' ' + url)) + '</li>';
          }).join('') + '</ul></div>' : '') +
        '<div class="card"><h3>' + esc(t('pub.pf.education')) + '</h3>' +
          ((p.education || []).length ? '<ul class="small">' + p.education.map(function (e) {
            return '<li><strong>' + esc(e.degree) + '</strong> — ' + esc(e.school) + ' (' + esc(e.from || '') + ' - ' + esc(e.to || '') + ')</li>';
          }).join('') + '</ul>' : '<p class="muted small">' + esc(t('pub.pf.noEdu')) + '</p>') +
        '</div>' +
        '<div class="card"><h3>' + esc(t('pub.pf.certs')) + '</h3>' +
          ((p.certifications || []).length ? '<ul class="small">' + p.certifications.map(function (c) {
            return '<li><strong>' + esc(c.name) + '</strong>' + (c.issuer ? ' — ' + esc(c.issuer) : '') + (c.year ? ' (' + esc(c.year) + ')' : '') + '</li>';
          }).join('') + '</ul>' : '<p class="muted small">' + esc(t('pub.pf.noCerts')) + '</p>') +
        '</div>' +
      '</div>' +
    '</div>';

  document.getElementById('copyProfile').addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText(location.href);
      toast(t('pub.pf.linkCopied'), 'success');
    } catch (e) { toast(t('pub.pf.copyBlocked'), 'error'); }
  });
}


// ---------- مقارنة الوظائف ----------

export async function comparePage() {
  const params = new URLSearchParams(location.search);
  const ids = (params.get('ids') || '').split(',').filter(Boolean).slice(0, 3);
  if (ids.length < 2) {
    main().innerHTML = '<div class="empty"><h2>' + esc(t('pub.cmp.pickTwo')) + '</h2><a class="btn btn-primary" href="/jobs" data-link>' + esc(t('pub.cmp.jobsLink')) + '</a></div>';
    return;
  }
  const data = await api('/jobs/compare?ids=' + ids.join(','));
  function cell(job, row) {
    if (row.key === 'company') return esc(job.company ? job.company.name : '');
    if (row.key === 'workMode') return esc(LABELS.mode[job.workMode] || job.workMode);
    if (row.key === 'type') return esc(LABELS.type[job.type] || job.type);
    if (row.key === 'seniority') return esc(LABELS.seniority[job.seniority] || job.seniority);
    if (row.key === 'salary') return esc(fmtSalary(job.salaryMin, job.salaryMax));
    if (row.key === 'education') return esc(LABELS.education[job.education] || job.education);
    if (row.key === 'skills') return (job.skills || []).map(function (x) { return '<span class="chip">' + esc(skillLabel(x)) + '</span>'; }).join(' ');
    return esc(String(job[row.key] === undefined ? '' : job[row.key]));
  }
  main().innerHTML =
    '<div class="row-between mb-2"><h1 class="mb-0">' + esc(t('pub.cmp.title')) + '</h1>' +
      '<a class="btn btn-outline btn-sm" href="/jobs" data-link>' + esc(t('pub.cmp.back')) + '</a></div>' +
    '<div class="card card-flush"><div class="table-wrap"><table class="table">' +
      '<thead><tr><th></th>' + data.jobs.map(function (j) {
        return '<th><a href="/jobs/' + esc(j.id) + '" data-link>' + esc(j.title) + '</a></th>';
      }).join('') + '</tr></thead><tbody>' +
      data.rows.map(function (row) {
        return '<tr><td class="muted small">' + esc(row.label) + '</td>' +
          data.jobs.map(function (j) { return '<td>' + cell(j, row) + '</td>'; }).join('') + '</tr>';
      }).join('') +
      '</tbody></table></div></div>' +
    '<div class="row mt-2">' + data.jobs.map(function (j) {
      return '<a class="btn btn-primary btn-sm" href="/jobs/' + esc(j.id) + '" data-link>' + esc(t('pub.cmp.applyTo', { job: j.title })) + '</a>';
    }).join('') + '</div>';
}

// ---------- شروط الاستخدام وسياسة الخصوصية ----------

export async function termsPage() {
  main().innerHTML =
    '<div style="max-width:820px;margin:0 auto">' +
      '<h1>' + esc(t('pub.terms.title')) + '</h1>' +
      '<p class="muted">' + esc(t('pub.terms.updated')) + '</p>' +
      '<div class="card stack">' +
        '<h2>' + esc(t('pub.terms.h1')) + '</h2><p class="muted">' + esc(t('pub.terms.p1')) + '</p>' +
        '<h2>' + esc(t('pub.terms.h2')) + '</h2><p class="muted">' + esc(t('pub.terms.p2')) + '</p>' +
        '<h2>' + esc(t('pub.terms.h3')) + '</h2><p class="muted">' + esc(t('pub.terms.p3')) + '</p>' +
        '<h2>' + esc(t('pub.terms.h4')) + '</h2><p class="muted">' + esc(t('pub.terms.p4')) + '</p>' +
        '<h2>' + esc(t('pub.terms.h5')) + '</h2><p class="muted">' + esc(t('pub.terms.p5')) + '</p>' +
        '<h2>' + esc(t('pub.terms.h6')) + '</h2><p class="muted">' + esc(t('pub.terms.p6')) + '</p>' +
      '</div>' +
      '<div class="row mt-2"><a class="btn btn-outline" href="/salaries" data-link>' + esc(t('pub.sal.title')) + '</a>' +
      '<a class="btn btn-outline" href="/privacy" data-link>' + esc(t('pub.prv.title')) + '</a>' +
      '<a class="btn btn-ghost" href="/about" data-link>' + esc(t('pub.terms.howLink')) + '</a></div>' +
    '</div>';
}

export async function privacyPage() {
  main().innerHTML =
    '<div style="max-width:820px;margin:0 auto">' +
      '<h1>' + esc(t('pub.prv.title')) + '</h1>' +
      '<p class="muted">' + esc(t('pub.terms.updated')) + '</p>' +
      '<div class="card stack">' +
        '<h2>' + esc(t('pub.prv.h1')) + '</h2><p class="muted">' + esc(t('pub.prv.p1')) + '</p>' +
        '<h2>' + esc(t('pub.prv.h2')) + '</h2><p class="muted">' + esc(t('pub.prv.p2')) + '</p>' +
        '<h2>' + esc(t('pub.prv.h3')) + '</h2><p class="muted">' + esc(t('pub.prv.p3')) + '</p>' +
        '<h2>' + esc(t('pub.prv.h4')) + '</h2><p class="muted">' + esc(t('pub.prv.p4')) + '</p>' +
        '<h2>' + esc(t('pub.prv.h5')) + '</h2><p class="muted">' + esc(t('pub.prv.p5')) + '</p>' +
        '<h2>' + esc(t('pub.prv.h6')) + '</h2><p class="muted">' + esc(t('pub.prv.p6')) + '</p>' +
        '<h2>' + esc(t('pub.prv.h7')) + '</h2><p class="muted">' + esc(t('pub.prv.p7Pre')) + ' <a href="/about" data-link>' + esc(t('pub.terms.howLinkBare')) + '</a>' + esc(t('pub.prv.p7Post')) + '</p>' +
      '</div>' +
      '<div class="row mt-2"><a class="btn btn-outline" href="/terms" data-link>' + esc(t('pub.terms.title')) + '</a></div>' +
    '</div>';
}

// ---------- بحث محفوظ مشترك (رابط عام) ----------

export async function sharedSearchPage(ctx) {
  const token = ctx && ctx.params ? ctx.params.token : '';
  let data = null;
  try {
    data = await api('/shared-searches/' + token);
    // المشاهدة بتتسجل بطلب صريح، والقراءة نفسها مش بتكتب حاجة
    try {
      let sid = sessionStorage.getItem('wz_view_sid');
      if (!sid) { sid = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('wz_view_sid', sid); }
      api('/shared-searches/' + token + '/view', { method: 'POST', body: { sid: sid } }).catch(function () {});
    } catch (e) { /* التخزين مقفول */ }
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(t('pub.sh.notFound')) + '</h2><p>' + esc(err.message) + '</p>' +
      '<a class="btn btn-primary" href="/jobs" data-link>' + esc(t('pub.sh.seeAll')) + '</a></div>';
    return;
  }
  main().innerHTML =
    '<h1>' + esc(data.name) + '</h1>' +
    '<p class="muted">' + esc(t('pub.sh.lead', { list: arPhrase(data.total, t('pub.sh.one'), t('pub.sh.two'), t('pub.sh.many')) })) + '</p>' +
    '<div class="stack mt-2">' +
      (data.jobs.length ? data.jobs.map(function (j) {
        return '<a class="job-card card-hover" href="/jobs/' + esc(j.id) + '" data-link>' +
          '<div class="job-title">' + esc(j.title) + '</div>' +
          '<div class="job-meta"><span>' + esc(j.company ? j.company.name : '') + '</span><span>·</span>' +
          '<span>' + esc(j.city) + '</span><span>·</span><span>' + esc(LABELS.mode[j.workMode] || j.workMode) + '</span>' +
          '<span>·</span><span>' + esc(fmtSalary(j.salaryMin, j.salaryMax)) + '</span></div></a>';
      }).join('') : '<div class="empty">' + esc(t('pub.sh.empty')) + '</div>') +
    '</div>' +
    '<div class="row mt-2"><a class="btn btn-primary" href="/jobs" data-link>' + esc(t('pub.sh.seeAll')) + '</a>' +
    '<a class="btn btn-outline" href="/register" data-link>' + esc(t('pub.sh.signup')) + '</a></div>';
}
// ---------- مقارنة الرواتب بين المدن ----------

export async function salariesPage() {
  const path = location.pathname;
  let data;
  try {
    data = await api('/insights/salaries-by-city');
  } catch (err) {
    if (location.pathname !== path) return;
    main().innerHTML = '<div class="empty"><h2>' + esc(t('pub.sal.loadErr')) + '</h2><p>' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="salRetry">' + esc(t('pub.sal.retry')) + '</button></div>';
    const r = document.getElementById('salRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; salariesPage(); });
    return;
  }
  if (location.pathname !== path) return;
  const cities = data.cities || [];
  const max = Math.max.apply(null, cities.map(function (c) { return c.average; }).concat([1]));
  const rawSort = new URLSearchParams(location.search).get('sort');
  const sortParam = ['high', 'low', 'jobs'].includes(rawSort) ? rawSort : 'high';
  main().innerHTML =
    '<h1>' + esc(t('pub.sal.title')) + '</h1>' +
    '<p class="muted">' + esc(t('pub.sal.lead')) + '</p>' +
    (cities.length ? '<div class="row-between mb-1"><p class="small muted mb-0">' + esc(t('pub.sal.hint')) + '</p>' +
      '<select class="select" id="citySort" aria-label="' + esc(t('pub.sal.sortLabel')) + '" style="max-width:170px">' +
        [['high', t('pub.sal.sortHigh')], ['low', t('pub.sal.sortLow')], ['jobs', t('pub.sal.sortJobs')]].map(function (o) {
          return '<option value="' + o[0] + '"' + (o[0] === sortParam ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
        }).join('') + '</select></div>' +
      '<div class="card mt-1" id="cityList">' + cities.map(function (c) {
      return '<a class="row-between" data-jobs="' + Number(c.jobs || 0) + '" data-avg="' + Number(c.average || 0) + '" data-link href="/jobs?city=' + encodeURIComponent(c.city) + '" style="padding:8px 0;border-top:1px solid var(--line);text-decoration:none;color:inherit">' +
        '<div style="min-width:120px"><strong>' + esc(c.city) + '</strong>' +
        '<div class="muted small">' + esc(arPhrase(c.jobs, t('pub.sal.adOne'), t('pub.sal.adTwo'), t('pub.sal.adMany'))) + '</div></div>' +
        '<div style="flex:1;margin:0 12px"><div class="score-bar" style="display:block"><i style="width:' +
          Math.round((c.average / max) * 100) + '%"></i></div></div>' +
        '<strong class="small">' + fmtMoney(c.average) + '</strong></a>';
    }).join('') + '</div>' : '<div class="empty">' + esc(t('pub.sal.noData')) + '</div>') +
    (data.remote ? '<div class="card mt-2"><div class="row-between">' +
      '<div><strong>' + esc(t('pub.sal.remoteTitle')) + '</strong><div class="muted small">' + esc(t('pub.sal.remoteBody')) + '</div></div>' +
      '<strong class="small">' + esc(fmtMoney(data.remote.average)) + ' · ' + esc(arPhrase(data.remote.jobs, t('pub.sal.adOne'), t('pub.sal.adTwo'), t('pub.sal.adMany'))) + '</strong></div></div>' : '') +
    '<form class="card mt-2" id="salaryEstimate" novalidate><h2 class="mt-0">' + esc(t('pub.sal.calcTitle')) + '</h2>' +
      '<p class="small muted">' + esc(t('pub.sal.calcBody')) + '</p>' +
      '<div class="grid grid-3" style="gap:10px">' +
        '<div class="field"><label for="estCity">' + esc(t('pub.co.city')) + '</label><select class="select" id="estCity"><option value="">' + esc(t('pub.home.allCities')) + '</option>' +
          data.cities.map(function (c) { return '<option value="' + esc(c.city) + '">' + esc(c.city) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="estYears">' + esc(t('pub.sal.yearsLabel')) + '</label><input class="input" id="estYears" type="text" min="0" max="40" step="1" value="3" inputmode="numeric" /></div>' +
        '<div class="field"><label for="estSkill">' + esc(t('pub.sal.skillLabel')) + '</label><input class="input" id="estSkill" placeholder="' + esc(t('pub.sal.skillPh')) + '" /></div>' +
      '</div>' +
      '<button type="submit" class="btn btn-primary mt-1" id="estBtn">' + esc(t('pub.sal.calcBtn')) + '</button>' +
      '<div id="estResult" class="mt-2" aria-live="polite"></div>' +
    '</form>' +
    '<div class="row mt-2"><a class="btn btn-primary" href="/jobs" data-link>' + esc(t('pub.sal.seeJobs')) + '</a></div>';

  const form = document.getElementById('salaryEstimate');
  const cityField = form.querySelector('#estCity');
  const yearsField = form.querySelector('#estYears');
  const skillField = form.querySelector('#estSkill');
  const box = form.querySelector('#estResult');
  const button = form.querySelector('#estBtn');
  let version = 0;
  function resetEstimate() {
    version++;
    button.disabled = false;
    box.removeAttribute('aria-busy');
    box.replaceChildren();
  }
  // تغيير أي مدخل بيمسح الحساب القديم: نتيجة محسوبة على مدخلات قديمة تبقى كذب
  [cityField, yearsField, skillField].forEach(function (el) {
    el.addEventListener('input', resetEstimate);
    el.addEventListener('change', resetEstimate);
  });
  async function estimate() {
    const request = ++version;
    const city = cityField.value;
    const yearsRaw = String(yearsField.value).trim();
    const skill = skillField.value.trim();
    // الفاليديشن قبل أي طلب: سنين الخبرة رقم صحيح من 0 لـ40 — قبل كده كان السيرفر بيقصّها في سكوت
    const yearsNum = parseNum(yearsRaw);
    if (yearsRaw === '' || !isFinite(yearsNum) || yearsNum < 0 || yearsNum > 40 || !Number.isInteger(yearsNum)) {
      box.innerHTML = '<p class="small" style="color:var(--danger)">' + esc(t('pub.sal.yearsInvalid')) + '</p>';
      button.disabled = false;
      box.removeAttribute('aria-busy');
      yearsField.focus();
      return;
    }
    const years = yearsNum;
    button.disabled = true;
    box.setAttribute('aria-busy', 'true');
    box.innerHTML = '<p class="muted small">' + esc(t('pub.sal.calculating')) + '</p>';
    try {
      const q = '/insights/salary-estimate?years=' + encodeURIComponent(years) +
        (city ? '&city=' + encodeURIComponent(city) : '') +
        (skill ? '&skill=' + encodeURIComponent(skill) : '');
      const r = await api(q);
      if (request !== version || !form.isConnected) return;
      if (!r.sample) {
        box.innerHTML = '<div class="empty"><h3>' + esc(t('pub.sal.notEnoughTitle')) + '</h3><p>' + esc(t('pub.sal.notEnoughBody')) + '</p></div>';
        return;
      }
      const jobs = new URLSearchParams();
      if (city) jobs.set('city', city);
      if (skill) jobs.set('q', skill);
      const jobsQuery = jobs.toString();
      const similar = '/jobs' + (jobsQuery ? '?' + jobsQuery : '');
      box.innerHTML =
        '<div class="grid grid-3" style="gap:10px">' +
          '<div class="stat"><div class="label">' + esc(t('pub.sal.lowLabel')) + '</div><div class="value" style="font-size:1.2rem">' + esc(fmtMoney(r.low)) + '</div></div>' +
          '<div class="stat" style="border-color:var(--brand)"><div class="label">' + esc(t('pub.sal.midLabel')) + '</div><div class="value" style="font-size:1.2rem;color:var(--brand)">' + esc(fmtMoney(r.mid)) + '</div></div>' +
          '<div class="stat"><div class="label">' + esc(t('pub.sal.highLabel')) + '</div><div class="value" style="font-size:1.2rem">' + esc(fmtMoney(r.high)) + '</div></div>' +
        '</div>' +
        '<p class="small muted mt-1">' + esc(t('pub.sal.basedOn', {
          list: arPhrase(r.sample, t('pub.sal.adOne'), t('pub.sal.adTwo'), t('pub.sal.adMany')),
          city: city ? t('pub.sal.inCity', { city: city }) : '',
          skill: skill ? t('pub.sal.withSkill', { skill: skill }) : '',
          median: fmtMoney(r.median), factor: fmtNum(r.factor)
        })) + '</p>' +
        '<div class="row mt-1"><a class="btn btn-outline btn-sm" data-link href="' + esc(similar) + '">' + esc(t('pub.sal.seeSimilar')) + '</a></div>';
    } catch (err) {
      if (request === version && form.isConnected) {
        box.innerHTML = '<p class="small" style="color:var(--danger)">' + esc(t('pub.sal.calcFailed')) + '</p>';
      }
    } finally {
      if (request === version && form.isConnected) {
        button.disabled = false;
        box.removeAttribute('aria-busy');
      }
    }
  }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!button.disabled) estimate();
  });
  cityField.addEventListener('change', estimate);
  yearsField.addEventListener('input', resetEstimate);
  skillField.addEventListener('input', resetEstimate);

  const sortSel = document.getElementById('citySort');
  function applySort(mode) {
    const list = document.getElementById('cityList');
    if (!list) return;
    const rows = Array.prototype.slice.call(list.querySelectorAll('a'));
    // الترتيب على الرقم اللي جاي من السيرفر (data-avg) مش على نص الراتب المعروض
    const avg = function (row) { return Number(row.getAttribute('data-avg')) || 0; };
    const count = function (row) { return Number(row.getAttribute('data-jobs')) || 0; };
    rows.sort(function (a, b) {
      if (mode === 'jobs') return count(b) - count(a);
      return mode === 'low' ? avg(a) - avg(b) : avg(b) - avg(a);
    });
    rows.forEach(function (r) { list.appendChild(r); });
  }
  if (sortParam !== 'high') applySort(sortParam);
  if (sortSel) sortSel.addEventListener('change', function () {
    applySort(sortSel.value);
    try {
      const u = new URLSearchParams(location.search);
      if (sortSel.value === 'high') u.delete('sort'); else u.set('sort', sortSel.value);
      const qs = u.toString();
      history.replaceState({}, '', location.pathname + (qs ? '?' + qs : ''));
    } catch (e) { /* متصفح قديم */ }
    toast(t('pub.sal.sorted'));
  });
}

// ---------- نموذج التقديم المضمّن في موقع الشركة ----------

export async function embedPage(ctx) {
  const id = ctx && ctx.params ? ctx.params.id : '';
  let data = null;
  try {
    data = await api('/public/jobs/' + id);
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(t('pub.emb.notFound')) + '</h2><p>' + esc(err.message) + '</p></div>';
    return;
  }
  const j = data.job;
  document.body.classList.add('embed-mode');
  main().innerHTML =
    '<div class="card">' +
      '<h2 class="mb-1">' + esc(j.title) + '</h2>' +
      '<div class="muted small">' + esc(j.company ? j.company.name : '') + ' · ' + esc(j.city) + ' · ' +
        esc(fmtSalary(j.salaryMin, j.salaryMax)) + '</div>' +
      '<p class="mt-2 small">' + esc(j.summary || (j.description || '').slice(0, 300)) + '</p>' +
      '<div class="row mb-2">' + (j.skills || []).map(function (s) { return '<span class="chip chip-brand">' + esc(skillLabel(s)) + '</span>'; }).join('') + '</div>' +
      '<form id="embedForm">' +
        '<div class="grid grid-2">' +
          '<div class="field"><label>' + esc(t('pub.emb.name')) + '</label><input class="input" name="name" required /></div>' +
          '<div class="field"><label>' + esc(t('pub.emb.email')) + '</label><input class="input" type="email" name="email" dir="ltr" required /></div>' +
          '<div class="field"><label>' + esc(t('pub.emb.phone')) + '</label><input class="input" name="phone" dir="ltr" /></div>' +
          '<div class="field"><label>' + esc(t('pub.co.city')) + '</label><input class="input" name="city" /></div>' +
        '</div>' +
        '<div class="field"><label>' + esc(t('pub.emb.cover')) + '</label><textarea class="textarea" name="coverLetter" rows="3"></textarea></div>' +
        '<div class="field"><label>' + esc(t('pub.apply.filesLabel')) + '</label>' +
          '<input type="file" id="embedFiles" multiple hidden />' +
          '<div class="row" style="gap:8px;align-items:center">' +
            '<button type="button" class="btn btn-outline btn-sm" id="embedPickFiles">' + esc(t('pub.apply.pickFiles')) + '</button>' +
            '<span class="small muted" id="embedFilesName">' + esc(t('pub.apply.noFiles')) + '</span>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="embedClearFiles" hidden>' + esc(t('pub.apply.clearFiles')) + '</button>' +
          '</div>' +
          '<div class="hint">' + esc(t('pub.emb.filesHint')) + '</div></div>' +
        '<div id="embedMsg"></div>' +
        '<button class="btn btn-primary btn-block" type="submit">' + esc(t('pub.emb.submit')) + '</button>' +
      '</form>' +
      '<p class="small muted mt-2">' + esc(t('pub.emb.note')) + '</p>' +
    '</div>';

  // ملفات التقديم: نفس حد التقديم العادي — ٣ ملفات و٢ ميجا للملف
  const embedFiles = document.getElementById('embedFiles');
  const embedFilesName = document.getElementById('embedFilesName');
  const embedClear = document.getElementById('embedClearFiles');
  function syncEmbedFiles() {
    const list = Array.from(embedFiles.files || []);
    embedFilesName.textContent = list.length ? list.map(function (f) { return f.name; }).join('، ') : t('pub.apply.noFiles');
    embedClear.hidden = !list.length;
  }
  document.getElementById('embedPickFiles').addEventListener('click', function () { embedFiles.click(); });
  embedClear.addEventListener('click', function () { embedFiles.value = ''; syncEmbedFiles(); });
  embedFiles.addEventListener('change', syncEmbedFiles);

  document.getElementById('embedForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type=submit]');
    // الزرار بيتقفل وقت الإرسال عشان الضغط مرتين ما يبعتش طلبين
    if (btn.disabled) return;
    const body = formData(form);
    body.jobId = j.id;
    const email = String(body.email || '').trim();
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = t('pub.emb.sending');
    document.getElementById('embedMsg').innerHTML = '';
    try {
      // الملفات بتتحول لـdata URL وتتبعت مع نفس الطلب، زي التقديم العادي
      const picked = Array.from(embedFiles.files || []).slice(0, 3);
      if (picked.length) {
        const payload = [];
        for (const f of picked) {
          if (f.size > 2 * 1024 * 1024) {
            document.getElementById('embedMsg').innerHTML = '<div class="error-text">' + esc(t('pub.emb.fileTooBig', { name: f.name })) + '</div>';
            btn.disabled = false; btn.textContent = original; return;
          }
          const dataUrl = await new Promise(function (resolve) { const fr = new FileReader(); fr.onload = function () { resolve(fr.result); }; fr.readAsDataURL(f); });
          payload.push({ name: f.name, type: f.type, data: dataUrl });
        }
        body.files = payload;
      }
      const res = await api('/public/apply', { method: 'POST', body: body });
      document.getElementById('embedMsg').innerHTML =
        '<div class="card mb-2" style="background:var(--brand-100)"><strong>' + esc(t('pub.emb.sent')) + '</strong>' +
        '<div class="small">' + esc(t('pub.emb.sentBody', { email: email })) + '</div></div>';
      btn.textContent = t('pub.emb.sentBtn');
      Array.prototype.forEach.call(form.querySelectorAll('input, textarea'), function (f) { f.readOnly = true; });
      // لينك المتابعة للسجل: الحساب اللي بيتعمل من النموذج ملوش كلمة سر معروفة للمتقدم
      const box = document.getElementById('embedMsg');
      if (res && res.created) {
        box.insertAdjacentHTML('beforeend', '<p class="small muted">' + esc(t('pub.emb.sentCreated')) + '</p>');
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = original;
      document.getElementById('embedMsg').innerHTML = '<div class="error-text mb-1">' + esc(err.message) + '</div>';
    }
  });
}
