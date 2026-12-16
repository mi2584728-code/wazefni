// ============================================================
// pages-me.js — صفحات الباحث عن عمل: الملف، السيرة الذاتية،
// الطلبات، المحفوظات، والرسائل.
// ============================================================

import {
  state, api, esc, icon, avatar, jobLogo, badge, fmtDate, fmtDateTime,
  fmtRelative, fmtSalary, fmtMoney, fmtDayShort, fmtTime, LABELS, sourceLabel, toast, openModal, confirmDialog, navigate,
  loading, formData, askPushPermission, arPhrase, arNoun, notifHref, dlFileName, parseNum
} from './core.js';
// ui/uiPlural/uiNoun: نفس أسماء i18n لكن مسمّاة كده عشان الصفحات فيها متغيّرات اسمها t
import { t as ui, tPlural as uiPlural } from './i18n-keys.js';

// عزل الأرقام جوه نص عربي (نفس اتفاقية core.js)
const LRI = '\u2066';
const PDI = '\u2069';

const main = function () { return document.getElementById('main'); };

function requireRole(role) {
  if (!state.user) {
    navigate('/login?next=' + encodeURIComponent(location.pathname));
    return false;
  }
  if (role && state.user.role !== role) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.guard.title')) + '</h2><p>' +
      esc(ui('me.guard.signInAs')) + ' ' + esc(role === 'seeker' ? ui('me.guard.seeker') : ui('me.guard.employer')) + ' ' + esc(ui('me.guard.tail')) + '</p></div>';
    return false;
  }
  return true;
}

// ---------- الملف الشخصي ----------

export async function profilePage() {
  if (!requireRole()) return;
  let data;
  try {
    data = await api('/me/profile');
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.pf.loadFail')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('me.pf.loadFailBody')) + '</p>' +
      '<button class="btn btn-primary" id="pfRetry" data-retry>' + esc(ui('me.pf.retry')) + '</button></div>';
    const r = document.getElementById('pfRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; profilePage(); });
    return;
  }
  const u = data.user;
  const comp = data.completeness;

  main().innerHTML =
    '<div class="row-between mb-2"><h1 class="mb-0">' + esc(ui('me.pf.title')) + '</h1>' +
      '<div class="row"><a class="btn btn-outline btn-sm" href="/me/cv" data-link>' + icon('doc', 15) + ' ' + esc(ui('me.pf.myCv')) + '</a>' +
      '<button class="btn btn-outline btn-sm" id="exportBtn">' + esc(ui('me.pf.export')) + '</button></div></div>' +
    '<div class="grid profile-layout">' +
      '<div class="stack">' +
        '<div class="card text-center">' +
          (u.avatarUrl
            ? '<img src="' + esc(u.avatarUrl) + '" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover;margin:0 auto;display:block" />'
            : avatar(u, 'lg')) +
          '<label class="btn btn-ghost btn-sm mt-1" style="cursor:pointer">' + esc(ui('me.pf.changePhoto')) +
            '<input type="file" id="avatarInput" accept="image/png,image/jpeg" hidden /></label>' +
          '<h3 class="mt-1 mb-0">' + esc(u.name) + '</h3>' +
          '<div class="muted small">' + esc(u.title || ui('me.pf.noTitle')) + '</div>' +
          '<div class="row" style="justify-content:center;margin-top:8px">' +
            '<span class="chip">' + esc(u.city || ui('me.pf.noCity')) + '</span>' +
            '<span class="chip">' + uiPlural('me.pf.years', u.years || 0) + '</span></div>' +
          '<div class="divider"></div>' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.pf.completeness')) + '</span><strong>' + comp.percent + '%</strong></div>' +
          '<div class="score-bar" style="width:100%;margin-top:6px"><i style="width:' + comp.percent + '%"></i></div>' +
          '<div class="hint mt-1">' + esc(ui('me.pf.steps', { done: comp.done, total: comp.total })) + '</div>' +
        '</div>' +
        '<div class="card"><h4>' + esc(ui('me.pf.cvTitle')) + '</h4>' +
          (u.cvFile
            ? '<div class="row-between"><div><strong class="bidi-ltr" dir="ltr">' + esc(u.cvFile.name) + '</strong>' +
              '<div class="muted small">' + esc(ui('me.pf.kb', { n: Math.round(u.cvFile.size / 1024) })) + ' · ' + fmtDate(u.cvFile.uploadedAt) + '</div></div>' +
              '<a class="btn btn-sm btn-outline" href="/api/me/cv" target="_blank">' + esc(ui('me.pf.view')) + '</a></div>' +
              '<button class="btn btn-ghost btn-sm mt-1" id="removeCv">' + esc(ui('me.pf.removeCv')) + '</button>'
            : '<p class="small muted">' + esc(ui('me.pf.noCv')) + '</p>') +
          '<label class="btn btn-outline btn-sm btn-block mt-1" style="cursor:pointer">' +
            icon('upload', 15) + ' ' + esc(ui('me.pf.uploadFile')) +
            '<input type="file" id="cvInput" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt" hidden /></label>' +
          '<a class="btn btn-ghost btn-sm btn-block mt-1" href="/me/cv" data-link>' + esc(ui('me.pf.buildCv')) + '</a>' +
        '</div>' +
        '<div class="card" id="readinessCard"><h4>' + esc(ui('me.pf.readiness')) + '</h4>' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.pf.score')) + '</span><strong id="readyScore">—</strong></div>' +
          '<div class="score-bar" style="width:100%;margin-top:6px"><i id="readyBar" style="width:0%"></i></div>' +
          '<ul class="small muted mt-1" id="readyTips" style="padding-inline-start:16px;margin-bottom:8px"></ul>' +
          '<button class="btn btn-outline btn-sm btn-block" id="skillTestBtn">' + esc(ui('me.pf.skillTest')) + '</button>' +
          '<div id="verifiedSkills" class="row mt-1"></div>' +
        '</div>' +
        '<div class="card"><h4>' + esc(ui('me.pf.accountSettings')) + '</h4>' +
          '<label class="switch mb-1"><input type="checkbox" id="openToWork" ' + (u.openToWork ? 'checked' : '') + ' />' +
            '<span class="track"></span> ' + esc(ui('me.pf.openToWork')) + '</label>' +
          '<button class="btn btn-outline btn-sm btn-block mt-1" id="pwBtn">' + esc(ui('me.pf.changePw')) + '</button>' +
          '<button class="btn btn-ghost btn-sm btn-block mt-1" id="deleteBtn" style="color:var(--danger)">' + esc(ui('me.pf.deleteAccount')) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="stack">' +
        '<form class="card" id="profileForm" novalidate>' +
          '<h3>' + esc(ui('me.pf.basicTitle')) + '</h3>' +
          '<div class="grid grid-2">' +
            '<div class="field"><label>' + esc(ui('me.pf.fName')) + '</label><input class="input" name="name" value="' + esc(u.name) + '" /></div>' +
            '<div class="field"><label>' + esc(ui('me.pf.fTitle')) + '</label><input class="input" name="title" value="' + esc(u.title) + '" placeholder="' + esc(ui('me.pf.fTitlePh')) + '" /></div>' +
            '<div class="field"><label>' + esc(ui('me.pf.fCity')) + '</label><input class="input" name="city" value="' + esc(u.city) + '" /></div>' +
            '<div class="field"><label>' + esc(ui('me.pf.fPhone')) + '</label><input class="input" name="phone" value="' + esc(u.phone) + '" dir="ltr" /></div>' +
            '<div class="field"><label>' + esc(ui('me.pf.fYears')) + '</label><input class="input" name="years" type="number" min="0" max="60" value="' + (u.years || 0) + '" /></div>' +
            '<div class="field"><label>' + esc(ui('me.pf.fEducation')) + '</label><select class="select" name="educationLevel">' +
              Object.keys(LABELS.education).map(function (k) {
                return '<option value="' + k + '" ' + (u.educationLevel === k ? 'selected' : '') + '>' + LABELS.education[k] + '</option>';
              }).join('') + '</select></div>' +
          '</div>' +
          '<div class="field"><label>' + esc(ui('me.pf.fVideo')) + '</label>' +
            '<input class="input" name="videoUrl" dir="ltr" placeholder="https://youtu.be/..." value="' + esc(u.videoUrl || '') + '" /></div>' +
          '<label class="switch mb-2"><input type="checkbox" id="hideContact" ' + (u.hideContact ? 'checked' : '') + ' />' +
            '<span class="track"></span> ' + esc(ui('me.pf.hideContact')) + '</label>' +
          '<div class="field"><label>' + esc(ui('me.pf.fBio')) + '</label>' +
            '<textarea class="textarea" name="bio" rows="4" maxlength="1200">' + esc(u.bio) + '</textarea>' +
            '<div class="hint">' + esc(ui('me.pf.fBioHint')) + '</div></div>' +
          '<div class="field"><label>' + esc(ui('me.pf.fSkills')) + '</label>' +
            '<div class="row" id="skillsBox"></div>' +
            '<div class="row mt-1"><input class="input" id="skillInput" placeholder="' + esc(ui('me.pf.skillPh')) + '" style="flex:1" />' +
            '<button type="button" class="btn btn-outline btn-sm" id="addSkill">' + esc(ui('me.pf.add')) + '</button></div>' +
          '</div>' +
          '<div class="divider"></div>' +
          '<div class="row-between"><h3 class="mb-0">' + esc(ui('me.pf.expTitle')) + '</h3>' +
            '<button type="button" class="btn btn-outline btn-sm" id="addExp">' + esc(ui('me.pf.addExp')) + '</button></div>' +
          '<div id="expList" class="stack mt-1"></div>' +
          '<div class="divider"></div>' +
          '<div class="row-between"><h3 class="mb-0">' + esc(ui('me.pf.eduTitle')) + '</h3>' +
            '<button type="button" class="btn btn-outline btn-sm" id="addEdu">' + esc(ui('me.pf.addEdu')) + '</button></div>' +
          '<div id="eduList" class="stack mt-1"></div>' +
          '<div class="divider"></div>' +
          '<div class="row-between"><h3 class="mb-0">' + esc(ui('me.pf.certTitle')) + '</h3>' +
            '<button type="button" class="btn btn-outline btn-sm" id="addCert">' + esc(ui('me.pf.addCert')) + '</button></div>' +
          '<div id="certList" class="stack mt-1"></div>' +
          '<div class="divider"></div>' +
          '<div class="row-between"><h3 class="mb-0">' + esc(ui('me.pf.linksTitle')) + '</h3>' +
            '<button type="button" class="btn btn-outline btn-sm" id="addLink">' + esc(ui('me.pf.addLink')) + '</button></div>' +
          '<div id="linkList" class="stack mt-1"></div>' +
          '<button class="btn btn-primary mt-2" type="submit">' + esc(ui('me.pf.save')) + '</button>' +
        '</form>' +
      '</div>' +
    '</div>';

  let skills = (u.skills || []).slice();
  let experience = JSON.parse(JSON.stringify(u.experience || []));
  let education = JSON.parse(JSON.stringify(u.education || []));
  let links = JSON.parse(JSON.stringify(u.links || []));
  let certifications = JSON.parse(JSON.stringify(u.certifications || []));

  function renderSkills() {
    document.getElementById('skillsBox').innerHTML = skills.map(function (s) {
      return '<span class="chip chip-brand" data-skill="' + esc(s) + '">' + esc(s) + '<span class="x">×</span></span>';
    }).join('') || '<span class="muted small">' + esc(ui('me.pf.noSkills')) + '</span>';
    document.querySelectorAll('#skillsBox .x').forEach(function (x) {
      x.addEventListener('click', function () {
        const gone = x.parentElement.getAttribute('data-skill');
        const at = skills.indexOf(gone);
        skills = skills.filter(function (s) { return s !== gone; });
        renderSkills();
        // شيل مهارة كان على طول من غير رجعة — «تراجع» بيرجّعها مكانها
        toast(ui('me.pf.skillRemoved', { s: gone }), 'success', {
          action: ui('common.undo'),
          onAction: function () {
            if (skills.indexOf(gone) === -1) {
              skills.splice(at < 0 ? skills.length : at, 0, gone);
              renderSkills();
            }
          }
        });
      });
    });
  }
  function addSkill() {
    const input = document.getElementById('skillInput');
    const v = input.value.trim();
    // كان بيرجع بالسكوت لما الحقل فاضي — المستخدم يشوف الزرار «مش شغال»
    if (!v) { toast(ui('me.pf.needSkill'), 'error'); input.focus(); return; }
    // «JAVASCRIPT» جنب «javascript» كانت بتتضاف مرتين — المقارنة بحروف صغيرة
    if (skills.some(function (s2) { return String(s2).toLowerCase() === v.toLowerCase(); })) {
      toast(ui('emp.ed.errSkillDup', { s: v }), 'error');
      input.value = '';
      return;
    }
    skills.push(v);
    input.value = '';
    renderSkills();
  }
  document.getElementById('addSkill').addEventListener('click', addSkill);
  document.getElementById('skillInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addSkill(); }
  });
  renderSkills();

  function renderExp() {
    const box = document.getElementById('expList');
    box.innerHTML = experience.map(function (e, i) {
      return '<div class="card" style="padding:12px;background:var(--surface-2)">' +
        '<div class="grid grid-2">' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.role')) + '</label><input class="input" data-exp="' + i + '" data-key="role" value="' + esc(e.role || '') + '" /></div>' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.company')) + '</label><input class="input" data-exp="' + i + '" data-key="company" value="' + esc(e.company || '') + '" /></div>' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.from')) + '</label><input class="input" data-exp="' + i + '" data-key="from" value="' + esc(e.from || '') + '" placeholder="2023" /></div>' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.to')) + '</label><input class="input" data-exp="' + i + '" data-key="to" value="' + esc(e.to || '') + '" placeholder="2025" /></div>' +
        '</div>' +
        '<div class="field mt-1 mb-0"><label>' + esc(ui('me.pf.shortDesc')) + '</label><textarea class="textarea" rows="2" data-exp="' + i + '" data-key="desc">' + esc(e.desc || '') + '</textarea></div>' +
        '<div class="row-between mt-1"><label class="check"><input type="checkbox" data-exp="' + i + '" data-key="current" ' + (e.current ? 'checked' : '') + ' /> ' + esc(ui('me.pf.stillHere')) + '</label>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-del-exp="' + i + '" style="color:var(--danger)">' + esc(ui('me.nt.delete')) + '</button></div>' +
      '</div>';
    }).join('') || '<p class="small muted">' + esc(ui('me.pf.noExp')) + '</p>';
    box.querySelectorAll('[data-exp]').forEach(function (input) {
      input.addEventListener('input', function () {
        const i = Number(input.getAttribute('data-exp'));
        const key = input.getAttribute('data-key');
        experience[i][key] = input.type === 'checkbox' ? input.checked : input.value;
      });
    });
    box.querySelectorAll('[data-del-exp]').forEach(function (b) {
      b.addEventListener('click', function () {
        experience.splice(Number(b.getAttribute('data-del-exp')), 1);
        renderExp();
      });
    });
  }
  function renderEdu() {
    const box = document.getElementById('eduList');
    box.innerHTML = education.map(function (e, i) {
      return '<div class="card" style="padding:12px;background:var(--surface-2)">' +
        '<div class="grid grid-2">' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.degree')) + '</label><input class="input" data-edu="' + i + '" data-key="degree" value="' + esc(e.degree || '') + '" /></div>' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.school')) + '</label><input class="input" data-edu="' + i + '" data-key="school" value="' + esc(e.school || '') + '" /></div>' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.from')) + '</label><input class="input" data-edu="' + i + '" data-key="from" value="' + esc(e.from || '') + '" /></div>' +
          '<div class="field mb-0"><label>' + esc(ui('me.pf.to')) + '</label><input class="input" data-edu="' + i + '" data-key="to" value="' + esc(e.to || '') + '" /></div>' +
        '</div>' +
        '<button type="button" class="btn btn-ghost btn-sm mt-1" data-del-edu="' + i + '" style="color:var(--danger)">' + esc(ui('me.nt.delete')) + '</button>' +
      '</div>';
    }).join('') || '<p class="small muted">' + esc(ui('me.pf.noEdu')) + '</p>';
    box.querySelectorAll('[data-edu]').forEach(function (input) {
      input.addEventListener('input', function () {
        const i = Number(input.getAttribute('data-edu'));
        education[i][input.getAttribute('data-key')] = input.value;
      });
    });
    box.querySelectorAll('[data-del-edu]').forEach(function (b) {
      b.addEventListener('click', function () {
        education.splice(Number(b.getAttribute('data-del-edu')), 1);
        renderEdu();
      });
    });
  }
  function renderLinks() {
    const box = document.getElementById('linkList');
    box.innerHTML = links.map(function (l, i) {
      return '<div class="row"><input class="input" data-link-i="' + i + '" data-key="label" value="' + esc(l.label || '') + '" placeholder="GitHub" style="max-width:140px" />' +
        '<input class="input" data-link-i="' + i + '" data-key="url" value="' + esc(l.url || '') + '" placeholder="https://..." style="flex:1" dir="ltr" />' +
        '<button type="button" class="btn btn-ghost btn-sm" data-del-link="' + i + '" style="color:var(--danger)">×</button></div>';
    }).join('') || '<p class="small muted">' + esc(ui('me.pf.noLinks')) + '</p>';
    box.querySelectorAll('[data-link-i]').forEach(function (input) {
      input.addEventListener('input', function () {
        const i = Number(input.getAttribute('data-link-i'));
        links[i][input.getAttribute('data-key')] = input.value;
      });
    });
    box.querySelectorAll('[data-del-link]').forEach(function (b) {
      b.addEventListener('click', function () {
        links.splice(Number(b.getAttribute('data-del-link')), 1);
        renderLinks();
      });
    });
  }
  function renderCerts() {
    const box = document.getElementById('certList');
    box.innerHTML = certifications.map(function (c, i) {
      return '<div class="row"><input class="input" data-cert="' + i + '" data-key="name" value="' + esc(c.name || '') + '" placeholder="' + esc(ui('me.pf.certName')) + '" style="flex:1" />' +
        '<input class="input" data-cert="' + i + '" data-key="issuer" value="' + esc(c.issuer || '') + '" placeholder="' + esc(ui('me.pf.issuer')) + '" style="max-width:140px" />' +
        '<input class="input" data-cert="' + i + '" data-key="year" value="' + esc(c.year || '') + '" placeholder="' + esc(ui('me.pf.year')) + '" style="max-width:90px" />' +
        '<button type="button" class="btn btn-ghost btn-sm" data-del-cert="' + i + '" style="color:var(--danger)">×</button></div>';
    }).join('') || '<p class="small muted">' + esc(ui('me.pf.noCerts')) + '</p>';
    box.querySelectorAll('[data-cert]').forEach(function (input) {
      input.addEventListener('input', function () {
        certifications[Number(input.getAttribute('data-cert'))][input.getAttribute('data-key')] = input.value;
      });
    });
    box.querySelectorAll('[data-del-cert]').forEach(function (b) {
      b.addEventListener('click', function () {
        certifications.splice(Number(b.getAttribute('data-del-cert')), 1);
        renderCerts();
      });
    });
  }
  document.getElementById('addCert').addEventListener('click', function () {
    certifications.push({ name: '', issuer: '', year: '' });
    renderCerts();
  });

  document.getElementById('addExp').addEventListener('click', function () {
    experience.push({ role: '', company: '', from: '', to: '', current: false, desc: '' });
    renderExp();
  });
  document.getElementById('addEdu').addEventListener('click', function () {
    education.push({ degree: '', school: '', from: '', to: '' });
    renderEdu();
  });
  document.getElementById('addLink').addEventListener('click', function () {
    links.push({ label: '', url: '' });
    renderLinks();
  });
  renderExp(); renderEdu(); renderLinks(); renderCerts();

  document.getElementById('profileForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    // قبل كده: قيمة برّه المدى (سنوات خبرة 999) كانت بتوقف الإرسال بفقاعة
    // المتصفح بالإنجليزي من غير أي رسالة مننا، فالزرار يبان «مش شغال»
    const yearsEl = e.target.querySelector('[name="years"]');
    const yearsVal = parseNum(yearsEl.value);
    if (yearsEl.value !== '' && (!Number.isFinite(yearsVal) || yearsVal < 0 || yearsVal > 60)) {
      toast(ui('me.pf.errYears'), 'error');
      yearsEl.focus();
      return;
    }
    const data2 = formData(e.target);
    data2.years = String(parseNum(data2.years) || 0);   // كيبورد عربي بيكتب ٣
    const saveBtn = e.target.querySelector('button[type=submit]');
    if (saveBtn && saveBtn.disabled) return; // دبل كليك كان بيبعت حفظين
    if (saveBtn) saveBtn.disabled = true;
    try {
      const res = await api('/me/profile', {
        method: 'PATCH',
        body: Object.assign(data2, {
          skills: skills, experience: experience, education: education, links: links,
          certifications: certifications, hideContact: document.getElementById('hideContact').checked
        })
      });
      state.user = res.user;
      window.__wz.refreshHeader();
      toast(ui('me.pf.savedToast'), 'success');
      profilePage();
    } catch (err) {
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.pf.saveFail'), 'error');
      if (saveBtn) saveBtn.disabled = false;
    }
  });

  document.getElementById('openToWork').addEventListener('change', async function (e) {
    const box = e.target;
    const want = box.checked;
    box.disabled = true;
    try {
      await api('/me/profile', { method: 'PATCH', body: { openToWork: want } });
      if (state.user) state.user.openToWork = want;
      toast(want ? ui('me.pf.openToast') : ui('me.pf.closedToast'), 'success');
    } catch (err) {
      // رجّع المفتاح لحالته الحقيقية بدل ما يفضل مقلوب من غير ما يتخزن
      box.checked = !want;
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.pf.openFail'), 'error');
    } finally {
      box.disabled = false;
    }
  });

  document.getElementById('cvInput').addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return toast(ui('me.pf.fileTooBig', { n: 4 }), 'error');
    const reader = new FileReader();
    // أثناء الرفع مفيش أي مؤشر — الزرار بيقول «بيترفع…» وبيتقفل
    const upLabel = document.querySelector('label.btn[for], label.btn');
    reader.onload = async function () {
      const label = Array.from(document.querySelectorAll('label.btn')).filter(function (l) { return l.querySelector('#cvInput'); })[0];
      const old = label ? label.innerHTML : '';
      if (label) { label.innerHTML = esc(ui('me.pf.cvUploading')); label.style.pointerEvents = 'none'; }
      try {
        const res = await api('/me/cv', {
          method: 'POST',
          body: { name: file.name, type: file.type, data: reader.result }
        });
        state.user.cvFile = res.cvFile;
        toast(ui('me.pf.cvUploaded'), 'success');
        profilePage();
      } catch (err) {
        const m = String((err && err.message) || '');
        toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.pf.cvUploadFail'), 'error');
        if (label) { label.innerHTML = old; label.style.pointerEvents = ''; }
      }
    };
    reader.readAsDataURL(file);
  });

  const removeCv = document.getElementById('removeCv');
  if (removeCv) removeCv.addEventListener('click', async function () {
    if (!(await confirmDialog(ui('me.pf.delCvTitle'), ui('me.pf.delCvBody'), ui('me.pf.delCvOk')))) return;
    if (removeCv.disabled) return;
    removeCv.disabled = true;
    // الحذف كان من غير try/catch: لو فشل مفيش أي رسالة والسيرة تفضل معروضة
    try {
      await api('/me/cv', { method: 'DELETE' });
      state.user.cvFile = null;
      toast(ui('me.pf.cvDeleted'), 'success');
      profilePage();
    } catch (err) {
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.pf.cvDeleteFail'), 'error');
      removeCv.disabled = false;
    }
  });

  document.getElementById('exportBtn').addEventListener('click', async function () {
    const btn = document.getElementById('exportBtn');
    btn.disabled = true;
    let data2;
    try { data2 = await api('/me/export'); }
    catch (err) { toast(err.message, 'error'); btn.disabled = false; return; }
    btn.disabled = false;
    const blob = new Blob([JSON.stringify(data2, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'wazefni-my-data.json';
    a.click();
    toast(ui('me.pf.exportToast'), 'success');
  });

  document.getElementById('pwBtn').addEventListener('click', function () {
    openModal({
      title: ui('me.pf.pwTitle'),
      body: '<div class="field"><label>' + esc(ui('me.pf.curPw')) + '</label><input class="input" type="password" id="curPw" /></div>' +
        '<div class="field"><label>' + esc(ui('me.pf.newPw')) + '</label><input class="input" type="password" id="newPw" /></div>',
      footer: '<button class="btn btn-primary" id="savePw">' + esc(ui('me.pf.saveBtn')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#savePw').addEventListener('click', async function () {
          try {
            await api('/auth/password', {
              method: 'POST',
              body: { current: root.querySelector('#curPw').value, next: root.querySelector('#newPw').value }
            });
            close();
            toast(ui('me.pf.pwChanged'), 'success');
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    });
  });

  document.getElementById('deleteBtn').addEventListener('click', async function () {
    if (!(await confirmDialog(ui('me.pf.delTitle'), ui('me.pf.delBody'), ui('me.pf.delOk')))) return;
    await api('/me', { method: 'DELETE' });
    state.user = null;
    window.__wz.refreshHeader();
    toast(ui('me.pf.deletedToast'));
    navigate('/');
  });

  // ---------- صورة الملف ----------
  const avatarInput = document.getElementById('avatarInput');
  avatarInput.addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast(ui('me.pf.imgTooBig', { n: 2 }), 'error');
    const reader = new FileReader();
    reader.onload = async function () {
      try {
        await api('/me/avatar', { method: 'POST', body: { name: file.name, type: file.type, data: reader.result } });
        toast(ui('me.pf.photoToast'), 'success');
        profilePage();
      } catch (err) { toast(err.message, 'error'); }
    };
    reader.readAsDataURL(file);
  });

  // ---------- جاهزية الملف ----------
  (async function loadReadiness() {
    try {
      const data = await api('/me/readiness');
      document.getElementById('readyScore').textContent = data.score + '%';
      document.getElementById('readyBar').style.width = data.score + '%';
      document.getElementById('readyTips').innerHTML = (data.tips.slice(0, 4).map(function (t) {
        return '<li>' + esc(t) + '</li>';
      }).join('') || '<li>' + esc(ui('me.pf.ready')) + '</li>');
      document.getElementById('verifiedSkills').innerHTML = Object.keys(u.skillTests || {}).map(function (k) {
        const t = u.skillTests[k];
        return '<span class="chip ' + (t.passed ? 'chip-brand' : '') + '">' + esc(k) + ' ' + fmtNum(t.score) + '٪' + '</span>';
      }).join('');
    } catch (e) { /* صامت */ }
  })();

  document.getElementById('skillTestBtn').addEventListener('click', async function () {
    const btn0 = document.getElementById('skillTestBtn');
    let bank;
    try {
      bank = await api('/skills');
    } catch (err) {
      // قبل كده: فشل تحميل الاختبار = الزرار مبيعملش أي حاجة خالص
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.pf.testLoadFail'), 'error');
      return;
    }
    if (btn0) btn0.disabled = false;
    const options = bank.skills.map(function (sk) {
      return '<option value="' + esc(sk.skill) + '">' + esc(sk.label) + ' (' + esc(ui('me.pf.qCount', { n: sk.questions })) + ')</option>';
    }).join('');
    openModal({
      title: ui('me.pf.testTitle'),
      body: '<div class="field"><label>' + esc(ui('me.pf.pickSkill')) + '</label><select class="select" id="testSkill">' + options + '</select></div>' +
        '<button class="btn btn-primary btn-sm" id="startTest">' + esc(ui('me.pf.startTest')) + '</button><div id="testArea" class="mt-2"></div>',
      onMount: function (root) {
        root.querySelector('#startTest').addEventListener('click', async function () {
          const skill = root.querySelector('#testSkill').value;
          const area = root.querySelector('#testArea');
          let data;
          try {
            data = await api('/skills/test/' + skill);
          } catch (err) {
            const m = String((err && err.message) || '');
            area.innerHTML = '<div class="error-text">' + esc(/[\u0600-\u06FF]/.test(m) ? m : ui('me.pf.testLoadFail')) + '</div>';
            return;
          }
          root.querySelector('#testArea').innerHTML =
            (data.previous ? '<p class="small muted">' + esc(ui('me.pf.bestBefore', { n: data.previous.score })) + '</p>' : '') +
            data.questions.map(function (q, i) {
              return '<div class="card mb-1" style="padding:12px"><strong class="small">' + (i + 1) + '. ' + esc(q.text) + '</strong>' +
                q.options.map(function (o, oi) {
                  return '<label class="check mt-1"><input type="radio" name="q' + q.id + '" value="' + oi + '" /> ' + esc(o) + '</label>';
                }).join('') + '</div>';
            }).join('') +
            '<button class="btn btn-primary btn-sm mt-1" id="submitTest">' + esc(ui('me.pf.submitAnswers')) + '</button>' +
            '<div id="testResult" class="mt-1"></div>';
          root.querySelector('#submitTest').addEventListener('click', async function () {
            const answers = {};
            data.questions.forEach(function (q) {
              const picked = root.querySelector('input[name="q' + q.id + '"]:checked');
              if (picked) answers[q.id] = Number(picked.value);
            });
            const submitBtn = root.querySelector('#submitTest');
            if (submitBtn && submitBtn.disabled) return; // دبل كليك كان بيبعت الاختبار مرتين
            if (submitBtn) submitBtn.disabled = true;
            let res;
            try {
              res = await api('/skills/test', { method: 'POST', body: { skill: skill, answers: answers } });
            } catch (err) {
              // قبل كده: فشل الإرسال = مفيش أي رسالة وإجابات المستخدم تضيع
              const m = String((err && err.message) || '');
              root.querySelector('#testResult').innerHTML =
                '<div class="error-text">' + esc(/[\u0600-\u06FF]/.test(m) ? m : ui('me.pf.testSubmitFail')) + '</div>';
              if (submitBtn) submitBtn.disabled = false;
              return;
            }
            root.querySelector('#testResult').innerHTML =
              '<div class="card" style="background:var(--brand-100)"><strong>' + esc(ui('me.pf.yourScore', { n: res.result.score })) + '</strong>' +
              '<div class="small">' + esc(ui('me.pf.correctOf', { correct: res.result.correct, total: res.result.total })) + ' — ' +
              esc(res.result.passed ? ui('me.pf.passed') : ui('me.pf.need75')) + '</div></div>';
            toast(ui('me.pf.testSaved'), 'success');
          });
        });
      }
    });
  });
}

// ---------- السيرة الذاتية ----------

export async function cvPage() {
  if (!requireRole()) return;
  let user;
  try {
    user = (await api('/me/profile')).user;
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.cv.loadErr')) + '</h2><p>' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="cvRetry">' + esc(ui('me.cv.retry')) + '</button></div>';
    const r = document.getElementById('cvRetry');
    if (r) r.addEventListener('click', function () { cvPage(); });
    return;
  }
  let template = localStorage.getItem('wz-cv-template') || '1';

  function cvHtml() {
    const exp = (user.experience || []).map(function (e) {
      return '<li style="margin-bottom:8px"><strong>' + esc(e.role) + '</strong> — ' + esc(e.company) +
        ' <span style="color:#666">(' + esc(e.from || '') + ' - ' + esc(e.current ? ui('me.cv.now') : (e.to || '')) + ')</span>' +
        (e.desc ? '<div>' + esc(e.desc) + '</div>' : '') + '</li>';
    }).join('');
    const edu = (user.education || []).map(function (e) {
      return '<li><strong>' + esc(e.degree) + '</strong> — ' + esc(e.school) +
        ' <span style="color:#666">(' + esc(e.from || '') + ' - ' + esc(e.to || '') + ')</span></li>';
    }).join('');
    const certs = (user.certifications || []).map(function (c) {
      return '<li><strong>' + esc(c.name) + '</strong>' + (c.issuer ? ' — ' + esc(c.issuer) : '') +
        (c.year ? ' <span style="color:#666">(' + esc(c.year) + ')</span>' : '') + '</li>';
    }).join('');
    const sections = {
      bio: user.bio ? '<h2>' + esc(ui('me.cv.secBio')) + '</h2><div>' + esc(user.bio) + '</div>' : '',
      skills: (user.skills || []).length ? '<h2>' + esc(ui('me.cv.secSkills')) + '</h2><div>' + user.skills.map(function (sk) {
        const t = (user.skillTests || {})[sk];
        return esc(sk) + (t && t.passed ? ' ✓' : '');
      }).join(' · ') + '</div>' : '',
      experience: exp ? '<h2>' + esc(ui('me.cv.secExp')) + '</h2><ul>' + exp + '</ul>' : '',
      education: edu ? '<h2>' + esc(ui('me.cv.secEdu')) + '</h2><ul>' + edu + '</ul>' : '',
      certifications: certs ? '<h2>' + esc(ui('me.cv.secCerts')) + '</h2><ul>' + certs + '</ul>' : '',
      links: (user.links || []).length ? '<h2>' + esc(ui('me.cv.secLinks')) + '</h2><div>' +
        user.links.map(function (l) { return esc(l.label) + ': ' + esc(l.url); }).join('<br/>') + '</div>' : ''
    };
    const order = user.cvSections || ['bio', 'skills', 'experience', 'education', 'certifications', 'links'];
    return '<div class="cv-paper cv-template-' + template + '" id="cvPaper">' +
      '<div style="display:flex;gap:14px;align-items:center">' +
        (user.avatarUrl ? '<img src="' + esc(user.avatarUrl) + '" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover" />' : '') +
        '<div><h1>' + esc(user.name) + '</h1>' +
        '<div class="cv-role">' + esc(user.title || '') + '</div>' +
        '<div style="color:#555;font-size:.8rem;margin-top:6px">' +
          [user.city, user.phone, user.email].filter(Boolean).map(function (x, i) { return (i === 1 ? LRI + esc(x) + PDI : esc(x)); }).join(' · ') + '</div></div>' +
      '</div>' +
      order.map(function (k) { return sections[k] || ''; }).join('') +
    '</div>';
  }

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('me.cv.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('me.cv.sub')) + '</p></div>' +
      '<div class="row no-print">' +
        '<button class="btn btn-outline btn-sm" id="downloadHtml">' + icon('download', 15) + ' ' + esc(ui('me.cv.dlHtml')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="copyText">' + esc(ui('me.cv.copyText')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="docxBtn">' + esc(ui('me.cv.dlWord')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="coverBtn">' + esc(ui('me.cv.cover')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="matchBtn">' + esc(ui('me.cv.matchBtn')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="analyzeBtn">' + esc(ui('me.cv.analyze')) + '</button>' +
        '<button class="btn btn-primary btn-sm" id="printCv">' + icon('doc', 15) + ' ' + esc(ui('me.cv.print')) + '</button>' +
      '</div></div>' +
    '<div class="cv-layout">' +
      '<div class="stack no-print">' +
        '<div class="card" id="cvImportCard"><h3>' + esc(ui('me.cv.impTitle')) + '</h3>' +
          '<p class="small muted">' + esc(ui('me.cv.impBody')) + '</p>' +
          '<div class="row" style="gap:8px;flex-wrap:wrap">' +
            (user.cvFile ? '<button class="btn btn-primary btn-sm" id="cvParseStored">' + icon('doc', 15) + ' ' + esc(ui('me.cv.impStored')) + '</button>' : '') +
            '<label class="btn btn-outline btn-sm" for="cvParseFile">' + esc(ui('me.cv.impNew')) + '</label>' +
            '<input type="file" id="cvParseFile" accept=".pdf,.docx,.txt,.md" class="hidden" />' +
          '</div>' +
          '<div id="cvParseOut" class="mt-1"></div>' +
        '</div>' +
        '<div class="card"><h3>' + esc(ui('me.cv.template')) + '</h3>' +
          '<div class="stack">' +
            '<label class="check"><input type="radio" name="tpl" value="1" ' + (template === '1' ? 'checked' : '') + ' /> ' + esc(ui('me.cv.tpl1')) + '</label>' +
            '<label class="check"><input type="radio" name="tpl" value="2" ' + (template === '2' ? 'checked' : '') + ' /> ' + esc(ui('me.cv.tpl2')) + '</label>' +
            '<label class="check"><input type="radio" name="tpl" value="3" ' + (template === '3' ? 'checked' : '') + ' /> ' + esc(ui('me.cv.tpl3')) + '</label>' +
          '</div></div>' +
        '<div class="card"><h3>' + esc(ui('me.cv.order')) + '</h3><p class="small muted">' + esc(ui('me.cv.orderHint')) + '</p>' +
          '<div id="sectionOrder" class="stack"></div></div>' +
        '<div class="card"><h3>' + esc(ui('me.cv.tips')) + '</h3><ul class="small muted" style="padding-inline-start:18px">' +
          '<li>' + esc(ui('me.cv.tip1')) + '</li>' +
          '<li>' + esc(ui('me.cv.tip2')) + '</li>' +
          '<li>' + esc(ui('me.cv.tip3')) + '</li>' +
          '<li>' + esc(ui('me.cv.tip4')) + '</li></ul>' +
          '<a class="btn btn-outline btn-sm btn-block" href="/me/profile" data-link>' + esc(ui('me.cv.editProfile')) + '</a></div>' +
      '</div>' +
      '<div>' + cvHtml() + '</div>' +
    '</div>';

  // ---------- قراءة السيرة وملء البيانات بعد موافقة المستخدم ----------
  const cvParseOut = document.getElementById('cvParseOut');
  function renderParsed(res) {
    const f = res.fields || {};
    const cur = res.current || {};
    const src = (res.source && res.source.name) || '';
    const found = [f.name, f.title, f.phone, f.years, (f.skills || []).length].filter(Boolean).length;
    if (!found) {
      cvParseOut.innerHTML = '<p class="small" style="color:var(--danger)">' + esc(ui('me.cv.impNothing')) + '</p>';
      return;
    }
    // اللي لقيناه في السيرة بيتحط في الحقل، واللي مش موجود بيفضل فاضي
    // وقيمة الملف الشخصي الحالية بتظهر كتلميح — عشان مايبانش كأن السيرة قالته
    const row = function (label, id, value, type, hint, dir) {
      return '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' +
        '<input class="input" id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : String(value)) + '"' +
        (dir ? ' dir="' + dir + '"' : '') +
        (hint ? ' placeholder="' + esc(hint) + '"' : '') + ' /></div>';
    };
    // المهارات في مساحة نص بدل سطر واحد: السطر الواحد كان بيعرض آخر الكلمة بس فيبان مقطوع
    const skillsField = function (label, id, value, hint) {
      return '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' +
        '<textarea class="input" id="' + id + '" rows="3"' + (hint ? ' placeholder="' + esc(hint) + '"' : '') + '>' + esc(value == null ? '' : String(value)) + '</textarea></div>';
    };
    cvParseOut.innerHTML =
      '<p class="small muted">' + esc(ui('me.cv.impFound')) + ' · ' + esc(ui('me.cv.impSrc', { name: src })) + '</p>' +
      '<div class="grid grid-2" style="gap:10px">' +
        row(ui('me.pf.fName'), 'impName', f.name, 'text', cur.name) +
        row(ui('me.pf.fTitle'), 'impTitle', f.title, 'text', cur.title) +
        row(ui('me.pf.fPhone'), 'impPhone', f.phone, 'text', cur.phone, 'ltr') +
        row(ui('me.pf.fCity'), 'impCity', f.city, 'text', cur.city) +
        row(ui('me.pf.fYears'), 'impYears', f.years, 'number', cur.years ? String(cur.years) : '') +
        skillsField(ui('me.cv.impSkills'), 'impSkills', (f.skills || []).join(', '), (cur.skills || []).slice(0, 4).join(', ')) +
      '</div>' +
      ((f.education || []).length ? '<p class="small muted">' + esc(ui('me.cv.impEdu')) + ': ' + esc(f.education[0]) + '</p>' : '') +
      '<div class="row mt-1" style="gap:8px">' +
        '<button class="btn btn-primary btn-sm" id="impSave">' + esc(ui('me.cv.impSave')) + '</button>' +
        '<button class="btn btn-ghost btn-sm" id="impCancel">' + esc(ui('me.cv.impCancel')) + '</button></div>';
    document.getElementById('impCancel').addEventListener('click', function () { cvParseOut.innerHTML = ''; });
    document.getElementById('impSave').addEventListener('click', async function (ev) {
      const btn = ev.currentTarget;
      btn.disabled = true;
      const body = {
        name: document.getElementById('impName').value.trim(),
        title: document.getElementById('impTitle').value.trim(),
        phone: document.getElementById('impPhone').value.trim(),
        city: document.getElementById('impCity').value.trim(),
        years: parseNum(document.getElementById('impYears').value) || 0,
        skills: document.getElementById('impSkills').value.split(/[,،]/).map(function (x) { return x.trim(); }).filter(Boolean)
      };
      try {
        await api('/me/profile', { method: 'PATCH', body: body });
        toast(ui('me.cv.impSaved'), 'success');
        cvPage();
      } catch (err) {
        btn.disabled = false;
        toast((err && err.message) || ui('me.cv.impSaveFail'), 'error');
      }
    });
  }
  async function parseCv(file) {
    cvParseOut.innerHTML = '<p class="small muted">' + esc(ui('me.cv.impReading')) + '</p>';
    try {
      const body = {};
      if (file) {
        const data = await new Promise(function (resolve, reject) {
          const fr = new FileReader();
          fr.onload = function () { resolve(fr.result); };
          fr.onerror = function () { reject(new Error(ui('me.cv.impNothing'))); };
          fr.readAsDataURL(file);
        });
        body.file = { name: file.name, type: file.type, data: data };
      }
      const res = await api('/me/cv/parse', { method: 'POST', body: body });
      renderParsed(res);
    } catch (err) {
      cvParseOut.innerHTML = '<p class="small" style="color:var(--danger)">' + esc((err && err.message) || ui('me.cv.impNothing')) + '</p>';
    }
  }
  const parseStoredBtn = document.getElementById('cvParseStored');
  if (parseStoredBtn) parseStoredBtn.addEventListener('click', function () { parseStoredBtn.disabled = true; parseCv(null); });
  document.getElementById('cvParseFile').addEventListener('change', function (e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast(ui('me.pf.fileTooBig', { n: 2 }), 'error'); e.target.value = ''; return; }
    parseCv(file);
  });

  document.querySelectorAll('[name=tpl]').forEach(function (r) {
    r.addEventListener('change', function () {
      template = r.value;
      localStorage.setItem('wz-cv-template', template);
      document.querySelector('.cv-paper').className = 'cv-paper cv-template-' + template;
    });
  });
  document.getElementById('printCv').addEventListener('click', function () { window.print(); });
  document.getElementById('downloadHtml').addEventListener('click', function () {
    const html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(ui('me.cv.dlTitle', { name: user.name })) + '</title>' +
      '<style>body{font-family:Cairo,Tahoma,sans-serif;line-height:1.8;max-width:800px;margin:40px auto;padding:0 20px;color:#1a1a1a}h1{color:#0b6553;margin-bottom:2px}h2{font-size:1rem;color:#0b6553;border-bottom:2px solid #0b6553;padding-bottom:3px;margin-top:18px}ul{padding-inline-start:18px}</style></head><body>' +
      document.getElementById('cvPaper').innerHTML + '</body></html>';
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = dlFileName('cv-' + String(user.name || ''), 'wazefni-cv') + '.html';
    a.click();
    toast(ui('me.cv.dlDone'), 'success');
  });
  document.getElementById('docxBtn').addEventListener('click', async function (e) {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      // لينك مباشر كان بيستبدل الصفحة بـJSON لو التصدير فشل
      const res = await fetch('/api/me/cv/docx', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(ui('me.cv.docxFailed'));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dlFileName('cv-' + String(user.name || ''), 'wazefni-cv') + '.docx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast(ui('me.cv.docxDone'), 'success');
    } catch (err) {
      const msg = String(err && err.message || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('me.cv.docxFailed'), 'error');
    } finally {
      btn.disabled = false;
    }
  });
  document.getElementById('copyText').addEventListener('click', async function () {
    const text = document.getElementById('cvPaper').innerText;
    try {
      await navigator.clipboard.writeText(text);
      toast(ui('me.cv.copyDone'), 'success');
    } catch (e) { toast(ui('me.cv.copyBlocked'), 'error'); }
  });

  const SECTION_LABELS = {
    bio: ui('me.cv.secBio'), skills: ui('me.cv.secSkills'), experience: ui('me.cv.secExp'),
    education: ui('me.cv.secEdu'), certifications: ui('me.cv.secCerts'), links: ui('me.cv.secLinks')
  };
  let order = (user.cvSections || ['bio', 'skills', 'experience', 'education', 'certifications', 'links']).slice();
  function renderOrder() {
    const box = document.getElementById('sectionOrder');
    box.innerHTML = order.map(function (k, i) {
      return '<div class="row" draggable="true" data-sec="' + k + '" style="cursor:grab">' +
        '<span class="chip" style="flex:1">' + SECTION_LABELS[k] + '</span>' +
        // أول عنصر مالوش فوق وآخر عنصر مالوش تحت: الزرار كان شغال وبيعمل لا شيء
        '<button class="btn btn-ghost btn-sm" data-up="' + i + '"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="btn btn-ghost btn-sm" data-down="' + i + '"' + (i === order.length - 1 ? ' disabled' : '') + '>↓</button></div>';
    }).join('');
    box.querySelectorAll('[data-up]').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-up'));
        if (i > 0) { const t = order[i - 1]; order[i - 1] = order[i]; order[i] = t; saveOrder(); }
      });
    });
    box.querySelectorAll('[data-down]').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.getAttribute('data-down'));
        if (i < order.length - 1) { const t = order[i + 1]; order[i + 1] = order[i]; order[i] = t; saveOrder(); }
      });
    });
    let dragKey = null;
    box.querySelectorAll('[data-sec]').forEach(function (row) {
      row.addEventListener('dragstart', function () { dragKey = row.getAttribute('data-sec'); });
      row.addEventListener('dragover', function (e) { e.preventDefault(); });
      row.addEventListener('drop', function (e) {
        e.preventDefault();
        const target = row.getAttribute('data-sec');
        if (!dragKey || dragKey === target) return;
        order = order.filter(function (k) { return k !== dragKey; });
        order.splice(order.indexOf(target), 0, dragKey);
        dragKey = null;
        saveOrder();
      });
    });
  }
  let lastSavedOrder = order.slice();
  async function saveOrder() {
    renderOrder();
    user.cvSections = order.slice();
    document.querySelector('.cv-paper').outerHTML = cvHtml();
    // قبل كده: الخطأ كان بيتاكل والتوست يقول «اتحفظ» — المستخدم يفتح السيرة بعدين يلاقي الترتيب القديم
    try {
      await api('/me/profile', { method: 'PATCH', body: { cvSections: order } });
      lastSavedOrder = order.slice();
      toast(ui('me.cv.orderSaved'), 'success');
    } catch (err) {
      // لو الحفظ فشل، الشاشة ترجع للترتيب اللي على السيرفر — مش تفضل مبيّنة ترتيب مش محفوظ
      order = lastSavedOrder.slice();
      user.cvSections = order.slice();
      renderOrder();
      document.querySelector('.cv-paper').outerHTML = cvHtml();
      toast(ui('me.cv.orderFail', { m: err.message }), 'error');
    }
  }
  renderOrder();

  document.getElementById('coverBtn').addEventListener('click', async function () {
    let jobs;
    try { jobs = await api('/jobs?limit=30'); }
    catch (err) { toast(err.message, 'error'); return; }
    if (!jobs.jobs || !jobs.jobs.length) { toast(ui('me.cv.noJobsYet'), 'error'); return; }
    openModal({
      title: ui('me.cv.coverTitle'),
      wide: true,
      body: '<div class="field"><label>' + esc(ui('me.cv.pickJob')) + '</label><select class="select" id="clJob">' +
        jobs.jobs.map(function (j) { return '<option value="' + esc(j.id) + '">' + esc(j.title) + ' — ' + esc(j.company ? j.company.name : '') + '</option>'; }).join('') +
        '</select></div><button class="btn btn-primary btn-sm" id="genCl">' + esc(ui('me.cv.generate')) + '</button>' +
        '<textarea class="textarea mt-2" id="clText" rows="10"></textarea>' +
        '<button class="btn btn-outline btn-sm mt-1" id="copyCl">' + esc(ui('me.cv.copy')) + '</button>',
      onMount: function (root) {
        root.querySelector('#genCl').addEventListener('click', async function () {
          const btn = root.querySelector('#genCl');
          btn.disabled = true;
          try {
            const res = await api('/me/cover-letter', { method: 'POST', body: { jobId: root.querySelector('#clJob').value } });
            root.querySelector('#clText').value = res.text;
          } catch (err) { toast(err.message, 'error'); }
          finally { btn.disabled = false; }
        });
        root.querySelector('#copyCl').addEventListener('click', async function () {
          const val = root.querySelector('#clText').value;
          if (!val) { toast(ui('me.cv.genFirst'), 'error'); return; }
          try {
            await navigator.clipboard.writeText(val);
            toast(ui('me.cv.copied'), 'success');
          } catch (e) { toast(ui('me.cv.copyBlocked'), 'error'); }
        });
      }
    });
  });

  document.getElementById('matchBtn').addEventListener('click', async function () {
    let jobs;
    try { jobs = await api('/jobs?limit=30'); }
    catch (err) { toast(err.message, 'error'); return; }
    if (!jobs.jobs || !jobs.jobs.length) { toast(ui('me.cv.noJobsYet'), 'error'); return; }
    openModal({
      title: ui('me.cv.matchTitle'),
      body: '<div class="field"><label>' + esc(ui('me.cv.pickJob')) + '</label><select class="select" id="mJob">' +
        jobs.jobs.map(function (j) { return '<option value="' + esc(j.id) + '">' + esc(j.title) + '</option>'; }).join('') +
        '</select></div><button class="btn btn-primary btn-sm" id="runMatch">' + esc(ui('me.cv.runMatch')) + '</button><div id="matchOut" class="mt-2"></div>',
      onMount: function (root) {
        root.querySelector('#runMatch').addEventListener('click', async function () {
          const btn = root.querySelector('#runMatch');
          btn.disabled = true;
          let res;
          try {
            res = await api('/me/cv/match', { method: 'POST', body: { jobId: root.querySelector('#mJob').value } });
          } catch (err) { toast(err.message, 'error'); btn.disabled = false; return; }
          btn.disabled = false;
          root.querySelector('#matchOut').innerHTML =
            '<div class="card"><div class="row-between"><strong>' + esc(ui('me.cv.overall')) + '</strong><strong>' + fmtNum(res.overall) + '٪' + '</strong></div>' +
            '<div class="score-bar" style="width:100%;margin-top:6px"><i style="width:' + res.overall + '%"></i></div>' +
            '<div class="small muted mt-1">' + esc(ui(res.fromCv ? 'me.cv.matchSubCv' : 'me.cv.matchSub', { a: res.skillScore, b: res.textScore })) + '</div>' +
            (res.fromCv ? '<div class="small muted">' + esc(ui('me.cv.matchFromCv', { n: res.cvSkills })) + '</div>' : '') +
            (res.yearsGap ? '<div class="small muted">' + esc(ui('me.cv.matchYearsGap', { a: res.years, b: res.yearsGap })) + '</div>' : '') +
            '<div class="row mt-1">' + res.matched.map(function (x) { return '<span class="chip chip-brand">' + esc(x) + '</span>'; }).join('') + '</div>' +
            '<p class="small mt-1">' + esc(res.advice) + '</p></div>';
        });
      }
    });
  });

  // تحليل السيرة بقواعد ذكية (بند 70)
  const analyzeBtn = document.getElementById('analyzeBtn');
  if (analyzeBtn) analyzeBtn.addEventListener('click', async function () {
    analyzeBtn.disabled = true;
    try {
      const res = await api('/me/cv/analyze', { method: 'POST' });
      openModal({
        title: ui('me.cv.analyzeTitle'),
        wide: true,
        body:
          '<div class="card mb-2" style="background:var(--surface-2)">' +
            '<div class="row-between"><strong>' + esc(ui('me.cv.scoreLabel')) + '</strong><strong>' + esc(ui('me.cv.scoreLine', { n: res.score, grade: res.grade })) + '</strong></div>' +
            '<div class="score-bar" style="width:100%;margin-top:8px"><i style="width:' + res.score + '%"></i></div>' +
            '<div class="small muted mt-1">' + esc(ui('me.cv.stats', { w: res.stats.experienceWords, a: res.stats.actionVerbs, n: res.stats.numbers, s: res.stats.skills })) + '</div>' +
          '</div>' +
          '<h4>' + esc(ui('me.cv.sections')) + '</h4><div class="row mb-2">' + res.sections.map(function (s) {
            return '<span class="chip ' + (s.ok ? 'chip-brand' : 'chip-danger') + '">' + (s.ok ? '✓ ' : '✗ ') + esc(s.label) + '</span>';
          }).join('') + '</div>' +
          '<h4>' + esc(ui('me.cv.improve')) + '</h4>' +
          (res.tips.length ? '<ul class="small" style="padding-inline-start:18px">' + res.tips.map(function (t) {
            return '<li>' + esc(t) + '</li>';
          }).join('') + '</ul>' : '<p class="small muted">' + esc(ui('me.cv.allGood')) + '</p>'),
        footer: '<button class="btn btn-ghost" data-close>' + esc(ui('me.cv.ok')) + '</button>'
      });
    } catch (err) { toast(err.message, 'error'); }
    analyzeBtn.disabled = false;
  });
}

// ---------- طلباتي ----------

// فلتر وترتيب الصفحة بيفضلوا زي ما هما بعد أي إجراء (سحب طلب مثلًا)
let apUiState = { stage: '', sort: 'new' };

export async function applicationsPage() {
  if (!requireRole()) return;
  let data;
  try {
    data = await api('/me/applications');
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.ap.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="apRetry">' + esc(ui('me.ap.retry')) + '</button></div>';
    const r = document.getElementById('apRetry');
    if (r) r.addEventListener('click', function () { applicationsPage(); });
    return;
  }
  const stages = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'];
  const visibleCount = data.applications.filter(function (a) { return a.status !== 'withdrawn'; }).length;

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('me.ap.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('me.ap.sub', { n: uiPlural('me.ap.count', data.applications.length) })) + '</p></div>' +
      '<div class="row"><button class="btn btn-outline btn-sm" id="cmpApps">' + esc(ui('me.ap.compare')) + '</button>' +
      '<button class="btn btn-outline btn-sm" id="apCsv">' + esc(ui('me.ap.csv')) + '</button>' +
      '<a class="btn btn-outline btn-sm" href="/me/activity" data-link>' + esc(ui('me.ap.activity')) + '</a>' +
      '<a class="btn btn-primary btn-sm" href="/jobs" data-link>' + esc(ui('me.ap.findJob')) + '</a></div></div>' +
    '<div id="reminders"></div>' +
    '<div class="kpis mb-2">' +
      stages.slice(0, 5).map(function (s) {
        return '<div class="stat"><div class="label">' + LABELS.stage[s] + '</div><div class="value">' + (data.counts[s] || 0) + '</div></div>';
      }).join('') +
    '</div>' +
    '<div class="row mb-2" style="gap:8px;flex-wrap:wrap">' +
      '<select class="select" id="appSort" style="max-width:190px">' +
        '<option value="new">' + esc(ui('me.ap.sortNew')) + '</option>' +
        '<option value="old">' + esc(ui('me.ap.sortOld')) + '</option>' +
        '<option value="match">' + esc(ui('me.ap.sortMatch')) + '</option>' +
        '<option value="stage">' + esc(ui('me.ap.sortStage')) + '</option>' +
      '</select></div>' +
    '<div class="row mb-2" id="stageFilter">' +
      // العدّاد كان بيحسب المسحوب كمان والقايمة بتخفيه — بقى زي اللي معروض
      '<button class="chip chip-click' + (apUiState.stage ? '' : ' chip-brand') + '" data-stage="">' + esc(ui('me.ap.all', { n: visibleCount })) + '</button>' +
      stages.map(function (s) {
        return '<button class="chip chip-click" data-stage="' + s + '">' + LABELS.stage[s] + ' (' + (data.counts[s] || 0) + ')</button>';
      }).join('') +
    '</div>' +
    '<div id="appList" class="stack"></div>';

  // ترتيب القائمة: الأحدث/الأقدم/أعلى توافق/أبعد مرحلة في المسار
  let appSort = apUiState.sort || 'new';
  const STAGE_ORDER = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'];
  function sortApps(list) {
    const out = list.slice();
    if (appSort === 'old') out.sort(function (a, b) { return new Date(a.createdAt) - new Date(b.createdAt); });
    else if (appSort === 'match') out.sort(function (a, b) { return ((b.match && b.match.total) || 0) - ((a.match && a.match.total) || 0); });
    else if (appSort === 'stage') out.sort(function (a, b) { return STAGE_ORDER.indexOf(b.status) - STAGE_ORDER.indexOf(a.status); });
    else out.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    return out;
  }
  function render(stage) {
    const list = sortApps(stage
      ? data.applications.filter(function (a) { return a.status === stage; })
      : data.applications.filter(function (a) { return a.status !== 'withdrawn'; }));
    const box = document.getElementById('appList');
    if (!list.length) {
      // «لسه مقدمتش على وظائف» مش صح لو الفلتر على مرحلة فاضية
      box.innerHTML = stage
        ? '<div class="empty"><div class="icon">📄</div><h3>' + esc(ui('me.ap.emptyFiltered')) + '</h3>' +
          '<button class="btn btn-outline" id="apClearStage">' + esc(ui('me.ap.all', { n: visibleCount })) + '</button></div>'
        : '<div class="empty"><div class="icon">📄</div><h3>' + esc(ui('me.ap.emptyTitle')) + '</h3>' +
          '<p>' + esc(ui('me.ap.emptyBody')) + '</p><a class="btn btn-primary" href="/jobs" data-link>' + esc(ui('me.ap.emptyCta')) + '</a></div>';
      const clearBtn = document.getElementById('apClearStage');
      if (clearBtn) clearBtn.addEventListener('click', function () {
        apUiState.stage = '';
        document.querySelectorAll('#stageFilter [data-stage]').forEach(function (x) { x.className = 'chip chip-click'; });
        const allChip = document.querySelector('#stageFilter [data-stage=""]');
        if (allChip) allChip.className = 'chip chip-click chip-brand';
        render('');
      });
      return;
    }
    box.innerHTML = list.map(function (a) {
      return '<div class="card">' +
        '<div class="row-between">' +
          '<div class="row">' + jobLogo(a.company) +
            '<div><strong>' + esc(a.job ? a.job.title : '') + '</strong>' +
            '<div class="muted small">' + esc(a.company ? a.company.name : '') + ' · ' + esc(a.job ? a.job.city : '') + ' · ' + fmtRelative(a.createdAt) + '</div></div>' +
          '</div>' +
          '<div class="row">' + badge(a.status) +
            (a.match ? '<span class="chip chip-brand">' + esc(ui('me.ap.matchChip', { n: a.match.total })) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="divider"></div>' +
        '<div class="grid grid-2" style="gap:14px">' +
          '<div><h4 class="mb-1">' + esc(ui('me.ap.track')) + '</h4><ul class="timeline">' +
            a.timeline.map(function (t) {
              return '<li><strong>' + LABELS.stage[t.status] + '</strong>' +
                '<span class="when">' + fmtDateTime(t.at) + '</span></li>';
            }).join('') + '</ul></div>' +
          '<div><h4 class="mb-1">' + esc(ui('me.ap.details')) + '</h4>' +
            '<div class="small muted">' + (a.cvFile ? esc(ui('me.ap.cvAttached')) + ' <span class="filename" dir="ltr">' + esc(a.cvFile) + '</span>' : esc(ui('me.ap.noCv'))) + '</div>' +
            (a.coverLetter ? '<p class="small mt-1">' + esc(a.coverLetter.length > 180 ? a.coverLetter.slice(0, 180) + '…' : a.coverLetter) + '</p>' : '') +
            '<div class="row mt-1">' +
              '<button class="btn btn-outline btn-sm" data-view="' + a.id + '">' + esc(ui('me.ap.quick')) + '</button>' +
              '<a class="btn btn-ghost btn-sm" data-link href="/me/applications/' + esc(a.id) + '">' + esc(ui('me.ap.page')) + '</a>' +
              '<button class="btn btn-ghost btn-sm" data-cmp="' + a.id + '">' + esc(ui('me.ap.compareBtn')) + '</button>' +
              '<button class="btn btn-outline btn-sm" data-msg="' + a.id + '">' + esc(ui('me.ap.message')) + '</button>' +
              (['hired', 'withdrawn'].indexOf(a.status) === -1
                ? '<button class="btn btn-ghost btn-sm" data-withdraw="' + a.id + '" style="color:var(--danger)">' + esc(ui('me.ap.withdraw')) + '</button>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    box.querySelectorAll('[data-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        const app = data.applications.filter(function (x) { return x.id === b.getAttribute('data-view'); })[0];
        openModal({
          title: ui('me.ap.modalTitle', { title: app.job ? app.job.title : '' }),
          body: '<div class="row-between mb-2"><span>' + badge(app.status) + '</span>' +
            '<span class="muted small">' + fmtDateTime(app.createdAt) + '</span></div>' +
            (app.match ? '<div class="card mb-2" style="background:var(--surface-2)"><strong>' + esc(ui('me.ap.scoreLine', { n: app.match.total })) + '</strong>' +
              '<div class="small muted mt-1">' + esc(ui('me.ap.matched', { list: app.match.matchedSkills.join('، ') || ui('me.ap.none') })) + '</div>' +
              '<div class="small muted">' + esc(ui('me.ap.missing', { list: app.match.missingSkills.join('، ') || ui('me.ap.none') })) + '</div></div>' : '') +
            '<h4>' + esc(ui('me.ap.cover')) + '</h4><p class="small">' + esc(app.coverLetter || ui('me.ap.noCover')) + '</p>' +
            (app.answers.length ? '<h4>' + esc(ui('me.ap.answers')) + '</h4>' + app.answers.map(function (x) {
              return '<div class="small mb-1"><strong>' + esc(x.q) + '</strong><div class="muted">' + esc(x.a) + '</div></div>';
            }).join('') : '') +
            '<h4>' + esc(ui('me.ap.trackShort')) + '</h4><ul class="timeline">' + app.timeline.map(function (t) {
              return '<li><strong>' + LABELS.stage[t.status] + '</strong><span class="when">' + fmtDateTime(t.at) + '</span></li>';
            }).join('') + '</ul>' +
            '<h4>' + esc(ui('me.ap.rateExp')) + '</h4><div class="row" id="expStars">' +
              [1, 2, 3, 4, 5].map(function (n) {
                return '<button class="icon-btn" data-exp="' + n + '" style="color:' +
                  (app.experience && app.experience.rating >= n ? '#f59e0b' : 'var(--muted)') + '">★</button>';
              }).join('') + '</div>' +
            '<div id="expDone" class="small muted mt-1">' +
              (app.experience ? esc(ui('me.ap.rated', { n: app.experience.rating })) : '') + '</div>',
          onMount: function (root) {
            root.querySelectorAll('[data-exp]').forEach(function (b) {
              b.addEventListener('click', async function () {
                const rating = Number(b.getAttribute('data-exp'));
                // بدون try/catch كان الفشل بيسيب النجوم زي ما هي من غير أي كلمة
                try {
                  await api('/applications/' + app.id + '/rate', { method: 'POST', body: { rating: rating } });
                } catch (err) {
                  toast(ui('me.ap.rateFail'), 'error');
                  return;
                }
                root.querySelectorAll('[data-exp]').forEach(function (x) {
                  x.style.color = Number(x.getAttribute('data-exp')) <= rating ? '#f59e0b' : 'var(--muted)';
                });
                root.querySelector('#expDone').textContent = ui('me.ap.ratedToast', { n: rating });
                toast(ui('me.ap.thanksToast'), 'success');
              });
            });
          }
        });
      });
    });

    box.querySelectorAll('[data-cmp]').forEach(function (b) {
      b.addEventListener('click', function () {
        const id = b.getAttribute('data-cmp');
        const i = cmpIds.indexOf(id);
        if (i === -1) { cmpIds.push(id); b.classList.add('btn-primary'); toast(ui('me.ap.addedCmp', { n: cmpIds.length })); }
        else { cmpIds.splice(i, 1); b.classList.remove('btn-primary'); }
      });
    });

    box.querySelectorAll('[data-msg]').forEach(function (b) {
      b.addEventListener('click', async function () {
        try {
          const res = await api('/threads', { method: 'POST', body: { applicationId: b.getAttribute('data-msg') } });
          navigate('/messages/' + res.thread.id);
        } catch (e) { toast(e.message, 'error'); }
      });
    });

    box.querySelectorAll('[data-withdraw]').forEach(function (b) {
      b.addEventListener('click', async function () {
        if (!(await confirmDialog(ui('me.ap.wdTitle'), ui('me.ap.wdBody'), ui('me.ap.wdOk')))) return;
        try {
          await api('/applications/' + b.getAttribute('data-withdraw') + '/withdraw', { method: 'POST' });
          toast(ui('me.ap.wdToast'));
          applicationsPage();
        } catch (e) { toast(e.message, 'error'); }
      });
    });
  }

  // تذكيرات
  api('/me/reminders').then(function (res) {
    const box = document.getElementById('reminders');
    if (!res.reminders.length) return;
    box.innerHTML = '<div class="card mb-2" style="background:var(--accent-100)">' +
      res.reminders.map(function (r) { return '<div class="small">• ' + esc(r.text) + '</div>'; }).join('') + '</div>';
  }).catch(function () {});

  // مقارنة الطلبات
  const cmpBtn = document.getElementById('cmpApps');
  let cmpIds = [];
  cmpBtn.addEventListener('click', async function () {
    if (cmpIds.length < 2) return toast(ui('me.ap.needTwo'), 'error');
    const res = await api('/me/applications/compare?ids=' + cmpIds.join(','));
    openModal({
      title: ui('me.ap.cmpTitle'),
      wide: true,
      body: '<div class="table-wrap"><table class="table"><thead><tr><th></th>' +
        res.applications.map(function (a) { return '<th>' + esc(a.title) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        [[ui('me.ap.rowStage'), function (a) { return badge(a.status); }],
         [ui('me.ap.rowScore'), function (a) { return a.score + '%'; }],
         [ui('me.ap.rowCity'), function (a) { return esc(a.city); }],
         [ui('me.ap.rowSalary'), function (a) { return a.salary ? fmtSalary(a.salary, a.salary) : '—'; }],
         [ui('me.ap.rowSteps'), function (a) { return a.steps; }],
         [ui('me.ap.rowApplied'), function (a) { return fmtDate(a.createdAt); }]].map(function (row) {
          return '<tr><td class="muted small">' + row[0] + '</td>' +
            res.applications.map(function (a) { return '<td>' + row[1](a) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>'
    });
  });

  let curStage = apUiState.stage || '';
  document.querySelectorAll('#stageFilter [data-stage]').forEach(function (b) {
    if (b.getAttribute('data-stage') === curStage && curStage) b.className = 'chip chip-click chip-brand';
    b.addEventListener('click', function () {
      document.querySelectorAll('#stageFilter [data-stage]').forEach(function (x) { x.className = 'chip chip-click'; });
      b.className = 'chip chip-click chip-brand';
      curStage = b.getAttribute('data-stage');
      apUiState.stage = curStage;
      render(curStage);
    });
  });
  const sortSel = document.getElementById('appSort');
  if (sortSel) {
    sortSel.value = appSort;
    sortSel.addEventListener('change', function () {
      appSort = sortSel.value;
      apUiState.sort = appSort;
      render(curStage);
    });
  }

  // تصدير CSV: لينك مباشر كان بيستبدل الصفحة بـJSON لو فشل
  const csvBtn = document.getElementById('apCsv');
  if (csvBtn) csvBtn.addEventListener('click', async function () {
    csvBtn.disabled = true;
    try {
      const res = await fetch('/api/me/applications/export', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(ui('me.ap.csvFail'));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'my-applications.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast(ui('me.ap.csv'), 'success');
    } catch (err) {
      const msg = String(err && err.message || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('me.ap.csvFail'), 'error');
    } finally { csvBtn.disabled = false; }
  });
  render(curStage);
}

// ---------- المحفوظات ----------

function searchChips(q) {
  q = q || {};
  const out = [];
  if (q.q) out.push(ui('me.search.q', { v: q.q }));
  if (q.city) out.push(q.city);
  if (q.dept) out.push(LABELS.dept[q.dept] || q.dept);
  if (q.type) out.push(LABELS.type[q.type] || q.type);
  if (q.mode) out.push(LABELS.mode[q.mode] || q.mode);
  if (q.skill) out.push(ui('me.search.skill', { v: q.skill }));
  return out;
}

export async function savedPage() {
  if (!requireRole()) return;
  let jobs, searches;
  try {
    const res = await Promise.all([api('/me/saved-jobs'), api('/saved-searches')]);
    jobs = res[0]; searches = res[1];
  } catch (err) {
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.sv.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="svRetry">' + esc(ui('me.sv.retry')) + '</button></div>';
    const r = document.getElementById('svRetry');
    if (r) r.addEventListener('click', function () { savedPage(); });
    return;
  }
  // أي إجراء هنا كان من غير معالجة فشل: الزرار يسكت من غير أي كلمة
  function svFail(err) {
    const msg = String(err && err.message || '');
    toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('me.sv.actionFail'), 'error');
  }
  const list = searches.searches;
  const active = list.filter(function (s) { return s.alerts; }).length;
  const fresh = list.reduce(function (n, s) { return n + (s.newSince || 0); }, 0);

  main().innerHTML =
    '<h1>' + esc(ui('me.sv.title')) + '</h1>' +
    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div><div class="row-between mb-1"><h2 class="mb-0">' + esc(ui('me.sv.jobsTitle', { n: jobs.total })) + '</h2>' +
        (jobs.jobs.length ? '<button class="btn btn-ghost btn-sm" id="savedCsv">' + esc(ui('me.sv.csv')) + '</button>' : '') + '</div>' +
        (jobs.jobs.length
          ? '<div class="card mb-2" style="background:var(--surface-2)"><div class="row" style="flex-wrap:wrap;gap:6px">' +
              '<input class="input" id="savedQ" placeholder="' + esc(ui('me.sv.searchPh')) + '" style="max-width:200px" />' +
              '<select class="select" id="savedSort" style="max-width:170px">' +
                '<option value="recent">' + esc(ui('me.sv.sortRecent')) + '</option>' +
                '<option value="salary">' + esc(ui('me.sv.sortSalary')) + '</option>' +
                '<option value="deadline">' + esc(ui('me.sv.sortDeadline')) + '</option>' +
              '</select>' +
              '<button class="btn btn-ghost btn-sm" id="savedSelectAll">' + esc(ui('me.sv.selectAll')) + '</button>' +
              '<button class="btn btn-ghost btn-sm" id="savedRemoveSel" disabled>' + esc(ui('me.sv.removeSel')) + '</button>' +
            '</div><div class="sum-note mt-1" id="savedSummary"></div></div>'
          : '') +
        '<div class="stack" id="savedJobs"></div></div>' +
      '<div><div class="row-between mb-1"><h2 class="mb-0">' + esc(ui('me.sv.searchesTitle', { n: list.length })) + '</h2>' +
        '<button class="btn btn-ghost btn-sm" id="searchCsv">' + esc(ui('me.sv.csv')) + '</button></div>' +

        (list.length
          ? '<div class="card mb-2" style="background:var(--surface-2)"><div class="row-between" style="flex-wrap:wrap;gap:8px">' +
              '<div><strong class="sum-line">' + uiPlural('me.sv.count', list.length) + ' · ' + esc(ui('me.sv.activeOf', { n: active })) + '</strong>' +
              '<div class="sum-note">' + (fresh ? esc(ui('me.sv.fresh', { n: uiPlural('me.sv.freshRes', fresh) })) : esc(ui('me.sv.noFresh'))) + '</div></div>' +
              '<div class="row" style="flex-wrap:wrap;gap:6px">' +
                '<button class="btn btn-primary btn-sm" id="runAll">' + esc(ui('me.sv.runAll')) + '</button>' +
                '<button class="btn btn-outline btn-sm" id="pauseAll">' + esc(active ? ui('me.sv.pauseAllBtn') : ui('me.sv.resumeAllBtn')) + '</button>' +
              '</div></div></div>'
          : '') +

        '<div id="searchSuggestions" class="mb-2"></div>' +
        '<div class="stack" id="searchList">' +
          (list.length ? list.map(function (s, idx) {
            const chips = searchChips(s.query);
            const on = !!s.alerts;
            return '<div class="card" draggable="true" data-search-row="' + s.id + '">' +
              '<div class="row-between" style="align-items:flex-start;flex-wrap:wrap;gap:10px">' +
                '<div style="min-width:0;flex:1">' +
                  '<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">' +
                    '<strong>' + esc(s.name) + '</strong>' +
                    ((s.newSince || 0) > 0 ? '<span class="chip chip-accent chip-lg">' + esc(ui('me.sv.newChip', { n: s.newSince })) + '</span>' : '') +
                    (on ? '' : '<span class="chip chip-lg">' + esc(ui('me.sv.alertsOff')) + '</span>') +
                  '</div>' +
                  '<div class="chips mt-1">' + (chips.length
                    ? chips.map(function (c) { return '<span class="chip chip-lg">' + esc(c) + '</span>'; }).join('')
                    : '<span class="chip chip-lg">' + esc(ui('me.sv.allJobs')) + '</span>') + '</div>' +
                  '<div class="sum-note">' + (s.lastRunAt
                      ? uiPlural('me.sv.resultsNow', s.matches) + ' · ' + esc(on ? (s.frequency === 'weekly' ? ui('me.sv.alertWeekly') : ui('me.sv.alertDaily')) : ui('me.sv.noAlert')) + ' · ' + esc(ui('me.sv.lastRun', { when: fmtRelative(s.lastRunAt) }))
                      : esc(on ? (s.frequency === 'weekly' ? ui('me.sv.alertWeekly') : ui('me.sv.alertDaily')) : ui('me.sv.noAlert')) + ' · ' + esc(ui('me.sv.neverRun'))) + '</div>' +
                '</div>' +
                '<div class="row" style="flex-wrap:wrap;gap:6px">' +
                  '<button class="btn btn-outline btn-sm" data-run="' + s.id + '">' + esc(ui('me.sv.run')) + '</button>' +
                  '<button class="btn btn-outline btn-sm" data-toggle="' + s.id + '" data-on="' + (on ? '1' : '0') + '">' +
                    (on ? ui('me.sv.alertOffBtn') : ui('me.sv.alertOnBtn')) + '</button>' +
                  '<button class="btn btn-ghost btn-sm" data-more="' + s.id + '">' + esc(ui('me.sv.more')) + '</button>' +
                  '<button class="btn btn-ghost btn-sm" data-up="' + s.id + '" title="' + esc(ui('me.sv.moveUp')) + '" aria-label="' + esc(ui('me.sv.moveUp')) + '"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
                  '<button class="btn btn-ghost btn-sm" data-down="' + s.id + '" title="' + esc(ui('me.sv.moveDown')) + '" aria-label="' + esc(ui('me.sv.moveDown')) + '"' + (idx === list.length - 1 ? ' disabled' : '') + '>↓</button>' +
                '</div>' +
              '</div>' +
              ((s.newSince || 0) > 0
                ? '<div class="row mt-1"><button class="btn btn-ghost btn-sm" data-seen="' + s.id + '">' + esc(ui('me.sv.markSeen')) + '</button></div>'
                : '') +
            '</div>';
          }).join('') : '<div class="empty">' + esc(ui('me.sv.emptySearches')) + '<div class="mt-1"><a class="btn btn-primary btn-sm" data-link href="/jobs">' + esc(ui('me.sv.makeSearch')) + '</a></div></div>') +
        '</div></div>' +
    '</div>';

  // ---------- وظائف محفوظة: بحث وفرز وتحديد وعدّاد وتراجع ----------
  const savedJobs = jobs.jobs || [];
  const savedState = { q: '', sort: 'recent', sel: {} };

  function daysToDeadline(j) {
    if (!j.deadline) return null;
    return Math.ceil((new Date(j.deadline).getTime() - Date.now()) / 86400000);
  }

  function deadlineChip(j) {
    const d = daysToDeadline(j);
    if (d === null) return '';
    if (d < 0) return '<span class="chip chip-danger">' + esc(ui('me.sv.closed')) + '</span>';
    if (d === 0) return '<span class="chip chip-accent">' + esc(ui('me.sv.dueToday')) + '</span>';
    if (d <= 3) return '<span class="chip chip-accent">' + esc(ui('me.sv.daysLeft', { n: uiPlural('me.sv.days', d) })) + '</span>';
    return '<span class="chip">' + esc(ui('me.sv.daysLeft', { n: uiPlural('me.sv.days', d) })) + '</span>';
  }

  function renderSavedJobs() {
    const box = document.getElementById('savedJobs');
    if (!box) return;
    const q = savedState.q.trim().toLowerCase();
    let rows = savedJobs.filter(function (j) {
      if (!q) return true;
      return (String(j.title) + ' ' + String(j.city || '') + ' ' + String((j.company && j.company.name) || '')).toLowerCase().indexOf(q) !== -1;
    });
    if (savedState.sort === 'salary') rows = rows.slice().sort(function (a, b) { return (b.salaryMax || 0) - (a.salaryMax || 0); });
    else if (savedState.sort === 'deadline') rows = rows.slice().sort(function (a, b) {
      const da = daysToDeadline(a); const db = daysToDeadline(b);
      return (da === null ? 9999 : da) - (db === null ? 9999 : db);
    });
    else rows = rows.slice().reverse();

    const soon = savedJobs.filter(function (j) { const d = daysToDeadline(j); return d !== null && d >= 0 && d <= 7; }).length;
    const sum = document.getElementById('savedSummary');
    if (sum) {
      sum.textContent = uiPlural('me.sv.savedCount', savedJobs.length) +
        (soon ? ' · ' + uiPlural('me.sv.soonLine', soon) : ' · ' + ui('me.sv.noSoon')) +
        (q ? ' · ' + ui('me.sv.showing', { n: rows.length }) : '');
    }

    savedState.rows = rows;
    box.innerHTML = rows.length ? rows.map(function (j) {
      const checked = savedState.sel[j.id] ? ' checked' : '';
      return '<div class="card"><div class="row-between" style="gap:10px;align-items:flex-start">' +
        '<div class="row" style="gap:8px;align-items:flex-start">' +
          '<input type="checkbox" data-savedcheck="' + esc(j.id) + '"' + checked + ' aria-label="' + esc(ui('me.sv.pickJob')) + '" />' +
          jobLogo(j.company) +
          '<div><a href="/jobs/' + esc(j.id) + '" data-link><strong>' + esc(j.title) + '</strong></a>' +
          '<div class="muted small">' + esc(j.company ? j.company.name : '') + (j.city && j.city !== (LABELS.mode[j.workMode] || '') ? ' · ' + esc(j.city) : '') + (j.workMode ? ' · ' + esc(LABELS.mode[j.workMode] || j.workMode) : '') + '</div>' +
          '<div class="row mt-1" style="gap:6px;flex-wrap:wrap">' + deadlineChip(j) +
            (j.createdAt ? '<span class="chip">' + esc(ui('me.sv.published', { when: fmtRelative(j.createdAt) })) + '</span>' : '') + '</div></div>' +
        '</div>' +
        '<div class="row" style="gap:6px"><span class="salary small">' + esc(fmtSalary(j.salaryMin, j.salaryMax)) + '</span>' +
        '<button class="btn btn-ghost btn-sm" data-unsave="' + esc(j.id) + '">' + esc(ui('me.sv.remove')) + '</button></div>' +
      '</div></div>';
    }).join('') : '<div class="empty">' + (q ? esc(ui('me.sv.emptyMatch', { q: savedState.q })) : esc(ui('me.sv.emptySaved'))) + '</div>';

    box.querySelectorAll('[data-unsave]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const id = b.getAttribute('data-unsave');
        const job = savedJobs.filter(function (j) { return j.id === id; })[0];
        try {
          await api('/jobs/' + id + '/save', { method: 'DELETE' });
        } catch (err) { svFail(err); return; }
        const idx = savedJobs.indexOf(job);
        if (idx !== -1) savedJobs.splice(idx, 1);
        renderSavedJobs();
        toast(ui('me.sv.unsavedToast'), 'success', {
          action: ui('me.sv.undo'),
          onAction: async function () {
            try {
              await api('/jobs/' + id + '/save', { method: 'POST' });
            } catch (err) { svFail(err); return; }
            savedJobs.push(job);
            renderSavedJobs();
            toast(ui('me.sv.restoredToast'), 'success');
          }
        });
      });
    });
    box.querySelectorAll('[data-savedcheck]').forEach(function (c) {
      c.addEventListener('change', function () {
        savedState.sel[c.getAttribute('data-savedcheck')] = c.checked;
        syncRemoveBtn();
      });
    });
    syncRemoveBtn();
  }

  function syncRemoveBtn() {
    const btn = document.getElementById('savedRemoveSel');
    if (!btn) return;
    const n = Object.keys(savedState.sel).filter(function (k) { return savedState.sel[k]; }).length;
    btn.disabled = n === 0;
    btn.textContent = n ? ui('me.sv.removeSelN', { n: n }) : ui('me.sv.removeSel');
  }

  if (document.getElementById('savedJobs')) {
    renderSavedJobs();
    const qInput = document.getElementById('savedQ');
    if (qInput) qInput.addEventListener('input', function () { savedState.q = qInput.value; renderSavedJobs(); });
    const sortSel = document.getElementById('savedSort');
    if (sortSel) sortSel.addEventListener('change', function () { savedState.sort = sortSel.value; renderSavedJobs(); });
    const selAll = document.getElementById('savedSelectAll');
    if (selAll) selAll.addEventListener('click', function () {
      const all = savedJobs.length && savedJobs.every(function (j) { return savedState.sel[j.id]; });
      savedJobs.forEach(function (j) { savedState.sel[j.id] = !all; });
      renderSavedJobs();
    });
    const removeSel = document.getElementById('savedRemoveSel');
    if (removeSel) removeSel.addEventListener('click', async function () {
      const ids = Object.keys(savedState.sel).filter(function (k) { return savedState.sel[k]; });
      removeSel.disabled = true;
      try {
        for (const id of ids) await api('/jobs/' + id + '/save', { method: 'DELETE' });
      } catch (err) {
        removeSel.disabled = false;
        svFail(err);
        return;
      }
      toast(ui('me.sv.removedToast', { n: uiPlural('me.sv.jobs', ids.length) }), 'success');
      savedPage();
    });
    const csv = document.getElementById('savedCsv');
    if (csv) csv.addEventListener('click', function () {
      // التصدير كان بيطلّع كل المحفوظات حتى لو على الشاشة فلتر/بحث — بقى يصدّر اللي ظاهر
      const shown = (savedState.rows && savedState.rows.length) ? savedState.rows : savedJobs;
      const rows = [[ui('me.sv.csvJob'), ui('me.sv.csvCompany'), ui('me.sv.csvCity'), ui('me.sv.csvSalary'), ui('me.sv.csvDeadline'), ui('me.sv.csvLink')]].concat(shown.map(function (j) {
        return [j.title, (j.company && j.company.name) || '', j.city || '', fmtSalary(j.salaryMin, j.salaryMax), j.deadline ? fmtDate(j.deadline) : '', location.origin + '/jobs/' + j.id];
      }));
      const body = rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      const blob = new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'wazefni-saved-jobs.csv';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast(ui('me.sv.exportToast', { n: uiPlural('me.sv.savedCount', shown.length) }), 'success');
    });
  }

  // تصدير البحثات المحفوظة: كان لينك مباشر (فشل = JSON خام في تاب جديد)
  const searchCsv = document.getElementById('searchCsv');
  if (searchCsv) searchCsv.addEventListener('click', async function () {
    searchCsv.disabled = true;
    try {
      const res = await fetch('/api/me/saved-searches/export', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(ui('me.sv.csvFail'));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'saved-searches.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast(ui('me.sv.csv'), 'success');
    } catch (err) {
      const msg = String(err && err.message || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('me.sv.csvFail'), 'error');
    } finally { searchCsv.disabled = false; }
  });

  // تشغيل بحث واحد
  document.querySelectorAll('[data-run]').forEach(function (b) {
    b.addEventListener('click', async function () {
      let res;
      b.disabled = true;
      try {
        res = await api('/saved-searches/' + b.getAttribute('data-run') + '/run', { method: 'POST' });
      } catch (err) {
        b.disabled = false;
        svFail(err);
        return;
      }
      b.disabled = false;
      openModal({
        title: ui('me.sv.resultsTitle', { n: res.total }),
        body: res.jobs.length ? res.jobs.map(function (j) {
          return '<a class="job-card mb-1" href="/jobs/' + esc(j.id) + '" data-link><strong>' + esc(j.title) + '</strong>' +
            '<div class="muted small">' + esc(j.company ? j.company.name : '') + ' · ' + esc(j.city) + '</div></a>';
        }).join('') : '<div class="empty">' + esc(ui('me.sv.noNewResults')) + '</div>'
      });
      api('/saved-searches/' + res.search.id + '/seen', { method: 'POST' }).catch(function () {});
    });
  });

  // تشغيل كل البحثات مرة واحدة
  const runAll = document.getElementById('runAll');
  if (runAll) runAll.addEventListener('click', async function () {
    runAll.disabled = true;
    try {
      const res = await api('/saved-searches/run-all', { method: 'POST' });
      toast(ui('me.sv.runAllToast', { searches: uiPlural('me.sv.searches', res.searches.length), results: uiPlural('me.sv.results', res.total) }), 'success');
      savedPage();
    } catch (e) {
      runAll.disabled = false;
      toast(e.message, 'error');
    }
  });

  const pauseAll = document.getElementById('pauseAll');
  if (pauseAll) pauseAll.addEventListener('click', async function () {
    const turningOn = !list.some(function (s) { return s.alerts; });
    pauseAll.disabled = true;
    try {
      await api('/saved-searches/pause-all', { method: 'POST', body: { alerts: turningOn } });
    } catch (err) {
      pauseAll.disabled = false;
      svFail(err);
      return;
    }
    toast(turningOn ? ui('me.sv.alertsOnToast') : ui('me.sv.alertsOffToast'), 'success');
    savedPage();
  });

  document.querySelectorAll('[data-toggle]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const turningOn = b.getAttribute('data-on') !== '1';
      b.disabled = true;
      try {
        await api('/saved-searches/' + b.getAttribute('data-toggle'), {
          method: 'PATCH', body: { alerts: turningOn }
        });
        toast(turningOn ? ui('me.sv.alertOnOne') : ui('me.sv.alertOffOne'), 'success');
        savedPage();
      } catch (e) {
        b.disabled = false;
        toast(e.message, 'error');
      }
    });
  });

  document.querySelectorAll('[data-seen]').forEach(function (b) {
    b.addEventListener('click', async function () {
      try {
        await api('/saved-searches/' + b.getAttribute('data-seen') + '/seen', { method: 'POST' });
      } catch (err) { svFail(err); return; }
      toast(ui('me.sv.seenToast'), 'success');
      savedPage();
    });
  });

  // المزيد: إعادة تسمية، نسخة، تكرار التنبيه، مشاركة، حذف، وسجل التشغيلات
  document.querySelectorAll('[data-more]').forEach(function (b) {
    b.addEventListener('click', function () {
      const s = list.filter(function (x) { return x.id === b.getAttribute('data-more'); })[0];
      if (!s) return;
      const log = (s.alertLog || []).slice().reverse();
      openModal({
        title: ui('me.sv.moreTitle', { name: s.name }),
        body:
          '<div class="field"><label>' + esc(ui('me.sv.nameLabel')) + '</label>' +
            '<div class="row"><input class="input" id="nameInput" value="' + esc(s.name) + '" maxlength="80" />' +
            '<button class="btn btn-outline btn-sm" id="saveName">' + esc(ui('me.sv.save')) + '</button></div></div>' +
          '<div class="row" style="flex-wrap:wrap;gap:8px">' +
            '<button class="btn btn-outline btn-sm" id="dupSearch">' + esc(ui('me.sv.dup')) + '</button>' +
            '<button class="btn btn-outline btn-sm" id="freqSearch">' + esc(s.frequency === 'weekly' ? ui('me.sv.makeDaily') : ui('me.sv.makeWeekly')) + '</button>' +
            '<button class="btn btn-outline btn-sm" id="shareSearch">' + esc(ui('me.sv.share')) + '</button>' +
            '<button class="btn btn-ghost btn-sm" id="delSearch" style="color:var(--danger)">' + esc(ui('me.sv.deleteSearch')) + '</button>' +
          '</div>' +
          '<div id="shareOut" class="mt-1"></div>' +
          '<div class="card mt-2" style="background:var(--surface-2)"><strong class="small">' + esc(ui('me.sv.logTitle')) + '</strong>' +
            (log.length ? log.map(function (r) {
              return '<div class="row-between small"><span class="muted">' + fmtDateTime(r.at) + '</span><strong>' + arPhrase(r.count, ui('me.sv.res1'), ui('me.sv.res2'), ui('me.sv.resMany')) + '</strong></div>';
            }).join('') : '<div class="small muted">' + esc(ui('me.sv.logEmpty')) + '</div>') +
          '</div>',
        footer: '<button class="btn btn-ghost" data-close>' + esc(ui('me.sv.ok')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#saveName').addEventListener('click', async function () {
            const name = root.querySelector('#nameInput').value.trim();
            if (!name) return toast(ui('me.sv.needName'), 'error');
            try {
              await api('/saved-searches/' + s.id, { method: 'PATCH', body: { name: name } });
            } catch (e) { toast(e.message || ui('me.sv.actionFail'), 'error'); return; }
            toast(ui('me.sv.nameSaved'), 'success');
            close();
            savedPage();
          });
          root.querySelector('#dupSearch').addEventListener('click', async function () {
            try {
              await api('/saved-searches/' + s.id + '/duplicate', { method: 'POST' });
              toast(ui('me.sv.dupToast'), 'success');
              close();
              savedPage();
            } catch (e) { toast(e.message, 'error'); }
          });
          root.querySelector('#freqSearch').addEventListener('click', async function () {
            const next = s.frequency === 'weekly' ? 'daily' : 'weekly';
            try {
              await api('/saved-searches/' + s.id, { method: 'PATCH', body: { frequency: next } });
            } catch (e) { toast(e.message || ui('me.sv.actionFail'), 'error'); return; }
            toast(next === 'weekly' ? ui('me.sv.freqWeeklyToast') : ui('me.sv.freqDailyToast'), 'success');
            close();
            savedPage();
          });
          root.querySelector('#shareSearch').addEventListener('click', async function () {
            try {
              const res = await api('/saved-searches/' + s.id + '/share', { method: 'POST' });
              const link = location.origin + res.path;
              try { await navigator.clipboard.writeText(link); toast(ui('me.sv.linkCopied'), 'success'); }
              catch (e) { toast(ui('me.sv.linkReady')); }
              root.querySelector('#shareOut').innerHTML =
                '<input class="input" dir="ltr" value="' + esc(link) + '" readonly onclick="this.select()" />' +
                '<div class="hint">' + esc(ui('me.sv.shareHint')) + '</div>';
            } catch (e) { toast(e.message, 'error'); }
          });
          const delBtn = root.querySelector('#delSearch');
          let delArmed = false;
          delBtn.addEventListener('click', async function () {
            if (!delArmed) {
              delArmed = true;
              delBtn.textContent = ui('me.sv.confirmDelete');
              return;
            }
            try {
              await api('/saved-searches/' + s.id, { method: 'DELETE' });
            } catch (e) { toast(e.message || ui('me.sv.actionFail'), 'error'); return; }
            toast(ui('me.sv.deletedToast'), 'success');
            close();
            savedPage();
          });
        }
      });
    });
  });

  // ترتيب البحثات بالسحب أو بالأسهم (بند 180)
  let orderedIds = list.map(function (s) { return s.id; });
  async function saveOrder() {
    try {
      await api('/saved-searches/reorder', { method: 'POST', body: { ids: orderedIds } });
      toast(ui('me.sv.orderSaved'), 'success');
    } catch (err) { toast(err.message, 'error'); }
  }
  function move(id, dir) {
    const i = orderedIds.indexOf(id);
    const j = i + dir;
    if (i === -1 || j < 0 || j >= orderedIds.length) return;
    const tmp = orderedIds[i];
    orderedIds[i] = orderedIds[j];
    orderedIds[j] = tmp;
    saveOrder().then(savedPage);
  }
  document.querySelectorAll('[data-up]').forEach(function (b) {
    b.addEventListener('click', function () { move(b.getAttribute('data-up'), -1); });
  });
  document.querySelectorAll('[data-down]').forEach(function (b) {
    b.addEventListener('click', function () { move(b.getAttribute('data-down'), 1); });
  });
  let dragId = null;
  document.querySelectorAll('[data-search-row]').forEach(function (row) {
    row.addEventListener('dragstart', function () { dragId = row.getAttribute('data-search-row'); });
    row.addEventListener('dragover', function (e) { e.preventDefault(); });
    row.addEventListener('drop', function (e) {
      e.preventDefault();
      const targetId = row.getAttribute('data-search-row');
      if (!dragId || dragId === targetId) return;
      const from = orderedIds.indexOf(dragId);
      const to = orderedIds.indexOf(targetId);
      orderedIds.splice(from, 1);
      orderedIds.splice(to, 0, dragId);
      dragId = null;
      saveOrder().then(savedPage);
    });
  });

  // اقتراح بحث من سلوكك (بند 182)
  api('/me/saved-search-suggestions').then(function (res) {
    const box = document.getElementById('searchSuggestions');
    if (!box || !res.suggestions.length) return;
    const freshSug = res.suggestions.filter(function (s) { return !s.alreadySaved; });
    if (!freshSug.length) return;
    box.innerHTML = '<div class="card" style="background:var(--surface-2)"><strong class="small">' + esc(ui('me.sv.suggestTitle')) + '</strong>' +
      '<div class="row mt-1" style="flex-wrap:wrap;gap:8px">' + freshSug.map(function (s, i) {
        return '<button class="chip chip-click" data-suggest="' + i + '">' + esc(s.label) + ' (' + s.count + ')</button>';
      }).join('') + '</div></div>';
    box.querySelectorAll('[data-suggest]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const sug = freshSug[Number(b.getAttribute('data-suggest'))];
        try {
          await api('/saved-searches', { method: 'POST', body: { name: sug.label, query: sug.query, alerts: true } });
          toast(ui('me.sv.savedSearchToast'), 'success');
          savedPage();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }).catch(function () {});
}

// ---------- الرسائل ----------

// فقاعة الرسالة — تُستخدم في التاريخ وبعد الإرسال مباشرةً (كانت بعد الإرسال
// من غير لينك للمرفق ومن غير أزرار الاقتباس/النسخ/الحذف)
// تنزيل مرفق: لينك مباشر كان بيستبدل الصفحة بـJSON لو الملف مش موجود أو مش مسموح
async function downloadAttachment(url, name, btn) {
  if (btn) btn.disabled = true;
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(ui('me.msg.attFail'));
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = name || 'attachment';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(objUrl); }, 2000);
    toast(ui('me.msg.attDone'), 'success');
  } catch (err) {
    const msg = String(err && err.message || '');
    toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('me.msg.attFail'), 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function msgBubbleHtml(m) {
  const atts = (m.attachments || []).map(function (a, i) {
    return { name: a.name, url: a.url || ('/api/messages/' + m.id + '/attachments/' + i) };
  });
  return '<div class="bubble ' + (m.mine ? 'mine' : '') + '" data-msgid="' + esc(m.id) + '">' + esc(m.body) +
    (atts.length ? '<div class="small">' + atts.map(function (a) {
      return '<button type="button" class="btn btn-ghost btn-sm" data-att="' + esc(a.url) + '" data-attname="' + esc(a.name) + '">📎 ' + esc(a.name) + '</button>';
    }).join('<br/>') + '</div>' : '') +
    '<span class="when">' + fmtDateTime(m.createdAt) + '</span>' +
    '<button class="icon-btn" data-quote="' + esc(m.id) + '" title="' + esc(ui('me.msg.quoteMsg')) + '" style="opacity:.7;font-size:.8rem">❝</button>' +
    '<button class="icon-btn" data-copy="' + esc(m.id) + '" title="' + esc(ui('me.msg.copyMsg')) + '" style="opacity:.7;font-size:.8rem">⧉</button>' +
    (m.mine ? '<button class="icon-btn" data-del="' + esc(m.id) + '" title="' + esc(ui('me.msg.delMsg')) + '" style="opacity:.6;font-size:.7rem">✕</button>' : '') +
    '</div>';
}

export async function messagesPage(ctx) {
  if (!requireRole()) return;
  const routeUrl = location.pathname + location.search;
  function onRoute() { return routeUrl === location.pathname + location.search; }
  const listUrl = '/messages' + (new URLSearchParams(location.search).get('archived') === '1' ? '?archived=1' : '');
  const activeId = ctx && ctx.params ? ctx.params.id : null;
  const archived = new URLSearchParams(location.search).get('archived') === '1';
  let data;
  try {
    data = await api('/threads' + (archived ? '?archived=1' : ''));
  } catch (err) {
    if (!onRoute()) return;
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.msg.loadErr')) + '</h2>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<button class="btn btn-primary" id="msgRetry">' + esc(ui('me.msg.retry')) + '</button></div>';
    const retryBtn = document.getElementById('msgRetry');
    if (retryBtn) retryBtn.addEventListener('click', function () { retryBtn.disabled = true; messagesPage(ctx); });
    return;
  }
  if (!onRoute()) return;
  const isEmployer = state.user.role === 'employer';

  function threadItem(t) {
    const other = isEmployer ? t.seeker : t.employer;
    return '<div class="thread-item ' + (activeId === t.id ? 'active' : '') + '" data-thread="' + t.id + '"' +
      ' data-hasunread="' + (t.unread ? '1' : '0') + '" data-hasstar="' + (t.starred ? '1' : '0') + '">' +
      '<div class="row-between"><strong class="small">' + esc(other ? other.name : '') + '</strong>' +
      '<span class="row" style="gap:6px">' +
        (t.unread ? '<span class="chip chip-brand" data-unread-chip>' + t.unread + '</span>' : '') +
        '<button type="button" class="icon-btn star-btn" data-star="' + t.id + '" data-on="' + (t.starred ? '1' : '0') + '"' +
          ' title="' + (t.starred ? ui('me.msg.unstar') : ui('me.msg.star')) + '" style="font-size:1rem">' + (t.starred ? '★' : '☆') + '</button>' +
      '</span></div>' +
      '<div class="muted small">' + esc(t.job ? t.job.title : '') + '</div>' +
      '<div class="preview">' + esc(t.lastMessage ? t.lastMessage.body : ui('me.msg.noMessages')) + '</div>' +
    '</div>';
  }

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('me.msg.title')) + '' +
      ((data.unreadAll || 0) ? '<span class="chip chip-brand" id="msgUnreadTotal">' + arPhrase(data.unreadAll, ui('me.msg.unread1'), ui('me.msg.unread2'), ui('me.msg.unreadMany')) + '</span>' : '') + '</h1>' +
      '<p class="muted mb-0">' + (data.threads.length ? esc(arPhrase(data.threads.length, ui('me.msg.thread1'), ui('me.msg.thread2'), ui('me.msg.threadMany'))) : esc(ui('me.msg.noThreads'))) + (archived ? esc(ui('me.msg.archivedSuffix')) : '') + esc(ui('me.msg.subTail')) + '</p></div>' +
      '<div class="row"><button class="btn btn-outline btn-sm" id="archToggle">' + (archived ? esc(ui('me.msg.activeThreads')) : esc(ui('me.msg.archived'))) + '</button>' +
      '<a class="btn btn-ghost btn-sm" href="/me/settings" data-link>' + esc(ui('me.msg.notifSettings')) + '</a></div></div>' +
    '<div class="field mb-2"><input class="input" id="msgSearch" placeholder="' + esc(ui('me.msg.searchAll')) + '" autocomplete="off" /></div>' +
    '<div class="row mb-2" style="gap:6px;flex-wrap:wrap" id="msgFilters">' +
      '<button type="button" class="chip chip-click chip-brand" data-mfilter="all">' + esc(ui('me.msg.filterAll')) + ' (' + data.threads.length + ')</button>' +
      '<button type="button" class="chip chip-click" data-mfilter="unread">' + esc(ui('me.msg.filterUnread')) + ' (' + data.threads.filter(function (t) { return t.unread; }).length + ')</button>' +
      '<button type="button" class="chip chip-click" data-mfilter="star">' + esc(ui('me.msg.filterStar')) + ' (' + (data.starredCount || 0) + ')</button>' +
      '<button type="button" class="btn btn-outline btn-sm" id="readAllMessages">' + esc(ui('me.msg.readAll')) + '</button>' +
    '</div>' +
    '<div id="searchResults" class="stack mb-2"></div>' +
    '<div class="chat-layout mt-2">' +
      '<div class="card card-flush thread-list" id="threadList">' +
        (data.threads.length ? data.threads.map(threadItem).join('') : '<div class="empty">' + esc(ui('me.msg.noThreads')) + (archived ? esc(ui('me.msg.archivedSuffix')) : '') + '</div>') +
      '</div>' +
      '<div class="card card-flush chat-panel" id="chatPanel">' +
        '<div class="empty" style="margin:auto;border:0">' + esc(ui('me.msg.pickThread')) + '</div>' +
      '</div>' +
    '</div>';

  function bindThreadItems(scope) {
    scope.querySelectorAll('[data-thread]').forEach(function (item) {
      item.addEventListener('click', function () {
        navigate('/messages/' + encodeURIComponent(item.getAttribute('data-thread')) + (archived ? '?archived=1' : ''));
      });
    });
  }
  bindThreadItems(document);

  // فلتر المحادثات: الكل / غير مقروء / المميزة
  let mfilter = 'all';
  function applyFilter() {
    document.querySelectorAll('#threadList [data-thread]').forEach(function (item) {
      const unread = item.getAttribute('data-hasunread') === '1';
      const star = item.getAttribute('data-hasstar') === '1';
      const show = mfilter === 'all' || (mfilter === 'unread' && unread) || (mfilter === 'star' && star);
      item.classList.toggle('hidden', !show);
    });
    const list = document.getElementById('threadList');
    const shown = list ? list.querySelectorAll('[data-thread]:not(.hidden)').length : 0;
    if (list && !shown && mfilter !== 'all') {
      let empty = document.getElementById('filterEmpty');
      if (!empty) {
        empty = document.createElement('div');
        empty.id = 'filterEmpty';
        empty.className = 'empty';
        list.appendChild(empty);
      }
      empty.textContent = mfilter === 'unread' ? ui('me.msg.emptyUnread') : ui('me.msg.emptyStar');
    } else {
      const old = document.getElementById('filterEmpty');
      if (old) old.remove();
    }
  }
  // أعداد الفلاتر كانت بتتحسب مرة واحدة وقت التحميل، فتفضل قديمة بعد التمييز أو «الكل مقروء»
  function refreshFilterCounts() {
    const items = Array.prototype.slice.call(document.querySelectorAll('#threadList [data-thread]'));
    const counts = {
      all: items.length,
      unread: items.filter(function (i) { return i.getAttribute('data-hasunread') === '1'; }).length,
      star: items.filter(function (i) { return i.getAttribute('data-hasstar') === '1'; }).length
    };
    Object.keys(counts).forEach(function (k) {
      const chip = document.querySelector('[data-mfilter="' + k + '"]');
      if (!chip) return;
      const label = chip.textContent.replace(/\s*\([\d٠-٩]+\)\s*$/, '').trim();
      chip.textContent = label + ' (' + counts[k] + ')';
      // فلتر بيطلّع نفس القائمة اللي على الشاشة (كل المحادثات غير مقروءة مثلًا) مالوش لازمة:
      // الكليك عليه كان بيعمل لا شيء، فبيتقفل بدل ما يبقى زرار ميت
      if (k !== 'all') {
        const same = counts[k] === counts.all;
        chip.disabled = same;
        chip.setAttribute('aria-disabled', same ? 'true' : 'false');
      }
    });
  }
  // أول رسم: نظبّط تعطيل الفلاتر اللي مش هتغيّر حاجة
  refreshFilterCounts();
  document.querySelectorAll('[data-mfilter]').forEach(function (b) {
    b.addEventListener('click', function () {
      mfilter = b.getAttribute('data-mfilter');
      document.querySelectorAll('[data-mfilter]').forEach(function (x) { x.classList.remove('chip-brand'); });
      b.classList.add('chip-brand');
      applyFilter();
    });
  });

  // تمييز محادثة بالنجمة
  document.querySelectorAll('[data-star]').forEach(function (b) {
    b.addEventListener('click', async function (ev) {
      ev.stopPropagation();
      const on = b.getAttribute('data-on') !== '1';
      try {
        await api('/threads/' + b.getAttribute('data-star') + '/star', { method: 'POST', body: { starred: on } });
        b.setAttribute('data-on', on ? '1' : '0');
        b.textContent = on ? '★' : '☆';
        b.title = on ? ui('me.msg.unstar') : ui('me.msg.star');
        const item = b.closest('[data-thread]');
        if (item) item.setAttribute('data-hasstar', on ? '1' : '0');
        refreshFilterCounts();
        if (mfilter !== 'all') applyFilter();
        toast(on ? ui('me.msg.starred') : ui('me.msg.unstarred'), 'success');
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // تعليم الكل كمقروء
  const readAllBtn = document.getElementById('readAllMessages');
  if (readAllBtn) readAllBtn.addEventListener('click', async function () {
    if (readAllBtn.disabled) return;
    readAllBtn.disabled = true;
    try {
      const res = await api('/threads/read-all', { method: 'POST' });
      if (!readAllBtn.isConnected) return;
      main().querySelectorAll('#threadList [data-hasunread="1"]').forEach(function (item) {
        item.setAttribute('data-hasunread', '0');
        const chip = item.querySelector('[data-unread-chip]');
        if (chip) chip.remove();
      });
      const total = document.getElementById('msgUnreadTotal');
      if (total) total.remove();
      refreshFilterCounts();
      applyFilter();
      // «اتعلّم 0 رسالة إنها مقروءة» مش جملة — ليها رسالة لوحدها
      toast(res.marked
        ? ui('me.msg.readAllToast', { n: arPhrase(res.marked, ui('me.msg.msgWord1'), ui('me.msg.msgWord2'), ui('me.msg.msgWordMany')) })
        : ui('me.msg.readAllNone'), res.marked ? 'success' : '');
    } catch (err) { if (readAllBtn.isConnected) toast(err.message, 'error'); }
    finally { readAllBtn.disabled = false; }
  });

  document.getElementById('archToggle').addEventListener('click', function () {
    navigate('/messages' + (archived ? '' : '?archived=1'));
  });

  // بحث في كل الرسائل
  const searchInput = document.getElementById('msgSearch');
  let searchTimer = null;
  let searchVersion = 0;
  searchInput.addEventListener('input', function () {
    clearTimeout(searchTimer);
    const version = ++searchVersion;
    const q = searchInput.value.trim();
    const box = document.getElementById('searchResults');
    box.replaceChildren();
    if (q.length < 2) return;
    searchTimer = setTimeout(async function () {
      try {
        const res = await api('/messages/search?q=' + encodeURIComponent(q));
        if (!box.isConnected || version !== searchVersion) return;
        box.innerHTML = res.results.length
          ? '<div class="card"><div class="row-between mb-1"><strong>' + esc(ui('me.msg.searchTitle', { n: res.results.length })) + '</strong>' +
              '<button class="btn btn-ghost btn-sm" id="clearSearch">' + esc(ui('me.msg.cancel')) + '</button></div>' +
              res.results.map(function (r) {
                return '<div class="row-between" style="padding:8px 0;border-top:1px solid var(--line)">' +
                  '<div><strong class="small">' + esc(r.otherName) + '</strong>' +
                  '<div class="small muted">' + esc(r.body.slice(0, 140)) + '</div></div>' +
                  '<a class="btn btn-outline btn-sm" href="/messages/' + esc(r.threadId) + '" data-link>' + esc(ui('me.msg.open')) + '</a></div>';
              }).join('') + '</div>'
          : '<div class="card"><span class="muted small">' + esc(ui('me.msg.searchNone', { q: q })) + '</span></div>';
        const clear = document.getElementById('clearSearch');
        if (clear) clear.addEventListener('click', function () {
          searchInput.value = '';
          searchInput.dispatchEvent(new Event('input'));
        });
      } catch (err) {
        if (box.isConnected && version === searchVersion) box.innerHTML = '<div class="error-text">' + esc(err.message) + '</div>';
      }
    }, 300);
  });

  if (!activeId) return;
  const panel = document.getElementById('chatPanel');
  let chat;
  try {
    chat = await api('/threads/' + activeId);
  } catch (err) {
    // قبل كده فتح محادثة مش موجودة كان بيسيب الشاشة ساكتة من غير أي رسالة
    panel.innerHTML = '<div class="empty" style="margin:auto;border:0">' +
      '<p>' + esc(ui('me.msg.threadErr')) + '</p>' +
      '<p class="small muted">' + esc(err.message || '') + '</p>' +
      '<a class="btn btn-outline btn-sm" href="' + listUrl + '" data-link>' + esc(ui('me.msg.backList')) + '</a></div>';
    return;
  }
  if (!panel.isConnected || !onRoute()) return;
  // تعليم الرسائل كمقروءة بقى طلب صريح بعد فتح المحادثة، مش جزء من القراءة
  api('/threads/' + activeId + '/read', { method: 'POST' }).then(function (res) {
    if (res && res.marked && onRoute()) { refreshFilterCounts(); applyFilter(); }
  }).catch(function () {});
  const other = isEmployer ? chat.thread.seeker : chat.thread.employer;
  panel.innerHTML =
    '<div class="row-between" style="padding:12px 16px;border-bottom:1px solid var(--line)">' +
      '<div class="row">' + avatar(other) + '<div><strong>' + esc(other ? other.name : '') + '</strong>' +
      '<div class="muted small">' + esc(chat.thread.job ? chat.thread.job.title : '') + '</div></div></div>' +
      '<div class="row">' +
        (isEmployer ? '<a class="btn btn-outline btn-sm" href="/employer/applicants?jobId=' + esc(chat.thread.jobId) + '" data-link>' + esc(ui('me.msg.applicantFile')) + '</a>' : '') +
        '<button class="btn btn-outline btn-sm" id="threadInfo">' + esc(ui('me.msg.info')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="printThread">' + esc(ui('me.msg.print')) + '</button>' +
        '<button class="btn btn-outline btn-sm" id="archThread">' + (chat.thread.archived ? esc(ui('me.msg.unarchive')) : esc(ui('me.msg.archive'))) + '</button>' +
        '<button class="btn btn-ghost btn-sm" id="blockUser" style="color:var(--danger)">' + esc(ui('me.msg.block')) + '</button>' +
      '</div>' +
    '</div>' +
    (chat.thread.blocked ? '<div class="small" id="blockedBanner" style="margin:10px 16px 0;padding:8px 12px;border-radius:8px;background:#fff4e5;color:#8a5a00">' + esc(ui('me.msg.blockedBanner')) + '</div>' : '') +
    '<div style="padding:8px 16px 0"><input class="input" id="inChatSearch" placeholder="' + esc(ui('me.msg.searchInChat')) + '" autocomplete="off" /></div>' +
    '<div class="small muted" id="inChatCount" style="padding:2px 16px 0"></div>' +
    '<div class="chat-messages" id="chatMessages">' +
      chat.messages.map(msgBubbleHtml).join('') +
    '</div>' +
    '<div class="small muted" id="typingHint" style="padding:4px 16px;min-height:20px"></div>' +
    '<form class="chat-input" id="msgForm">' +
      '<select class="select" id="tplPick" style="max-width:170px"><option value="">' + esc(ui('me.msg.tplPick')) + '</option></select>' +
      '<input class="input" name="body" placeholder="' + esc(ui('me.msg.writeMsg')) + '" autocomplete="off" />' +
      '<label class="btn btn-ghost btn-sm" style="cursor:pointer" title="' + esc(ui('me.msg.attach')) + '">' + icon('upload', 16) +
        '<input type="file" id="msgFiles" multiple style="display:none" /></label>' +
      '<button class="btn btn-primary" type="submit">' + esc(ui('me.msg.send')) + '</button>' +
    '</form>' +
    '<div class="error-text small hidden" id="msgSendError" role="alert" style="padding:0 16px 8px"></div>' +
    '<div class="row small muted" id="attachBar" style="padding:0 16px 10px;gap:8px;display:none">' +
      '<span id="attachNames"></span>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="clearAttach">' + esc(ui('me.msg.clearAttach')) + '</button></div>';

  const box = document.getElementById('chatMessages');
  box.scrollTop = box.scrollHeight;
  const input = document.querySelector('#msgForm [name=body]');

  // حظر بين الطرفين: نقفل الإرسال من الأول بدل ما الرسالة تفشل بعد ما يكتبها
  if (chat.thread.blocked) {
    input.disabled = true;
    input.placeholder = ui('me.msg.blockedHint');
    const sendBtn = document.querySelector('#msgForm button[type=submit]');
    if (sendBtn) sendBtn.disabled = true;
    const fileInput = document.getElementById('msgFiles');
    if (fileInput) fileInput.disabled = true;
    const tplSel = document.getElementById('tplPick');
    if (tplSel) tplSel.disabled = true;
  }

  // شريط المرفقات: يعرض أسماء الملفات المختارة ويسمح بشيلها قبل الإرسال
  const attachBar = document.getElementById('attachBar');
  const attachNames = document.getElementById('attachNames');
  function paintAttach() {
    const fi = document.getElementById('msgFiles');
    const all = fi && fi.files ? Array.from(fi.files) : [];
    if (!all.length) { attachBar.style.display = 'none'; attachNames.textContent = ''; return; }
    const files = all.slice(0, 3);
    attachBar.style.display = 'flex';
    attachNames.textContent = ui('me.msg.attachChosen', { n: files.length, list: files.map(function (f) { return f.name; }).join('، ') }) +
      (all.length > 3 ? ' — ' + ui('me.msg.maxFiles', { list: all.slice(3).map(function (f) { return f.name; }).join('، ') }) : '');
  }
  document.getElementById('msgFiles').addEventListener('change', paintAttach);
  document.getElementById('clearAttach').addEventListener('click', function () {
    const fi = document.getElementById('msgFiles');
    if (fi) fi.value = '';
    paintAttach();
  });
  paintAttach();

  // قوالب الرسائل
  const tpls = await api('/me/message-templates').catch(function () { return { templates: [], defaults: [] }; });
  const pick = document.getElementById('tplPick');
  if (!panel.isConnected || !onRoute() || !pick) return;
  tpls.templates.forEach(function (t) {
    pick.insertAdjacentHTML('beforeend', '<option value="' + esc(t.body) + '">' + esc(t.title) + '</option>');
  });
  tpls.defaults.forEach(function (t) {
    pick.insertAdjacentHTML('beforeend', '<option value="' + esc(t.body) + '">' + esc(ui('me.msg.tplReady', { t: t.title })) + '</option>');
  });
  pick.addEventListener('change', function () {
    if (pick.value) { input.value = pick.value; input.focus(); pick.value = ''; }
  });

  // معلومات المحادثة
  document.getElementById('threadInfo').addEventListener('click', function () {
    const files = [];
    chat.messages.forEach(function (m) { (m.attachments || []).forEach(function (a) { files.push(a); }); });
    openModal({
      title: ui('me.msg.infoTitle'),
      body: '<div class="stack">' +
        '<div class="card" style="background:var(--surface-2)">' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.msg.otherParty')) + '</span><strong>' + esc(other ? other.name : '') + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.msg.job')) + '</span><strong>' + esc(chat.thread.job ? chat.thread.job.title : '—') + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.msg.msgCount')) + '</span><strong>' + chat.messages.length + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.msg.firstMsg')) + '</span><strong>' + (chat.messages.length ? fmtDateTime(chat.messages[0].createdAt) : '—') + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.msg.lastMsg')) + '</span><strong>' + (chat.messages.length ? fmtDateTime(chat.messages[chat.messages.length - 1].createdAt) : '—') + '</strong></div>' +
          '<div class="row-between small"><span class="muted">' + esc(ui('me.msg.status')) + '</span><strong>' + (chat.thread.archived ? esc(ui('me.msg.archivedState')) : esc(ui('me.msg.activeState'))) + '</strong></div>' +
        '</div>' +
        '<div><strong class="small">' + esc(ui('me.msg.attachInChat', { n: files.length })) + '</strong>' +
          (files.length ? files.map(function (a) {
            return '<div class="row-between small" style="padding:6px 0;border-top:1px solid var(--line)">' +
              '<button type="button" class="btn btn-ghost btn-sm" data-att="' + esc(a.url) + '" data-attname="' + esc(a.name) + '" dir="ltr">' + esc(a.name) + '</button>' +
              '<span class="muted">' + esc(ui('me.msg.kb', { n: Math.round((a.size || 0) / 1024) })) + '</span></div>';
          }).join('') : '<div class="small muted mt-1">' + esc(ui('me.msg.noAttach')) + '</div>') +
        '</div>' +
      '</div>',
      footer: '<button class="btn btn-ghost" data-close>' + esc(ui('me.msg.ok')) + '</button>',
      onMount: function (root) {
        root.querySelectorAll('[data-att]').forEach(function (b) {
          b.addEventListener('click', function () {
            downloadAttachment(b.getAttribute('data-att'), b.getAttribute('data-attname'), b);
          });
        });
      }
    });
  });

  document.getElementById('printThread').addEventListener('click', function () { window.print(); });

  // بحث جوه المحادثة
  const inChat = document.getElementById('inChatSearch');
  const inCount = document.getElementById('inChatCount');
  if (inChat) inChat.addEventListener('input', function () {
    const q = inChat.value.trim().toLowerCase();
    let hits = 0;
    box.querySelectorAll('.bubble').forEach(function (b) {
      if (!q) { b.classList.remove('hidden'); return; }
      const hit = (b.textContent || '').toLowerCase().indexOf(q) !== -1;
      b.classList.toggle('hidden', !hit);
      if (hit) hits++;
    });
    if (inCount) inCount.textContent = q ? arPhrase(hits, ui('me.msg.hits1'), ui('me.msg.hits2'), ui('me.msg.hitsMany')) + ' «' + inChat.value.trim() + '»' : '';
  });

  // اقتبس / انسخ نص الرسالة
  function bindBubbles(scope) {
  scope.querySelectorAll('[data-quote]').forEach(function (b) {
    b.addEventListener('click', function () {
      const bubble = b.closest('.bubble');
      const text = Array.from(bubble.childNodes).filter(function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim();
      input.value = '> ' + text.slice(0, 200) + '\n' + input.value;
      input.focus();
    });
  });
  scope.querySelectorAll('[data-att]').forEach(function (b) {
    b.addEventListener('click', function () {
      downloadAttachment(b.getAttribute('data-att'), b.getAttribute('data-attname'), b);
    });
  });
  scope.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const bubble = b.closest('.bubble');
      const text = Array.from(bubble.childNodes).filter(function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim();
      try { await navigator.clipboard.writeText(text); toast(ui('me.msg.copiedMsg'), 'success'); }
      catch (e) { toast(ui('me.msg.copyFail'), 'error'); }
    });
  });

  // حذف رسالة
  scope.querySelectorAll('[data-del]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const ok = await confirmDialog(ui('me.msg.delTitle'), ui('me.msg.delBody'), ui('me.msg.delBtn'));
      if (!ok) return;
      try {
        await api('/messages/' + b.getAttribute('data-del'), { method: 'DELETE' });
        const bubble = b.closest('.bubble');
        bubble.innerHTML = esc(ui('me.msg.deleted')) + '<span class="when">' + fmtDateTime(new Date().toISOString()) + '</span>';
      } catch (err) { toast(err.message, 'error'); }
    });
  });
  }
  bindBubbles(box);

  // أرشفة المحادثة
  document.getElementById('archThread').addEventListener('click', async function () {
    try {
      const res = await api('/threads/' + activeId + '/archive', { method: 'POST', body: { archived: !chat.thread.archived } });
      toast(res.archived ? ui('me.msg.archivedToast') : ui('me.msg.unarchivedToast'), 'success');
      navigate('/messages');
    } catch (err) { toast(err.message, 'error'); }
  });

  // حظر الطرف التاني
  document.getElementById('blockUser').addEventListener('click', function () {
    if (!other) return;
    openModal({
      title: ui('me.msg.blockTitle', { name: other.name }),
      body: '<p class="small muted">' + esc(ui('me.msg.blockBody')) + '</p>' +
        '<div class="field"><label>' + esc(ui('me.msg.blockReason')) + '</label><textarea class="textarea" id="blockReason" rows="2"></textarea></div>',
      footer: '<button class="btn btn-danger" id="doBlock">' + esc(ui('me.msg.block')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('me.msg.cancelBtn')) + '</button>',
      onMount: function (root, close) {
        root.querySelector('#doBlock').addEventListener('click', async function () {
          try {
            await api('/me/blocks', { method: 'POST', body: { userId: other.id, reason: root.querySelector('#blockReason').value } });
            close();
            toast(ui('me.msg.blockedToast'), 'success');
            // إعادة الرسم عشان بانر الحظر وقفل الإرسال يظهروا فورًا
            messagesPage(ctx);
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    });
  });


  // مؤشر «يكتب الآن» (بند 221)
  let typingSent = 0;
  input.addEventListener('input', function () {
    if (Date.now() - typingSent < 3000) return;
    typingSent = Date.now();
    api('/threads/' + activeId + '/typing', { method: 'POST' }).catch(function () {});
  });
  const typingHint = document.getElementById('typingHint');
  const typingTimer = setInterval(async function () {
    if (!document.body.contains(typingHint)) { clearInterval(typingTimer); return; }
    try {
      const res = await api('/threads/' + activeId + '/typing');
      typingHint.textContent = res.typing ? ui('me.msg.typing') : '';
    } catch (e) { clearInterval(typingTimer); }
  }, 4000);

  const form = document.getElementById('msgForm');
  const sendBtn = form.querySelector('button[type=submit]');
  const sendError = document.getElementById('msgSendError');
  let sending = false;
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (sending || chat.thread.blocked) return;
    sendError.textContent = '';
    sendError.classList.add('hidden');
    const filesInput = document.getElementById('msgFiles');
    const picked = filesInput && filesInput.files ? Array.from(filesInput.files) : [];
    // كان بيقصّ على 3 ملفات بالسكوت — الملفات الزيادة كانت تختفي من غير ما حد يعرف
    const files = picked.slice(0, 3);
    if (picked.length > 3) {
      toast(ui('me.msg.maxFiles', { list: picked.slice(3).map(function (f) { return f.name; }).join('، ') }), 'error');
    }
    // زرار الإرسال كان بيعمل لا شيء بالسكوت لو الرسالة فاضية
    if (!input.value.trim() && !files.length) { toast(ui('me.msg.needBody'), 'error'); input.focus(); return; }
    // السيرفر بيرمي أي ملف أكبر من ٢ ميجا بصمت — بنمنعه هنا برسالة فيها اسم الملف
    const LIMIT = 2 * 1024 * 1024;
    const tooBig = files.filter(function (f) { return f.size > LIMIT; })[0];
    if (tooBig) { toast(ui('me.msg.fileTooBig', { name: tooBig.name, n: 2 }), 'error'); return; }
    const total = files.reduce(function (n, f) { return n + f.size; }, 0);
    if (total > LIMIT) { toast(ui('me.msg.filesTotal', { n: 2 }), 'error'); return; }
    const text = input.value;
    const controls = Array.from(form.querySelectorAll('input, button, select')).concat(document.getElementById('clearAttach')).filter(function (el) { return !el.disabled; });
    sending = true;
    sendBtn.setAttribute('aria-busy', 'true');
    controls.forEach(function (el) { el.disabled = true; });
    try {
      let res;
      if (files.length) {
        const payload = [];
        for (const f of files) {
          const dataUrl = await new Promise(function (resolve, reject) {
            const fr = new FileReader();
            fr.onload = function () { resolve(fr.result); };
            fr.onerror = fr.onabort = function () { reject(new Error(ui('me.msg.fileReadFail'))); };
            fr.readAsDataURL(f);
          });
          payload.push({ name: f.name, type: f.type, data: dataUrl });
        }
        res = await api('/threads/' + activeId + '/attachments', { method: 'POST', body: { body: text, files: payload } });
        filesInput.value = '';
      } else {
        res = await api('/threads/' + activeId + '/messages', { method: 'POST', body: { body: text } });
      }
      if (!form.isConnected) return;
      input.value = '';
      const fi2 = filesInput;
      if (fi2) fi2.value = '';
      paintAttach();
      if (res && res.skipped && res.skipped.length) toast(ui('me.msg.skipped', { list: res.skipped.join('، ') }), 'error');
      box.insertAdjacentHTML('beforeend', msgBubbleHtml({ id: res.message.id, body: res.message.body, mine: true, createdAt: res.message.createdAt, attachments: res.message.attachments }));
      bindBubbles(box.lastElementChild);
      box.scrollTop = box.scrollHeight;
    } catch (err) {
      if (form.isConnected) {
        sendError.textContent = err.message;
        sendError.classList.remove('hidden');
      }
    }
    finally {
      sending = false;
      sendBtn.removeAttribute('aria-busy');
      controls.forEach(function (el) { el.disabled = false; });
    }
  });
}

// ---------- إعدادات الحساب والإشعارات ----------

export async function settingsPage() {
  if (!requireRole()) return;
  let prefs, blocks;
  try {
    const res = await Promise.all([api('/me/notification-settings'), api('/me/blocks')]);
    prefs = res[0]; blocks = res[1];
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.st.loadFail')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('me.st.loadFailBody')) + '</p>' +
      '<button class="btn btn-primary" id="stRetry" data-retry>' + esc(ui('me.st.retry')) + '</button></div>';
    const r = document.getElementById('stRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; settingsPage(); });
    return;
  }
  const labels = {
    application: ui('me.st.prefApplication'), message: ui('me.st.prefMessage'), job: ui('me.st.prefJob'),
    interview: ui('me.st.prefInterview'), system: ui('me.st.prefSystem')
  };
  main().innerHTML =
    '<h1>' + esc(ui('me.st.title')) + '</h1>' +
    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h2 class="mb-1">' + esc(ui('me.st.notifTitle')) + '</h2>' +
        '<p class="muted small">' + esc(ui('me.st.notifSub')) + '</p>' +
        '<label class="row-between" style="padding:10px 0;border-top:1px solid var(--line)">' +
          '<span><strong>' + esc(ui('me.st.allPrefs')) + '</strong><div class="small muted">' + esc(ui('me.st.allPrefsHint')) + '</div></span>' +
          '<input type="checkbox" id="allPrefs" ' + (Object.keys(labels).every(function (k) { return prefs.settings[k] !== false; }) ? 'checked' : '') + ' /></label>' +
        Object.keys(labels).map(function (k) {
          return '<label class="row-between" style="padding:10px 0;border-top:1px solid var(--line)">' +
            '<span>' + labels[k] + '</span>' +
            '<input type="checkbox" data-pref="' + k + '" ' + (prefs.settings[k] !== false ? 'checked' : '') + ' />' +
          '</label>';
        }).join('') +
        '<div class="row mt-2"><button class="btn btn-primary btn-sm" id="savePrefs">' + esc(ui('me.st.savePrefs')) + '</button>' +
        '<span class="small muted" id="prefsState"></span></div>' +
      '</div>' +
      '<div class="card"><h2 class="mb-1">' + esc(ui('me.st.blockedTitle')) + '</h2>' +
        (blocks.blocks.length ? blocks.blocks.map(function (b) {
          return '<div class="row-between" style="padding:10px 0;border-top:1px solid var(--line)">' +
            '<div><strong class="small">' + esc(b.name) + '</strong>' +
            (b.company ? '<div class="muted small">' + esc(b.company) + '</div>' : '') +
            (b.reason ? '<div class="muted small">' + esc(b.reason) + '</div>' : '') + '</div>' +
            '<button class="btn btn-outline btn-sm" data-unblock="' + esc(b.userId) + '">' + esc(ui('me.st.unblock')) + '</button></div>';
        }).join('') : '<p class="muted small">' + esc(ui('me.st.noBlocked')) + '</p>') +
      '</div>' +
    '</div>' +
    '<div class="card mt-2"><h2 class="mb-1">' + esc(ui('me.st.lookTitle')) + '</h2>' +
      '<div class="grid grid-3" style="gap:12px">' +
        '<div class="field"><label>' + esc(ui('me.st.density')) + '</label><select class="select" id="densitySel">' +
          '<option value="comfortable">' + esc(ui('me.st.densityComfort')) + '</option><option value="compact">' + esc(ui('me.st.densityCompact')) + '</option></select></div>' +
        '<div class="field"><label>' + esc(ui('me.st.contrast')) + '</label><select class="select" id="contrastSel">' +
          '<option value="normal">' + esc(ui('me.st.contrastNormal')) + '</option><option value="high">' + esc(ui('me.st.contrastHigh')) + '</option></select></div>' +
        '<div class="field"><label>' + esc(ui('me.st.motion')) + '</label><select class="select" id="motionSel">' +
          '<option value="auto">' + esc(ui('me.st.motionAuto')) + '</option><option value="reduced">' + esc(ui('me.st.motionReduced')) + '</option></select></div>' +
      '</div>' +
      '<p class="small muted">' + esc(ui('me.st.lookNote')) + '</p>' +
      '<button class="btn btn-outline btn-sm hidden" id="installApp">' + esc(ui('me.st.install')) + '</button>' +
    '</div>' +
    '<div class="card mt-2"><h2 class="mb-1">' + esc(ui('me.st.hideTitle')) + '</h2>' +
      '<p class="muted small">' + esc(ui('me.st.hideSub')) + '</p>' +
      '<div class="row" style="flex-wrap:wrap;gap:10px">' +
        [['bio', ui('me.st.secBio')], ['skills', ui('me.st.secSkills')], ['experience', ui('me.st.secExp')], ['education', ui('me.st.secEdu')], ['certifications', ui('me.st.secCerts')], ['links', ui('me.st.secLinks')], ['video', ui('me.st.secVideo')]].map(function (pair) {
          const on = (state.user.hiddenSections || []).indexOf(pair[0]) !== -1;
          return '<label class="check"><input type="checkbox" data-hide="' + pair[0] + '" ' + (on ? 'checked' : '') + ' /> ' + pair[1] + '</label>';
        }).join('') +
      '</div>' +
      '<button class="btn btn-primary btn-sm mt-2" id="saveHide">' + esc(ui('me.st.saveHide')) + '</button>' +
    '</div>' +
    '<div class="grid grid-2 mt-2">' +
      '<div class="card"><h2 class="mb-1">' + esc(ui('me.st.twoFaTitle')) + '</h2>' +
        '<p class="muted small">' + esc(ui('me.st.twoFaSub')) + '</p>' +
        '<div id="twoFaBox"><p class="muted small">' + esc(ui('me.st.loading')) + '</p></div>' +
      '</div>' +
      '<div class="card"><h2 class="mb-1">' + esc(ui('me.st.pushTitle')) + '</h2>' +
        '<p class="muted small">' + esc(ui('me.st.pushSub')) + '</p>' +
        '<p class="small" id="pushState">' + esc(ui('me.st.checking')) + '</p>' +
        '<button class="btn btn-primary btn-sm" id="enablePush">' + esc(ui('me.st.enablePush')) + '</button>' +
        '<button class="btn btn-outline btn-sm hidden" id="testPush">' + esc(ui('me.st.testPush')) + '</button>' +
      '</div>' +
    '</div>' +
    '<div class="card mt-2"><h2 class="mb-1">' + esc(ui('me.st.privacyTitle')) + '</h2>' +
      '<p class="muted small">' + ui('me.st.privacySub', { link: '<a href="/me/profile" data-link>' + esc(ui('me.st.privacyLink')) + '</a>' }) + '</p>' +
      '<div class="row"><a class="btn btn-outline btn-sm" href="/privacy" data-link>' + esc(ui('me.st.privacyPolicy')) + '</a>' +
      '<a class="btn btn-outline btn-sm" href="/terms" data-link>' + esc(ui('me.st.terms')) + '</a></div>' +
    '</div>';

  // مفتاح واحد لكل التنبيهات + رجوع للحالة الحقيقية لو الحفظ فشل
  const allPrefsBox = document.getElementById('allPrefs');
  function syncAllPrefs() {
    const boxes = Array.prototype.slice.call(document.querySelectorAll('[data-pref]'));
    const on = boxes.filter(function (c) { return c.checked; }).length;
    allPrefsBox.checked = on === boxes.length;
    // حالة جزئية: بعض التنبيهات شغالة والباقي مقفول — من غيرها المفتاح بيقول «مقفول»
    // كأن الخمسة كلهم مقفولين، والمستخدم بيفتكر إنه قفل حاجة هو سايبها شغالة
    allPrefsBox.indeterminate = on > 0 && on < boxes.length;
  }
  function paintPrefs(settings) {
    document.querySelectorAll('[data-pref]').forEach(function (c) {
      c.checked = settings[c.getAttribute('data-pref')] !== false;
    });
    syncAllPrefs();
  }
  allPrefsBox.addEventListener('change', function () {
    document.querySelectorAll('[data-pref]').forEach(function (c) { c.checked = allPrefsBox.checked; });
    // المفتاح بيتقفل/يتفتح كله: الحالة الجزئية بتتشال، وإلا بيفضل شبه مظلل بعد ما بقى كله شغال
    allPrefsBox.indeterminate = false;
  });
  document.querySelectorAll('[data-pref]').forEach(function (c) { c.addEventListener('change', syncAllPrefs); });

  document.getElementById('savePrefs').addEventListener('click', async function () {
    const btn = document.getElementById('savePrefs');
    const stateEl = document.getElementById('prefsState');
    const body = {};
    document.querySelectorAll('[data-pref]').forEach(function (c) {
      body[c.getAttribute('data-pref')] = c.checked;
    });
    btn.disabled = true;
    if (stateEl) stateEl.textContent = ui('me.st.saving');
    try {
      const res = await api('/me/notification-settings', { method: 'PATCH', body: body });
      paintPrefs(res.settings || body);
      if (stateEl) stateEl.textContent = ui('me.st.savedAt', { t: fmtDateTime(new Date().toISOString()) });
      toast(ui('me.st.prefsToast'), 'success');
    } catch (err) {
      if (stateEl) stateEl.textContent = '';
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.st.prefsFail'), 'error');
      // الزراير ترجع للحالة المخزنة فعلًا بدل ما تفضل مقلوبة
      try {
        paintPrefs((await api('/me/notification-settings')).settings);
      } catch (e2) {
        // القراءة كمان فشلت: بنقول إن نتيجة الحفظ مش مؤكدة بدل ما نسيب الشاشة
        // تبان كأن الاختيارات اتحفظت
        if (stateEl) stateEl.textContent = ui('me.st.saveUnconfirmed');
      }
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- التحقق بخطوتين (بند 24) ----------
  const twoFaBox = document.getElementById('twoFaBox');
  async function renderTwoFa() {
    try {
      const info = await api('/me/2fa');
      if (info.enabled) {
        twoFaBox.innerHTML =
          '<p class="small"><span class="badge badge-green">' + esc(ui('me.st.twoFaOn')) + '</span> ' +
          esc(ui('me.st.recoveryLeft', { n: info.recoveryLeft })) + '</p>' +
          '<div class="field"><label>' + esc(ui('me.st.disableHint')) + '</label>' +
            '<input class="input" id="twoFaDisableCode" maxlength="8" placeholder="123456" /></div>' +
          '<button class="btn btn-outline btn-sm" id="twoFaDisable">' + esc(ui('me.st.disable2fa')) + '</button>';
        document.getElementById('twoFaDisable').addEventListener('click', async function (e) {
          const btn = e.currentTarget;
          const code = document.getElementById('twoFaDisableCode').value.trim();
          if (!code) { toast(ui('me.st.needCode'), 'error'); document.getElementById('twoFaDisableCode').focus(); return; }
          if (btn.disabled) return;
          btn.disabled = true;
          try {
            await api('/me/2fa/disable', { method: 'POST', body: { code: code } });
            toast(ui('me.st.twoFaDisabledToast'), 'success');
            renderTwoFa();
          } catch (err) {
            const m = String((err && err.message) || '');
            toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.st.twoFaFail'), 'error');
            btn.disabled = false;
          }
        });
      } else {
        twoFaBox.innerHTML = '<button class="btn btn-primary btn-sm" id="twoFaStart">' + esc(ui('me.st.enable2fa')) + '</button>';
        document.getElementById('twoFaStart').addEventListener('click', async function () {
          try {
            const res = await api('/me/2fa/setup', { method: 'POST', body: {} });
            twoFaBox.innerHTML =
              '<p class="small muted">' + esc(ui('me.st.twoFaStep1')) + '</p>' +
              '<p class="small">' + esc(ui('me.st.secret')) + ' <code style="user-select:all">' + esc(res.secret) + '</code></p>' +
              '<p class="small muted">' + esc(ui('me.st.orOpen')) + ' ' +
                '<a href="' + esc(res.otpauth) + '">otpauth</a></p>' +
              '<div class="field"><label>' + esc(ui('me.st.twoFaStep2')) + '</label>' +
                '<input class="input" id="twoFaEnableCode" maxlength="8" inputmode="numeric" placeholder="123456" /></div>' +
              '<button class="btn btn-primary btn-sm" id="twoFaConfirm">' + esc(ui('me.st.confirm2fa')) + '</button>';
            document.getElementById('twoFaConfirm').addEventListener('click', async function (e) {
              const btn = e.currentTarget;
              const code = document.getElementById('twoFaEnableCode').value.trim();
              if (!code) { toast(ui('me.st.needCode'), 'error'); document.getElementById('twoFaEnableCode').focus(); return; }
              if (btn.disabled) return;
              btn.disabled = true;
              try {
                const done = await api('/me/2fa/enable', { method: 'POST', body: { code: code } });
                const codes = (done.recoveryCodes || []).join(' · ');
                twoFaBox.innerHTML = '<p class="small"><span class="badge badge-green">' + esc(ui('me.st.enabled')) + '</span></p>' +
                  '<p class="small" style="color:var(--danger)"><strong>' + esc(ui('me.st.recoveryWarn')) + '</strong></p>' +
                  '<p class="small">' + esc(ui('me.st.recoveryNote')) + '</p>' +
                  '<p class="small"><code id="recoveryCodes" style="user-select:all">' + esc(codes) + '</code></p>' +
                  '<button class="btn btn-outline btn-sm" id="copyRecovery">' + esc(ui('me.st.copyRecovery')) + '</button>';
                const copyBtn = document.getElementById('copyRecovery');
                if (copyBtn) copyBtn.addEventListener('click', async function () {
                  try {
                    await navigator.clipboard.writeText(codes);
                    toast(ui('me.st.recoveryCopied'), 'success');
                  } catch (e2) {
                    openModal({
                      title: ui('me.st.recoveryTitle'),
                      body: '<p class="small muted">' + esc(ui('me.st.copyBody')) + '</p>' +
                        '<input class="input" id="recBox" readonly value="' + esc(codes) + '" dir="ltr" />',
                      footer: '<button class="btn btn-primary btn-sm" data-close>' + esc(ui('common.close')) + '</button>',
                      onMount: function (root) {
                        const box = root.querySelector('#recBox');
                        if (box) { box.focus(); box.select(); }
                      }
                    });
                  }
                });
              } catch (err) {
                const m = String((err && err.message) || '');
                toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.st.twoFaFail'), 'error');
                btn.disabled = false;
              }
            });
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    } catch (err) {
      const m = String((err && err.message) || '');
      twoFaBox.innerHTML = '<p class="small error-text">' + esc(/[\u0600-\u06FF]/.test(m) ? m : ui('me.st.twoFaLoadFail')) + '</p>' +
        '<button class="btn btn-outline btn-sm" id="twoFaRetry">' + esc(ui('me.st.retry')) + '</button>';
      const r = document.getElementById('twoFaRetry');
      if (r) r.addEventListener('click', function () { r.disabled = true; renderTwoFa(); });
    }
  }
  renderTwoFa();

  // ---------- إشعارات الموبايل (بند 200) ----------
  const pushState = document.getElementById('pushState');
  const enablePush = document.getElementById('enablePush');
  const testPush = document.getElementById('testPush');
  function renderPush() {
    if (typeof Notification === 'undefined') {
      pushState.textContent = ui('me.st.pushUnsupported');
      enablePush.classList.add('hidden');
      return;
    }
    if (Notification.permission === 'granted') {
      pushState.textContent = ui('me.st.pushGranted');
      enablePush.classList.add('hidden');
      testPush.classList.remove('hidden');
    } else if (Notification.permission === 'denied') {
      pushState.textContent = ui('me.st.pushDenied');
      enablePush.classList.add('hidden');
    } else {
      pushState.textContent = ui('me.st.pushDefault');
    }
  }
  renderPush();
  enablePush.addEventListener('click', async function () {
    const res = await askPushPermission();
    renderPush();
    if (res === 'granted') toast(ui('me.st.pushOnToast'), 'success');
    else if (res === 'denied') toast(ui('me.st.pushDeniedToast'), 'error');
    // لو الطلب نفسه فشل (متصفح بيمنع الطلب أو إضافة بتمنعه) الزرار كان بيسكت تمامًا
    // والمستخدم يفضل يدوس من غير ما يعرف ليه — كل نتيجة غير «المستخدم لسه ماقررش» لازم تتقال
    else if (res === 'unsupported') toast(ui('me.st.pushUnsupported'), 'error');
    else if (res !== 'default') toast(ui('me.st.pushErrorToast'), 'error');
  });
  testPush.addEventListener('click', async function () {
    const mod = await import('./core.js');
    const sent = await mod.notifyMobile(ui('me.st.appName'), ui('me.st.testBody'), '/me/notifications');
    toast(sent ? ui('me.st.testSent') : ui('me.st.testFailed'), sent ? 'success' : 'error');
  });

  const installBtn = document.getElementById('installApp');
  if (installBtn) installBtn.addEventListener('click', function () {
    if (!window.__wz || !window.__wz.install || !window.__wz.install()) {
      // ده تلميح مش نجاح — كان بيطلع بتوست أخضر كأن حاجة اتعملت
      toast(ui('me.st.installHint'));
    }
  });

  const densitySel = document.getElementById('densitySel');
  if (densitySel) {
    densitySel.value = localStorage.getItem('wz-density') || 'comfortable';
    document.getElementById('contrastSel').value = localStorage.getItem('wz-contrast') || 'normal';
    document.getElementById('motionSel').value = localStorage.getItem('wz-motion') || 'auto';
    function saveDisplay() {
      localStorage.setItem('wz-density', densitySel.value);
      localStorage.setItem('wz-contrast', document.getElementById('contrastSel').value);
      localStorage.setItem('wz-motion', document.getElementById('motionSel').value);
      if (window.__wz && window.__wz.applyDisplay) window.__wz.applyDisplay();
      toast(ui('me.st.lookToast'), 'success');
    }
    densitySel.addEventListener('change', saveDisplay);
    document.getElementById('contrastSel').addEventListener('change', saveDisplay);
    document.getElementById('motionSel').addEventListener('change', saveDisplay);
  }

  const saveHide = document.getElementById('saveHide');
  if (saveHide) saveHide.addEventListener('click', async function () {
    const hidden = Array.from(document.querySelectorAll('[data-hide]'))
      .filter(function (c) { return c.checked; })
      .map(function (c) { return c.getAttribute('data-hide'); });
    const btn = document.getElementById('saveHide');
    btn.disabled = true;
    try {
      const res = await api('/me/profile', { method: 'PATCH', body: { hiddenSections: hidden } });
      state.user = res.user;
      toast(ui('me.st.hideToast'), 'success');
    } catch (err) {
      const m = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.st.hideFail'), 'error');
      // رجّع التشيك بوكسات للحالة المخزنة على السيرفر
      const saved = (state.user && state.user.hiddenSections) || [];
      document.querySelectorAll('[data-hide]').forEach(function (c) {
        c.checked = saved.indexOf(c.getAttribute('data-hide')) !== -1;
      });
    } finally {
      btn.disabled = false;
    }
  });

  document.querySelectorAll('[data-unblock]').forEach(function (b) {
    b.addEventListener('click', async function () {
      if (b.disabled) return;
      b.disabled = true;
      try {
        await api('/me/blocks/' + b.getAttribute('data-unblock'), { method: 'DELETE' });
        toast(ui('me.st.unblockToast'), 'success');
        settingsPage();
      } catch (err) {
        const m = String((err && err.message) || '');
        toast(/[\u0600-\u06FF]/.test(m) ? m : ui('me.st.unblockFail'), 'error');
        b.disabled = false;
      }
    });
  });
}


// ---------- نشاطي ----------

export async function activityPage() {
  if (!requireRole()) return;
  // الفلتر والتقسيم على السيرفر: الشيب بيقول الرقم الحقيقي، واللي بيتعرض هو اللي الرقم بيقوله
  const params = new URLSearchParams(location.search);
  const typeRaw = params.get('type') || '';
  const current = ['application', 'notification', 'account'].indexOf(typeRaw) !== -1 ? typeRaw : '';
  const limit = Math.max(40, Math.min(200, Number(params.get('limit')) || 40));
  let data;
  try {
    data = await api('/me/activity?limit=' + limit + (current ? '&type=' + current : ''));
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.ac.errTitle')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('me.ac.errBody')) + '</p>' +
      '<button class="btn btn-primary" id="actRetry" data-retry>' + esc(ui('me.ac.retry')) + '</button></div>';
    const r = document.getElementById('actRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; activityPage(); });
    return;
  }
  const icons = { application: 'doc', notification: 'bell', account: 'shield' };
  const list = data.activity || [];
  const counts = data.counts || {};
  const total = Number(data.total) || 0;
  const grand = Number(data.grandTotal) || total;
  const filters = [['', ui('me.ac.fAll')], ['application', ui('me.ac.fApps')], ['notification', ui('me.ac.fNotifs')], ['account', ui('me.ac.fAccount')]];
  const emptyFor = { application: ui('me.ac.noneApps'), notification: ui('me.ac.noneNotifs'), account: ui('me.ac.noneAccount') };
  const more = total > list.length;

  main().innerHTML =
    '<div class="row-between mb-2" style="gap:10px;flex-wrap:wrap"><div><h1 class="mb-0">' + esc(ui('me.ac.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(ui('me.ac.sub')) + '</p></div>' +
      '<a class="btn btn-outline btn-sm" href="/me/applications" data-link>' + esc(ui('me.ap.myApps')) + '</a></div>' +
    '<div class="row mb-2" style="gap:6px;flex-wrap:wrap" id="actFilters">' +
      filters.map(function (f) {
        const n = f[0] ? (counts[f[0]] || 0) : grand;
        return '<button type="button" class="chip chip-click ' + (f[0] === current ? 'chip-brand' : '') + '" data-actfilter="' + f[0] + '"' +
          (f[0] === current ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + f[1] + ' (' + String(n) + ')</button>';
      }).join('') +
    '</div>' +
    (list.length
      ? '<div class="card" id="actList"><ul class="timeline">' + list.map(function (a) {
          const ic = icon(icons[a.type] || 'clock', 15);
          const label = '<strong>' + ic + ' ' + esc(a.text) + '</strong>';
          return '<li data-acttype="' + esc(a.type) + '">' +
            (a.appId ? '<a href="/me/applications/' + esc(a.appId) + '" data-link title="' + esc(ui('me.ac.openApp')) + '">' + label + '</a>' : label) +
            '<span class="when">' + fmtDateTime(a.at) + '</span></li>';
        }).join('') + '</ul></div>' +
        (more ? '<div class="row mt-2" style="justify-content:center"><button class="btn btn-outline btn-sm" id="actMore">' + esc(ui('me.ac.loadMore')) + '</button></div>' : '') +
        '<p class="small muted mt-1" id="actCountLine">' + esc(ui('me.ac.showing', { shown: String(list.length), total: String(total) })) + '</p>'
      : '<div class="empty">' + esc(current ? (emptyFor[current] || ui('me.ac.empty')) : ui('me.ac.empty')) + '</div>');

  main().querySelectorAll('[data-actfilter]').forEach(function (b) {
    b.addEventListener('click', function () {
      const f = b.getAttribute('data-actfilter');
      const u = new URLSearchParams(location.search);
      if (f) u.set('type', f); else u.delete('type');
      u.delete('limit');
      const qs = u.toString();
      history.replaceState({}, '', location.pathname + (qs ? '?' + qs : ''));
      activityPage();
    });
  });
  const moreBtn = document.getElementById('actMore');
  if (moreBtn) moreBtn.addEventListener('click', function () {
    moreBtn.disabled = true;
    const u = new URLSearchParams(location.search);
    u.set('limit', String(Math.min(200, limit + 40)));
    history.replaceState({}, '', location.pathname + '?' + u.toString());
    activityPage();
  });
}

// ---------- صفحة الإشعارات ----------

// تجميع الإشعارات باليوم: النهاردة / امبارح / آخر 7 أيام / أقدم
function dayGroups(items) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const weekAgo = startOfToday - 6 * 86400000;
  const groups = [
    { title: ui('me.day.today'), items: [] },
    { title: ui('me.day.yesterday'), items: [] },
    { title: ui('me.day.week'), items: [] },
    { title: ui('me.day.older'), items: [] }
  ];
  items.forEach(function (n) {
    const ts = new Date(n.createdAt).getTime();
    let g = groups[3];
    if (ts >= startOfToday) g = groups[0];
    else if (ts >= startOfYesterday) g = groups[1];
    else if (ts >= weekAgo) g = groups[2];
    g.items.push(n);
  });
  return groups.filter(function (g) { return g.items.length; });
}

export async function notificationsPage() {
  if (!requireRole()) return;
  const originUrl = location.pathname + location.search;
  function stillHere() { return originUrl === location.pathname + location.search; }
  const params = new URLSearchParams(location.search);
  const type = params.get('type') || '';
  const unread = params.get('unread') === '1';
  const q = params.get('q') || '';
  const days = params.get('days') || '';
  const qs = [];
  if (type) qs.push('type=' + encodeURIComponent(type));
  if (unread) qs.push('unread=1');
  if (q) qs.push('q=' + encodeURIComponent(q));
  if (days) qs.push('days=' + encodeURIComponent(days));
  let data;
  try { data = await api('/notifications' + (qs.length ? '?' + qs.join('&') : '')); }
  catch (err) {
    if (!stillHere()) return;
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.nt.loadFail')) + '</h2>' +
      '<button class="btn btn-primary" id="ntRetry" data-retry>' + esc(ui('me.nt.retry')) + '</button></div>';
    const retry = document.getElementById('ntRetry');
    retry.addEventListener('click', function () { retry.disabled = true; notificationsPage(); });
    return;
  }
  if (!stillHere()) return;
  const counts = data.counts || {};
  const TYPE_LABELS = {
    application: ui('me.nt.type.application'), interview: ui('me.nt.type.interview'),
    offer: ui('me.nt.type.offer'), message: ui('me.nt.type.message'), job: ui('me.nt.type.job'),
    saved_search: ui('me.nt.type.savedSearch'), deadline: ui('me.nt.type.deadline'),
    suggestion: ui('me.nt.type.suggestion'), system: ui('me.nt.type.system')
  };
  // تحويل مرجع الإشعار (معرّف) لمسار حقيقي بدل ما الزرار يودّي على صفحة مش موجودة
  function notifHrefLocal(n) { return notifHref(n, state.user && state.user.role); }

  function link(o, raw) {
    const f = Object.assign({type: type, unread: unread, q: q, days: days}, o);
    const p = new URLSearchParams();
    if (f.type) p.set('type', f.type);
    if (f.unread) p.set('unread', '1');
    if (f.q) p.set('q', f.q);
    if (f.days) p.set('days', f.days);
    const query = p.toString();
    const path = '/me/notifications' + (query ? '?' + query : '');
    return raw ? path : esc(path);
  }

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('me.nt.title')) +
      ((data.unread || 0) ? ' <span class="chip chip-brand">' + esc(ui('me.nt.unreadChip', { n: data.unread })) + '</span>' : '') + '</h1>' +
      '<p class="muted mb-0">' + uiPlural('me.nt.count', data.total || 0) + (type ? ' ' + esc(ui('me.nt.ofType', { type: TYPE_LABELS[type] || type })) : '') + (unread ? ' · ' + esc(ui('me.nt.unreadOnly')) : '') + '</p></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:6px">' +
        (data.unread ? '<button class="btn btn-outline btn-sm" id="markAll">' + esc(ui('me.nt.markAll')) + '</button>' : '') +
        '<button class="btn btn-ghost btn-sm" id="clearRead">' + esc(ui('me.nt.clearRead')) + '</button>' +
      '</div></div>' +
    '<div class="row mb-2" id="notifFilters" style="gap:6px;flex-wrap:wrap">' +
      '<a class="chip chip-click ' + (!type && !unread ? 'chip-brand' : '') + '" data-link href="' + link({type: '', unread: false}) + '">' + esc(ui('me.nt.filterAll', { n: counts.all || 0 })) + '</a>' +
      '<a class="chip chip-click ' + (unread ? 'chip-brand' : '') + '" data-link href="' + link({ unread: !unread }) + '">' + esc(ui('me.nt.filterUnread', { n: counts.unread || 0 })) + '</a>' +
      Object.keys(TYPE_LABELS).filter(function (k) { return counts[k]; }).map(function (k) {
        return '<a class="chip chip-click ' + (type === k ? 'chip-brand' : '') + '" data-link href="' + link({ type: k }) + '">' + TYPE_LABELS[k] + ' (' + counts[k] + ')</a>';
      }).join('') +
      '<a class="chip chip-click ' + (days === '7' ? 'chip-brand' : '') + '" data-link href="' + (days === '7' ? link({ days: '' }) : link({ days: '7' })) + '">' + esc(ui('me.nt.last7')) + '</a>' +
    '</div>' +
    '<div class="row mb-2" style="gap:6px;flex-wrap:wrap">' +
      '<input class="input" id="notifSearch" placeholder="' + esc(ui('me.nt.searchPh')) + '" value="' + esc(q) + '" style="max-width:280px" />' +
      '<button class="btn btn-outline btn-sm" id="notifSearchBtn">' + esc(ui('me.nt.search')) + '</button>' +
      (q ? '<a class="btn btn-ghost btn-sm" data-link href="' + link({ q: '' }) + '">' + esc(ui('me.nt.clearSearch')) + '</a>' : '') +
      '<button class="btn btn-ghost btn-sm" id="notifCsv"' + (data.notifications.length ? '' : ' disabled') + '>' + esc(ui('me.nt.csv')) + '</button>' +
    '</div>' +
    (data.total > data.notifications.length ? '<p class="small muted" id="ntExportScope">' + esc(ui('me.nt.visibleOnly', {n: data.notifications.length, total: data.total})) + '</p>' : '') +
    (data.notifications.length
      ? dayGroups(data.notifications).map(function (g) {
          return '<div class="small muted mt-2 mb-1" style="font-weight:700">' + g.title + '</div>' +
            '<div class="stack">' + g.items.map(function (n) {
          return '<div class="card" style="padding:12px' + (n.read ? '' : ';border-inline-start:3px solid var(--brand)') + '">' +
            '<div class="row-between" style="gap:10px;align-items:flex-start">' +
              '<div><div' + (n.read ? ' class="muted"' : '') + '>' + esc(n.text) + '</div>' +
              '<div class="small muted mt-1">' + esc(TYPE_LABELS[n.type] || n.type) + ' · ' + fmtRelative(n.createdAt) + '</div></div>' +
              '<div class="row" style="gap:6px">' +
                (notifHrefLocal(n) ? '<a class="btn btn-ghost btn-sm" data-link data-opennotif="' + esc(n.id) + '" href="' + esc(notifHrefLocal(n)) + '">' + esc(ui('me.nt.open')) + '</a>' : '') +
                (n.read ? '' : '<button class="btn btn-ghost btn-sm" data-read="' + esc(n.id) + '">' + esc(ui('me.nt.markRead')) + '</button>') +
                '<button class="btn btn-ghost btn-sm" data-delnotif="' + esc(n.id) + '" style="color:var(--danger)">' + esc(ui('me.nt.delete')) + '</button>' +
              '</div>' +
            '</div></div>';
            }).join('') + '</div>';
        }).join('')
      : '<div class="empty">' + esc((type || unread || q || days) ? ui('me.nt.emptyFiltered') : ui('me.nt.emptyAll')) + '</div>');

  const searchBtn = document.getElementById('notifSearchBtn');
  const searchInput = document.getElementById('notifSearch');
  if (searchBtn && searchInput) {
    const runSearch = function () {
      const term = searchInput.value.trim();
      // مربّع فاضي والبحث فاضي أصلًا: الزرار كان بيعمل لا شيء بالسكوت —
      // بنقول للمستخدم يكتب كلمة بدل ما يدوس ومايحصلش حاجة
      if (!term && !q) { toast(ui('me.nt.searchEmpty')); searchInput.focus(); return; }
      navigate(link({ q: term }, true));
    };
    searchBtn.addEventListener('click', runSearch);
    searchInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } });
  }
  const csvBtn = document.getElementById('notifCsv');
  if (csvBtn) {
    csvBtn.addEventListener('click', function () {
      const rows = [[ui('me.nt.csvType'), ui('me.nt.csvText'), ui('me.nt.csvDate'), ui('me.nt.csvState')]].concat(data.notifications.map(function (n) {
        return [TYPE_LABELS[n.type] || n.type, String(n.text || ''), fmtDateTime(n.createdAt), n.read ? ui('me.nt.read') : ui('me.nt.unread')];
      }));
      const csv = rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'wazefni-notifications.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast(ui('me.nt.csvToast', { n: uiPlural('me.nt.count', data.notifications.length) }), 'success');
    });
  }
  main().querySelectorAll('[data-opennotif]').forEach(function (a) {
    a.addEventListener('click', function () {
      api('/notifications/' + a.getAttribute('data-opennotif') + '/read', { method: 'POST' }).catch(function () {});
    });
  });
  const controls = Array.from(main().querySelectorAll('#markAll, #clearRead, [data-read], [data-delnotif]'));
  let busy = false;
  async function change(button, action, message, confirm) {
    if (busy) return;
    busy = true;
    controls.forEach(function (item) { item.disabled = true; });
    try {
      if (confirm && !(await confirm())) return;
      if (!stillHere() || !button.isConnected) return;
      const res = await action();
      if (window.__wz && typeof window.__wz.refreshNotificationBadge === 'function') window.__wz.refreshNotificationBadge();
      if (!stillHere() || !button.isConnected) return;
      toast(message(res), 'success');
      await notificationsPage();
    } catch (err) {
      if (stillHere() && button.isConnected) toast(ui('me.nt.actionFail'), 'error');
    } finally {
      busy = false;
      controls.forEach(function (item) { item.disabled = false; });
    }
  }
  const markAll = document.getElementById('markAll');
  if (markAll) markAll.addEventListener('click', function () {
    change(markAll, function () { return api('/notifications/read-all', { method: 'POST' }); }, function () { return ui('me.nt.markAllToast'); });
  });
  const clearRead = document.getElementById('clearRead');
  clearRead.addEventListener('click', function () {
    const readCount = Math.max(0, (counts.all || 0) - (counts.unread || 0));
    if (!readCount) { toast(ui('me.nt.noReadToClear')); return; }
    change(clearRead, function () { return api('/notifications/clear-read', { method: 'POST' }); }, function (res) {
      return res.deleted ? ui('me.nt.clearedToast', { n: uiPlural('me.nt.cleared', res.deleted) }) : ui('me.nt.noReadToClear');
    }, function () { return confirmDialog(ui('me.nt.clearTitle'), ui('me.nt.clearBody', { n: readCount }), ui('me.nt.clearBtn')); });
  });
  main().querySelectorAll('[data-read]').forEach(function (b) {
    b.addEventListener('click', function () {
      change(b, function () { return api('/notifications/' + encodeURIComponent(b.getAttribute('data-read')) + '/read', { method: 'POST' }); }, function () { return ui('me.nt.markOneToast'); });
    });
  });
  main().querySelectorAll('[data-delnotif]').forEach(function (b) {
    b.addEventListener('click', function () {
      change(b, function () { return api('/notifications/' + encodeURIComponent(b.getAttribute('data-delnotif')), { method: 'DELETE' }); }, function () { return ui('me.nt.deletedToast'); }, function () {
        return confirmDialog(ui('me.nt.deleteTitle'), ui('me.nt.deleteBody'), ui('me.nt.delete'));
      });
    });
  });
}

// ---------- مقابلاتي ----------

export async function interviewsPage() {
  if (!requireRole()) return;
  // تحميل الصفحة كان من غير حماية: أي فشل في الطلب بيرمي على شاشة الخطأ العامة
  // من غير سبب ولا زرار — بقى كارت عربي و«جرّب تاني»
  let data;
  try { data = await api('/interviews'); }
  catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.iv.loadFail')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('me.iv.loadFailBody')) + '</p>' +
      '<button class="btn btn-primary" id="ivRetry">' + esc(ui('me.iv.retry')) + '</button></div>';
    const r = document.getElementById('ivRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; interviewsPage(); });
    return;
  }
  const now = Date.now();
  const LRI_ = '\u2066';
  const PDI_ = '\u2069';
  const upcoming = data.interviews.filter(function (i) {
    return (i.status === 'scheduled' || i.status === 'confirmed') && new Date(i.when).getTime() >= now - 3600000;
  });
  const past = data.interviews.filter(function (i) { return upcoming.indexOf(i) === -1; });

  function countdown(iso) {
    const diff = new Date(iso).getTime() - Date.now();
    if (diff <= 0) return '';
    // أقل من دقيقة كان بيطلع «بعد 0 دقيقة»، والتقريب لفوق كان بيحوّل ٢٣ ساعة
    // لـ«بكرة» — بنستخدم الطرح (floor) وحد أدنى واضح
    if (diff < 60000) return ui('me.iv.moments');
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return ui('me.iv.after') + ' ' + uiPlural('me.iv.minutes', mins);
    const hours = Math.floor(mins / 60);
    if (hours < 24) return ui('me.iv.after') + ' ' + uiPlural('me.iv.hours', hours);
    const days = Math.floor(hours / 24);
    return days === 1 ? ui('me.iv.tomorrow') : ui('me.iv.after') + ' ' + uiPlural('me.iv.days', days);
  }
  function card(i) {
    const left = countdown(i.when);
    return '<div class="card">' +
      '<div class="row-between">' +
        '<div class="row"><div class="chip chip-brand" style="min-width:64px;text-align:center">' +
          fmtDayShort(i.when) + '</div>' +
          '<div><strong>' + esc(i.job ? i.job.title : '') + '</strong>' +
          '<div class="muted small">' + esc(i.with ? i.with.name : '') + ' · ' +
            fmtTime(i.when) + ' · ' + (i.durationMin || 30) + ' ' + esc(ui('me.iv.minUnit')) + ' · ' + esc(LABELS.ivMode[i.mode] || LABELS.ivMode.onsite) + '</div></div></div>' +
        '<div class="row">' + (i.status === 'scheduled' ? '<span class="chip chip-brand">' + esc(ui('me.iv.stScheduled')) + '</span>' :
          i.status === 'confirmed' ? '<span class="chip chip-ok">' + esc(ui('me.iv.stConfirmed')) + '</span>' :
          i.status === 'declined' ? '<span class="chip chip-danger">' + esc(ui('me.iv.stDeclined')) + '</span>' :
          i.status === 'cancelled' ? '<span class="chip chip-danger">' + esc(ui('me.iv.stCancelled')) + '</span>' : '<span class="chip">' + esc(ui('me.iv.stDone')) + '</span>') + '</div>' +
      '</div>' +
      '<div class="row mt-2" style="flex-wrap:wrap;gap:6px">' +
        (i.mode === 'online' && i.link ? '<a class="btn btn-primary btn-sm" href="' + esc(i.link) + '" target="_blank" rel="noopener">' + esc(ui('me.iv.joinLink')) + '</a>' : '') +
        (i.mode === 'onsite' && i.location ? '<span class="chip">' + esc(i.location) + '</span>' : '') +
        (i.status === 'scheduled' ? '<button class="btn btn-primary btn-sm" data-confirm="' + esc(i.id) + '">' + esc(ui('me.iv.confirmAttend')) + '</button>' : '') +
        '<button class="btn btn-outline btn-sm" data-detail="' + esc(i.id) + '">' + esc(ui('me.iv.detail')) + '</button>' +
        (i.status === 'confirmed' ? '<span class="chip chip-ok">' + esc(ui('me.iv.attended')) + '</span>' : '') +
        (i.status === 'declined' ? '<span class="chip chip-danger">' + esc(ui('me.iv.declinedChip')) + '</span>' : '') +
        '<button class="btn btn-ghost btn-sm" data-moreiv="' + esc(i.id) + '">' + esc(ui('me.iv.more')) + '</button>' +
      '</div>' +
      '<div class="row mt-1 hidden" data-moreiv-panel="' + esc(i.id) + '" style="flex-wrap:wrap;gap:6px">' +
        '<button type="button" class="btn btn-outline btn-sm" data-ics="' + esc(i.id) + '">' + esc(ui('me.iv.addCal')) + '</button>' +
        '<button class="btn btn-outline btn-sm" data-copyiv="' + esc(i.id) + '">' + esc(ui('me.iv.copy')) + '</button>' +
        ((i.status === 'scheduled' || i.status === 'confirmed') && !i.changeRequested
          ? '<button class="btn btn-outline btn-sm" data-change="' + esc(i.id) + '">' + esc(ui('me.iv.requestChange')) + '</button>' : '') +
        (i.status === 'scheduled' ? '<button class="btn btn-ghost btn-sm" data-resched="' + esc(i.id) + '">' + esc(ui('me.iv.reschedule')) + '</button>' +
          '<button class="btn btn-ghost btn-sm" data-cancel="' + esc(i.id) + '" style="color:var(--danger)">' + esc(ui('me.iv.cancel')) + '</button>' : '') +
      '</div>' +
      (left && (i.status === 'scheduled' || i.status === 'confirmed') ? '<div class="small muted mt-1">' + esc(left) + ' ' + esc(ui('me.iv.leftOn')) + '</div>' : '') +
      (i.changeRequested ? '<div class="small mt-1" style="color:var(--accent)">' + esc(ui('me.iv.changePending')) + '</div>' : '') +
    '</div>';
  }

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('me.iv.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(uiPlural('me.iv.subCount', upcoming.length)) + ' — ' + esc(ui('me.iv.subTail')) + '</p></div>' +
      '</div>' +
    (function () {
      const soon = upcoming.filter(function (i) { return new Date(i.when).getTime() - now < 24 * 3600000; })[0];
      if (!soon) return '';
      const when = new Date(soon.when);
      const sameDay = when.toDateString() === new Date().toDateString();
      return '<div class="card mb-2" style="background:var(--brand-100)"><strong>' +
        esc(sameDay ? ui('me.iv.today') : ui('me.iv.tomorrowMeeting')) + '</strong>' +
        '<div class="small">' + esc(soon.job ? soon.job.title : '') + ' · ' +
        fmtTime(soon.when) + ' · ' + esc(soon.with ? soon.with.name : '') + '</div></div>';
    })() +
    '<div class="row mb-2" style="gap:6px;flex-wrap:wrap" id="ivFilters">' +
      '<button type="button" class="chip chip-click chip-brand" data-ivfilter="upcoming">' + esc(ui('me.iv.fUpcoming', { n: fmtNum(upcoming.length) })) + '</button>' +
      '<button type="button" class="chip chip-click" data-ivfilter="past">' + esc(ui('me.iv.fPast', { n: fmtNum(past.filter(function (i) { return i.status !== 'cancelled' && i.status !== 'declined'; }).length) })) + '</button>' +
      '<button type="button" class="chip chip-click" data-ivfilter="cancelled">' + esc(ui('me.iv.fCancelled', { n: fmtNum(past.filter(function (i) { return i.status === 'cancelled' || i.status === 'declined'; }).length) })) + '</button>' +
      '<span style="flex:1"></span>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="ivIcal">' + esc(ui('me.iv.exportIcal')) + '</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="remindBtn">' + esc(ui('me.iv.reminders')) + '</button>' +
    '</div>' +
    '<div id="ivUpcoming">' + (upcoming.length ? '<div class="stack">' + upcoming.map(card).join('') + '</div>'
      : '<div class="empty"><div class="icon">📅</div><h3>' + esc(ui('me.iv.emptyTitle')) + '</h3><p>' + esc(ui('me.iv.emptyBody')) + '</p></div>') + '</div>' +
    (past.length ? '<div id="ivPast"><h2 class="mt-3">' + esc(ui('me.iv.pastSection')) + '</h2><div class="stack">' +
      past.map(function (i) { return card(i).replace('<div class="card">', '<div class="card" data-ivcard="' + esc(i.status) + '">'); }).join('') +
      '</div></div>' : '<div id="ivPast"></div>');

  document.getElementById('remindBtn').addEventListener('click', async function () {
    const btn = this;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const res = await api('/me/run-interview-reminders', { method: 'POST' });
      toast(res.created ? ui('me.iv.remindersMade', { n: fmtNum(res.created) }) : ui('me.iv.noReminders'), 'success');
    } catch (err) { toast(err.message, 'error'); }
    finally { btn.disabled = false; }
  });

  // تصدير التقويم كان لينك مباشر: لو الطلب فشل المتصفح بيستبدل الصفحة برسالة
  // السيرفر الخام. بقى fetch + blob، والفشل بيطلع توست عربي.
  async function downloadIcs(url, filename, btn) {
    if (btn && btn.disabled) return;
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('http ' + res.status);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } catch (e) { toast(ui('me.iv.dlFail'), 'error'); }
    finally { if (btn) btn.disabled = false; }
  }
  const icalBtn = document.getElementById('ivIcal');
  if (icalBtn) icalBtn.addEventListener('click', function () {
    downloadIcs('/api/me/interviews/ical', 'wazefni-interviews.ics', icalBtn);
  });
  main().querySelectorAll('[data-ics]').forEach(function (b) {
    b.addEventListener('click', function () {
      const id = b.getAttribute('data-ics');
      const iv = ivAll.filter(function (x) { return x.id === id; })[0];
      const title = iv && iv.job ? iv.job.title : '';
      downloadIcs('/api/interviews/' + id + '/ics', dlFileName('interview-' + title, 'wazefni-interview') + '.ics', b);
    });
  });

  // «المزيد» بيفتح الأزرار الثانوية تحت الكارت بدل ما يزنقوا الصف
  main().querySelectorAll('[data-moreiv]').forEach(function (b) {
    b.addEventListener('click', function () {
      const id = b.getAttribute('data-moreiv');
      const panel = main().querySelector('[data-moreiv-panel="' + id + '"]');
      if (!panel) return;
      const open = panel.classList.toggle('hidden');
      b.textContent = open ? ui('me.iv.more') : ui('me.iv.less');
    });
  });

  // فلتر المقابلات
  const ivAll = data.interviews || [];
  document.querySelectorAll('[data-ivfilter]').forEach(function (b) {
    b.addEventListener('click', function () {
      const f = b.getAttribute('data-ivfilter');
      document.querySelectorAll('[data-ivfilter]').forEach(function (x) { x.classList.remove('chip-brand'); });
      b.classList.add('chip-brand');
      const up = document.getElementById('ivUpcoming');
      const pastEl = document.getElementById('ivPast');
      if (up) up.classList.toggle('hidden', f !== 'upcoming');
      if (pastEl) pastEl.classList.toggle('hidden', f === 'upcoming');
      if (pastEl) {
        let shown = 0;
        pastEl.querySelectorAll('[data-ivcard]').forEach(function (c) {
          const st = c.getAttribute('data-ivcard');
          const show = f === 'cancelled' ? (st === 'cancelled' || st === 'declined') : (st !== 'cancelled' && st !== 'declined');
          c.classList.toggle('hidden', !show);
          if (show) shown++;
        });
        // قسم فاضي من غير أي كلمة كان يبان كأن الصفحة باظت
        let msg = pastEl.querySelector('.iv-filter-empty');
        if (!shown) {
          if (!msg) {
            msg = document.createElement('div');
            msg.className = 'empty iv-filter-empty';
            pastEl.appendChild(msg);
          }
          msg.textContent = f === 'cancelled' ? ui('me.iv.noneCancelled') : ui('me.iv.nonePast');
        } else if (msg) msg.remove();
      }
    });
  });

  // نسخ تفاصيل المقابلة كنص جاهز
  main().querySelectorAll('[data-copyiv]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const iv = ivAll.filter(function (x) { return x.id === b.getAttribute('data-copyiv'); })[0];
      if (!iv) return;
      const text = ui('me.iv.copyIntro', { job: (iv.job ? iv.job.title : '') }) + '\n' +
        ui('me.iv.copyWhen', { when: fmtDateTime(iv.when) }) + '\n' +
        ui('me.iv.copyDur', { n: iv.durationMin || 30 }) + '\n' +
        ui('me.iv.copyType', { type: (LABELS.ivMode[iv.mode] || LABELS.ivMode.onsite) }) + '\n' +
        (iv.mode === 'online' ? ui('me.iv.copyLink', { link: (iv.link || '') }) : ui('me.iv.copyPlace', { place: (iv.location || '') })) + '\n' +
        ui('me.iv.copyWith', { name: (iv.with ? iv.with.name : '') });
      try { await navigator.clipboard.writeText(text); toast(ui('me.iv.copied'), 'success'); }
      catch (e) { openModal({ title: ui('me.iv.detailTitle'), body: '<textarea class="textarea" rows="6" readonly>' + esc(text) + '</textarea>' }); }
    });
  });

  // طلب تغيير الميعاد
  main().querySelectorAll('[data-change]').forEach(function (b) {
    b.addEventListener('click', function () {
      const id = b.getAttribute('data-change');
      openModal({
        title: ui('me.iv.changeTitle'),
        body: '<div class="field"><label>' + esc(ui('me.iv.reasonLabel')) + '</label>' +
            '<textarea class="textarea" id="chReason" rows="3" placeholder="' + esc(ui('me.iv.reasonPh')) + '"></textarea></div>' +
            '<div class="field"><label>' + esc(ui('me.iv.preferredLabel')) + '</label>' +
            '<input class="input" id="chPreferred" placeholder="' + esc(ui('me.iv.preferredPh')) + '" /></div>' +
            '<p class="small muted">' + esc(ui('me.iv.changeHint')) + '</p>',
        footer: '<button class="btn btn-primary" id="sendChange">' + esc(ui('me.iv.sendRequest')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
        onMount: function (root, close) {
          const sbtn = root.querySelector('#sendChange');
          sbtn.addEventListener('click', async function () {
            const reason = root.querySelector('#chReason').value.trim();
            if (reason.length < 5) return toast(ui('me.iv.needReason'), 'error');
            if (sbtn.disabled) return;
            sbtn.disabled = true;
            try {
              await api('/interviews/' + id + '/request-change', { method: 'POST', body: { reason: reason, preferred: root.querySelector('#chPreferred').value.trim() } });
              close();
              toast(ui('me.iv.requestSent'), 'success');
              interviewsPage();
            } catch (err) { sbtn.disabled = false; toast(err.message, 'error'); }
          });
        }
      });
    });
  });

  main().querySelectorAll('[data-confirm]').forEach(function (b) {
    b.addEventListener('click', async function () {
      b.disabled = true;
      try {
        await api('/interviews/' + b.getAttribute('data-confirm') + '/respond', { method: 'POST', body: { action: 'confirm' } });
        toast(ui('me.iv.confirmedToast'), 'success');
        interviewsPage();
      } catch (err) { b.disabled = false; toast(err.message, 'error'); }
    });
  });

  main().querySelectorAll('[data-detail]').forEach(function (b) {
    b.addEventListener('click', function () { openInterviewDetail(b.getAttribute('data-detail')); });
  });
  main().querySelectorAll('[data-resched]').forEach(function (b) {
    b.addEventListener('click', function () { openReschedule(b.getAttribute('data-resched')); });
  });
  main().querySelectorAll('[data-cancel]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const ok = await confirmDialog(ui('me.iv.cancelTitle'), ui('me.iv.cancelBody'), ui('me.iv.cancelOk'));
      if (!ok) return;
      try {
        await api('/interviews/' + b.getAttribute('data-cancel'), { method: 'PATCH', body: { status: 'cancelled' } });
        toast(ui('me.iv.cancelledToast'), 'success');
        interviewsPage();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

async function openInterviewDetail(id) {
  let data;
  try { data = await api('/interviews/' + id); }
  catch (err) { toast(err.message, 'error'); return; }
  const iv = data.interview;
  const fb = iv.seekerFeedback;
  // التقييم كان متاح لمقابلة لسه محصلتش، والسيرفر كان بيقبل ويحفظ التقييم
  const started = new Date(iv.when).getTime() <= Date.now();
  const noteHtml = function (n) {
    return '<div class="small mb-1" data-note="' + esc(n.id || '') + '"><strong>' + esc(n.authorName) + '</strong> · ' +
      fmtDateTime(n.at) + '<div class="muted">' + esc(n.body) + '</div></div>';
  };
  openModal({
    title: ui('me.iv.detailTitle'),
    wide: true,
    body:
      '<div class="card mb-2" style="background:var(--surface-2)">' +
        '<strong>' + esc(iv.job ? iv.job.title : '') + '</strong>' +
        '<div class="small muted">' + fmtDateTime(iv.when) + ' · ' + (iv.durationMin || 30) + ' ' + esc(ui('me.iv.minUnit')) + '</div>' +
        (iv.mode === 'online' && iv.link ? '<div class="small"><a href="' + esc(iv.link) + '" target="_blank" rel="noopener">' + esc(iv.link) + '</a></div>' : '') +
        (iv.location ? '<div class="small">' + esc(iv.location) + '</div>' : '') +
      '</div>' +
      '<h4>' + esc(ui('me.iv.rateHeading')) + '</h4>' +
      (fb ? '<div class="small muted mb-2">' + esc(ui('me.iv.ratedAs', { n: '\u2066' + fb.rating + '/5\u2067' })) + (fb.comment ? ' — ' + esc(fb.comment) : '') + '</div>' : '') +
      (started
        ? '<div class="row mb-2" id="fbStars">' + [1, 2, 3, 4, 5].map(function (n) {
            return '<button class="icon-btn" data-star="' + n + '" style="font-size:1.2rem;color:' + (fb && fb.rating >= n ? '#f59e0b' : 'var(--muted)') + '">★</button>';
          }).join('') + '</div>' +
          '<div class="field"><label>' + esc(ui('me.iv.notesLabel')) + '</label><textarea class="textarea" id="fbComment" rows="2">' + esc(fb ? fb.comment : '') + '</textarea></div>'
        : '<p class="small muted mb-2">' + esc(ui('me.iv.rateLocked')) + '</p>') +
      '<div id="ivNotes"' + (iv.privateNotes && iv.privateNotes.length ? '' : ' class="hidden"') + '>' +
        '<h4>' + esc(ui('me.iv.privateNotes')) + '</h4>' +
        (iv.privateNotes || []).map(noteHtml).join('') +
      '</div>' +
      '<div class="field"><label>' + esc(ui('me.iv.newPrivateNote')) + '</label>' +
        '<textarea class="textarea" id="noteBody" rows="2"></textarea></div>',
    footer: (started ? '<button class="btn btn-primary" id="saveFb">' + esc(ui('me.iv.saveRating')) + '</button>' : '') +
      '<button class="btn btn-outline" id="saveNote">' + esc(ui('me.iv.saveNote')) + '</button>' +
      (iv.status === 'scheduled' || iv.status === 'confirmed' ? '<button class="btn btn-ghost" id="declineIv" style="color:var(--danger)">' + esc(ui('me.iv.declineIv')) + '</button>' : '') +
      '<button class="btn btn-ghost" data-close>' + esc(ui('me.iv.close')) + '</button>',
    onMount: function (root, close) {
      let rating = fb ? fb.rating : 0;
      root.querySelectorAll('[data-star]').forEach(function (s) {
        s.addEventListener('click', function () {
          rating = Number(s.getAttribute('data-star'));
          root.querySelectorAll('[data-star]').forEach(function (x) {
            x.style.color = Number(x.getAttribute('data-star')) <= rating ? '#f59e0b' : 'var(--muted)';
          });
        });
      });
      const fbBtn = root.querySelector('#saveFb');
      if (fbBtn) fbBtn.addEventListener('click', async function () {
        if (!rating) return toast(ui('me.iv.needRating'), 'error');
        if (fbBtn.disabled) return;
        fbBtn.disabled = true;
        try {
          await api('/interviews/' + id + '/feedback', { method: 'POST', body: { rating: rating, comment: root.querySelector('#fbComment').value } });
          close();
          toast(ui('me.iv.ratingSaved'), 'success');
          interviewsPage();
        } catch (err) { fbBtn.disabled = false; toast(err.message, 'error'); }
      });
      const declineBtn = root.querySelector('#declineIv');
      if (declineBtn) declineBtn.addEventListener('click', function () {
        close();
        openModal({
          title: ui('me.iv.declineTitle'),
          body: '<p class="small muted">' + esc(ui('me.iv.declineHint')) + '</p>' +
            '<label class="small muted">' + esc(ui('me.iv.declineReason')) + '</label>' +
            '<textarea class="textarea" id="declReason" rows="2"></textarea>',
          footer: '<button class="btn btn-danger" id="doDecline">' + esc(ui('me.iv.declineOk')) + '</button>' +
            '<button class="btn btn-ghost" data-close>' + esc(ui('me.iv.back')) + '</button>',
          onMount: function (r2, close2) {
            const dbtn = r2.querySelector('#doDecline');
            dbtn.addEventListener('click', async function () {
              if (dbtn.disabled) return;
              dbtn.disabled = true;
              try {
                await api('/interviews/' + id + '/respond', { method: 'POST', body: { action: 'decline', reason: r2.querySelector('#declReason').value } });
                close2();
                toast(ui('me.iv.declinedToast'), 'success');
                interviewsPage();
              } catch (err) { dbtn.disabled = false; toast(err.message, 'error'); }
            });
          }
        });
      });

      // «اتحفظت» كانت بتطلع والمودال بيقفل من غير ما الملاحظة تبان في أي مكان
      const noteBtn = root.querySelector('#saveNote');
      noteBtn.addEventListener('click', async function () {
        const body = root.querySelector('#noteBody').value.trim();
        if (!body) return toast(ui('me.iv.needNote'), 'error');
        if (noteBtn.disabled) return;
        noteBtn.disabled = true;
        try {
          const res = await api('/interviews/' + id + '/notes', { method: 'POST', body: { body: body } });
          const wrap = root.querySelector('#ivNotes');
          if (res && res.note && wrap) {
            wrap.insertAdjacentHTML('beforeend', noteHtml(res.note));
            wrap.classList.remove('hidden');
          }
          root.querySelector('#noteBody').value = '';
          toast(ui('me.iv.noteSaved'), 'success');
        } catch (err) { toast(err.message, 'error'); }
        finally { noteBtn.disabled = false; }
      });
    }
  });
}

async function openReschedule(id) {
  let data;
  try { data = await api('/interviews/' + id); }
  catch (err) { toast(err.message, 'error'); return; }
  const iv = data.interview;
  const d = new Date(iv.when);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  openModal({
    title: ui('me.iv.reschedTitle'),
    body: '<div class="field"><label>' + esc(ui('me.iv.newWhen')) + '</label>' +
      '<input class="input" type="datetime-local" id="newWhen" value="' + local + '" /></div>' +
      '<div class="field"><label>' + esc(ui('me.iv.modeLabel')) + '</label><select class="select" id="newMode">' +
        '<option value="online" ' + (iv.mode === 'online' ? 'selected' : '') + '>' + esc(ui('me.iv.modeOnline')) + '</option>' +
        '<option value="onsite" ' + (iv.mode === 'onsite' ? 'selected' : '') + '>' + esc(ui('me.iv.modeOnsite')) + '</option>' +
      '</select></div>' +
      '<div class="field"><label>' + esc(ui('me.iv.placeLabel')) + '</label><input class="input" id="newPlace" value="' + esc(iv.mode === 'online' ? (iv.link || '') : (iv.location || '')) + '" /></div>',
    footer: '<button class="btn btn-primary" id="doResched">' + esc(ui('me.iv.saveWhen')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
    onMount: function (root, close) {
      const rbtn = root.querySelector('#doResched');
      rbtn.addEventListener('click', async function () {
        const when = root.querySelector('#newWhen').value;
        if (!when) return toast(ui('me.iv.pickTime'), 'error');
        if (new Date(when).getTime() < Date.now() - 60000) return toast(ui('me.iv.pastTime'), 'error');
        if (rbtn.disabled) return;
        rbtn.disabled = true;
        const mode = root.querySelector('#newMode').value;
        const place = root.querySelector('#newPlace').value;
        const body = { when: new Date(when).toISOString(), mode: mode };
        if (mode === 'online') body.link = place; else body.location = place;
        try {
          await api('/interviews/' + id, { method: 'PATCH', body: body });
          close();
          toast(ui('me.iv.timeChanged'), 'success');
          interviewsPage();
        } catch (err) { rbtn.disabled = false; toast(err.message, 'error'); }
      });
    }
  });
}

// ---------- عروض العمل ----------

export async function offersPage() {
  if (!requireRole()) return;
  const data = await api('/offers');
  const list = data.offers || [];
  const pending = list.filter(function (o) { return o.status === 'sent'; });
  // العدّاد بيعد اللي لسه ينفع ترد عليه بس — العرض اللي فات ميعاده مش «مستني ردك»
  const actionable = pending.filter(function (o) { return !o.expired; });
  const rest = list.filter(function (o) { return o.status !== 'sent'; });
  // فلوس جوه نص عربي: معزولة عشان الترتيب ما يتقلبش
  function money(n) { return fmtMoney(n); }

  function card(o) {
    const b = o.breakdown || {};
    const signed = o.signatures && o.signatures.seeker ? o.signatures.seeker : null;
    // عرض سايبه انتهى: مفيش قبول ولا رفض — لازم تمديد من صاحب العمل الأول
    const dead = o.status === 'sent' && o.expired;
    const canRespond = o.status === 'sent' && !o.expired;
    const canSign = !signed && o.status !== 'cancelled' && o.status !== 'declined' && !dead;
    const chipClass = (o.status === 'accepted') ? 'chip-brand'
      : (o.status === 'declined' || o.status === 'cancelled' || dead) ? 'chip-danger' : 'chip-info';
    // أي حالة مش معروفة بتظهر بالعربي — ممنوع يتسرّب كود إنجليزي على الشاشة
    const chipText = dead ? ui('me.of.expired')
      : o.status === 'sent' ? ui('me.of.stPending')
      : o.status === 'accepted' ? ui('me.of.stAccepted')
      : o.status === 'declined' ? ui('me.of.stDeclined')
      : o.status === 'cancelled' ? ui('me.of.stCancelled') : ui('me.of.stOther');
    return '<div class="card">' +
      '<div class="row-between"><div><strong>' + esc(o.job ? o.job.title : '') + '</strong>' +
      '<div class="muted small">' + esc(o.company ? o.company.name : '') + ' · ' + esc(ui('me.of.salaryLabel')) + ' ' + money(o.salary) + '</div></div>' +
      '<span class="chip ' + chipClass + '">' + esc(chipText) + '</span></div>' +
      '<div class="grid grid-3 mt-2" style="gap:10px">' +
        '<div class="stat"><div class="label">' + esc(ui('me.of.gross')) + '</div><div class="value" style="font-size:1.05rem">' + money(b.gross || o.salary) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('me.of.insurance')) + '</div><div class="value" style="font-size:1.05rem">' + money(b.insuranceEmployee || 0) + '</div></div>' +
        '<div class="stat"><div class="label">' + esc(ui('me.of.net')) + '</div><div class="value" style="font-size:1.05rem">' + money(b.net || 0) + '</div></div>' +
      '</div>' +
      '<p class="small muted mt-1">' + esc(b.note || '') + ' · ' + esc(ui('me.of.termsLine', { leave: b.annualLeaveDays || 21, prob: o.probationMonths || 3 })) + '</p>' +
      (o.expiresAt ? '<p class="small muted">' + esc(ui('me.of.validUntil', { d: fmtDate(o.expiresAt) })) + (o.expired ? ' — ' + esc(ui('me.of.expired')) : '') + '</p>' : '') +
      '<div class="row mt-2">' +
        (canRespond
          ? '<button class="btn btn-primary btn-sm" data-accept="' + esc(o.id) + '">' + esc(ui('me.of.accept')) + '</button>' +
            '<button class="btn btn-ghost btn-sm" data-decline="' + esc(o.id) + '" style="color:var(--danger)">' + esc(ui('me.of.decline')) + '</button>'
          : '') +
        '<button class="btn btn-outline btn-sm" data-letter="' + esc(o.id) + '">' + esc(ui('me.of.letter')) + '</button>' +
        (canSign ? '<button class="btn btn-outline btn-sm" data-sign="' + esc(o.id) + '">' + esc(ui('me.of.sign')) + '</button>' : '') +
      '</div>' +
      (dead ? '<p class="small mt-1" style="color:var(--danger)">' + esc(ui('me.of.expiredHint', { d: fmtDate(o.expiresAt) })) + '</p>' : '') +
      (signed ? '<p class="small muted mt-1">' + esc(ui('me.of.signedAt', { at: fmtDateTime(signed.at) })) + '</p>' : '') +
    '</div>';
  }

  main().innerHTML =
    '<div class="row-between mb-2"><div><h1 class="mb-0">' + esc(ui('me.of.title')) + '</h1>' +
      '<p class="muted mb-0">' + esc(actionable.length ? uiPlural('me.of.subPending', actionable.length)
        : (pending.length ? ui('me.of.nonePendingExpired') : ui('me.of.nonePending'))) + '</p></div>' +
      '<button class="btn btn-ghost btn-sm" id="offerReminders">' + esc(ui('me.of.reminders')) + '</button></div>' +
    (pending.length ? '<div class="stack">' + pending.map(card).join('') + '</div>'
      : '<div class="empty"><div class="icon">📄</div><h3>' + esc(ui('me.of.emptyTitle')) + '</h3><p>' + esc(ui('me.of.emptyBody')) + '</p></div>') +
    (rest.length ? '<h2 class="mt-3">' + esc(ui('me.of.past')) + '</h2><div class="stack">' + rest.map(card).join('') + '</div>' : '');

  document.getElementById('offerReminders').addEventListener('click', async function () {
    try {
      const res = await api('/me/run-offer-reminders', { method: 'POST' });
      toast(res.created ? uiPlural('me.of.remindersMade', res.created) : ui('me.of.noReminders'), 'success');
    } catch (err) { toast(err.message, 'error'); }
  });

  main().querySelectorAll('[data-accept]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      const ok = await confirmDialog(ui('me.of.acceptTitle'), ui('me.of.acceptBody'), ui('me.of.acceptOk'));
      if (!ok) return;
      try {
        await api('/offers/' + btn.getAttribute('data-accept') + '/respond', { method: 'POST', body: { accept: true } });
        toast(ui('me.of.acceptedToast'), 'success');
        offersPage();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  main().querySelectorAll('[data-decline]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      openModal({
        title: ui('me.of.declineTitle'),
        body: '<div class="field"><label>' + esc(ui('me.of.reasonLabel')) + '</label><textarea class="textarea" id="declReason" rows="2"></textarea></div>',
        footer: '<button class="btn btn-danger" id="doDecline">' + esc(ui('me.of.declineOk')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#doDecline').addEventListener('click', async function () {
            try {
              await api('/offers/' + btn.getAttribute('data-decline') + '/respond', {
                method: 'POST', body: { accept: false, reason: root.querySelector('#declReason').value }
              });
              close();
              toast(ui('me.of.declinedToast'), 'success');
              offersPage();
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  });

  main().querySelectorAll('[data-letter]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      let res;
      try {
        res = await api('/offers/' + btn.getAttribute('data-letter'));
      } catch (err) { return toast(err.message, 'error'); }
      const o = res.offer;
      openModal({
        title: ui('me.of.letterTitle'),
        wide: true,
        body: '<div id="offerLetter" class="card" style="background:#fff;color:#111;padding:24px">' +
          '<h2 style="margin:0 0 6px">' + esc(o.company ? o.company.name : '') + '</h2>' +
          '<p style="margin:0 0 16px;color:#555">' + fmtDate(o.createdAt) + '</p>' +
          '<p>' + esc(ui('me.of.letterTo', { name: o.seeker ? o.seeker.name : '' })) + '</p>' +
          '<p>' + esc(ui('me.of.letterBody', {
            job: o.job ? o.job.title : '',
            salary: money(o.salary),
            start: o.startDate ? fmtDate(o.startDate) : ui('me.of.tbd')
          })) + '</p>' +
          '<p>' + esc(ui('me.of.letterTerms', { prob: o.probationMonths || 3, leave: o.breakdown.annualLeaveDays || 21 })) + '</p>' +
          (o.benefits ? '<p>' + esc(ui('me.of.letterBenefits', { b: o.benefits })) + '</p>' : '') +
          '<p>' + esc(ui('me.of.letterNet', { n: money(o.breakdown.net) })) + '</p>' +
          (o.signatures && o.signatures.employer ? '<p>' + esc(ui('me.of.letterEmployerSign', { name: o.signatures.employer.name, at: fmtDateTime(o.signatures.employer.at) })) + '</p>' : '') +
          (o.signatures && o.signatures.seeker ? '<p>' + esc(ui('me.of.letterSeekerSign', { name: o.signatures.seeker.name, at: fmtDateTime(o.signatures.seeker.at) })) + '</p>' : '') +
        '</div>',
        footer: '<button class="btn btn-primary" id="printLetter">' + esc(ui('me.of.print')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('me.of.close')) + '</button>',
        onMount: function (root) {
          root.querySelector('#printLetter').addEventListener('click', function () { window.print(); });
        }
      });
    });
  });

  main().querySelectorAll('[data-sign]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      openModal({
        title: ui('me.of.signTitle'),
        body: '<p class="small muted">' + esc(ui('me.of.signHint')) + '</p>' +
          '<div class="field"><label>' + esc(ui('me.of.signName')) + '</label><input class="input" id="signName" value="' + esc(state.user.name) + '" /></div>' +
          '<label class="check"><input type="checkbox" id="signAgree" /> ' + esc(ui('me.of.signAgree')) + '</label>',
        footer: '<button class="btn btn-primary" id="doSign">' + esc(ui('me.of.signOk')) + '</button><button class="btn btn-ghost" data-close>' + esc(ui('common.cancel')) + '</button>',
        onMount: function (root, close) {
          root.querySelector('#doSign').addEventListener('click', async function () {
            try {
              await api('/offers/' + btn.getAttribute('data-sign') + '/sign', {
                method: 'POST',
                body: { name: root.querySelector('#signName').value, agree: root.querySelector('#signAgree').checked }
              });
              close();
              toast(ui('me.of.signedToast'), 'success');
              offersPage();
            } catch (err) { toast(err.message, 'error'); }
          });
        }
      });
    });
  });
}

// ---------- برنامج الإحالة ----------

export async function referralsPage() {
  if (!requireRole()) return;
  let data;
  try {
    data = await api('/me/referrals');
  } catch (err) {
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.rf.errTitle')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('me.rf.errBody')) + '</p>' +
      '<button class="btn btn-primary" id="refRetry" data-retry>' + esc(ui('me.rf.retry')) + '</button></div>';
    const r = document.getElementById('refRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; referralsPage(); });
    return;
  }
  const perJoin = Number(data.pointsPerJoin) || 50;
  const joined = Number(data.joined) || 0;
  const invited = Number(data.invited) || 0;
  // اللينك على الدومين اللي إحنا عليه دلوقتي، مش دومين مثبّت في السيرفر
  const link = location.origin + (data.link || ('/register?ref=' + data.code));
  const rows = (data.referrals || []).slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });

  main().innerHTML =
    '<h1>' + esc(ui('me.rf.title')) + '</h1>' +
    '<p class="muted">' + esc(ui('me.rf.sub')) + '</p>' +
    (data.registrationOpen === false ? '<div class="card mb-2" style="border-color:var(--accent)"><p class="small mb-0">' +
      esc(ui('me.rf.closedNote')) + '</p></div>' : '') +
    '<div class="grid grid-2 mt-2" style="align-items:start">' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('me.rf.yourCode')) + '</h3>' +
        '<div class="row" style="gap:6px;flex-wrap:nowrap"><input class="input" id="refCode" value="' + esc(data.code) + '" readonly dir="ltr" style="flex:1;min-width:0" />' +
        '<button class="btn btn-outline btn-sm" id="copyCode" style="flex:0 0 auto">' + esc(ui('me.rf.copy')) + '</button></div>' +
        '<div class="field mt-2"><label>' + esc(ui('me.rf.inviteLink')) + '</label>' +
        '<input class="input" id="refLink" value="' + esc(link) + '" readonly dir="ltr" /></div>' +
        '<div class="row" style="gap:6px;flex-wrap:wrap">' +
          '<button class="btn btn-primary btn-sm" id="copyLink">' + esc(ui('me.rf.copyLink')) + '</button>' +
          '<a class="btn btn-outline btn-sm" id="shareWa" href="https://wa.me/?text=' + encodeURIComponent(ui('me.rf.waText', { link: link })) + '" target="_blank" rel="noopener">' + esc(ui('me.rf.shareWa')) + '</a>' +
        '</div>' +
        '<p class="small muted mt-2 mb-0">' + esc(ui('me.rf.rule', { n: String(perJoin) })) + '</p>' +
      '</div>' +
      '<div class="card"><h3 class="mb-1">' + esc(ui('me.rf.stats')) + '</h3>' +
        '<div class="grid grid-3" style="gap:10px">' +
          '<div class="stat"><div class="label">' + esc(ui('me.rf.invited')) + '</div><div class="value">' + invited + '</div></div>' +
          '<div class="stat"><div class="label">' + esc(ui('me.rf.joined')) + '</div><div class="value">' + joined + '</div></div>' +
          '<div class="stat"><div class="label">' + esc(ui('me.rf.points')) + '</div><div class="value">' + (Number(data.points) || 0) + '</div></div>' +
        '</div>' +
        '<p class="small muted mt-2 mb-0">' + esc(ui('me.rf.pointsLine', { p: String(Number(data.points) || 0), j: String(joined), n: String(perJoin) })) + '</p>' +
        (rows.length ? '<div class="table-wrap mt-2"><table class="table"><thead><tr><th>' + esc(ui('me.rf.thWho')) + '</th><th>' + esc(ui('me.rf.thWhen')) + '</th><th>' + esc(ui('me.rf.thState')) + '</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr><td dir="ltr" style="text-align:start">' + esc(r.email) + '</td><td class="small">' + esc(fmtDate(r.at)) + '</td>' +
              '<td>' + (r.joined ? '<span class="badge badge-offer">' + esc(ui('me.rf.signedUp')) + '</span>' : '<span class="badge badge-applied">' + esc(ui('me.rf.notYet')) + '</span>') + '</td></tr>';
          }).join('') + '</tbody></table></div>'
          : '<p class="muted small mt-2">' + esc(ui('me.rf.none')) + '</p>') +
      '</div>' +
    '</div>';

  // النسخ كان بيقول «اتنسخ» حتى لو الحافظة مرفوضة — دلوقتي لو فشل بنعرض اللينك في مودال
  function copy(value, okMsg, titleKey, bodyKey) {
    return navigator.clipboard.writeText(value).then(function () {
      toast(okMsg, 'success');
    }).catch(function () {
      openModal({
        title: ui(titleKey),
        body: '<p class="small muted">' + esc(ui(bodyKey)) + '</p>' +
          '<input class="input" id="refBox" readonly value="' + esc(value) + '" dir="ltr" />',
        footer: '<button class="btn btn-primary btn-sm" data-close>' + esc(ui('common.close')) + '</button>',
        onMount: function (root) {
          const box = root.querySelector('#refBox');
          if (box) { box.focus(); box.select(); }
        }
      });
    });
  }
  document.getElementById('copyCode').addEventListener('click', function () {
    copy(String(data.code), ui('me.rf.codeCopied'), 'me.rf.codeTitle', 'me.rf.copyBody');
  });
  document.getElementById('copyLink').addEventListener('click', function () {
    copy(link, ui('me.rf.linkCopied'), 'me.rf.linkTitle', 'me.rf.copyBody');
  });
}

// ============================================================
// صفحة الطلب للباحث — لينك دائم لكل طلب فيه المسار والتفاصيل
// ============================================================
export async function applicationPage(ctx) {
  if (!requireRole()) return;
  const id = ctx.params.id;
  let app;
  try {
    const res = await api('/applications/' + encodeURIComponent(id));
    app = res.application;
  } catch (err) {
    // رسالة الشبكة الافتراضية إنجليزي («Failed to fetch») — بنعرض العربي، وزرار يجرّب تاني
    const msg = String((err && err.message) || '');
    const arabic = /[\u0600-\u06FF]/.test(msg);
    main().innerHTML = '<div class="empty"><h2>' + esc(ui('me.ap.notFound')) + '</h2>' +
      '<p class="small muted">' + esc(arabic ? msg : ui('me.ap.loadFailBody')) + '</p>' +
      '<div class="row" style="justify-content:center">' +
        '<button class="btn btn-primary btn-sm" id="appRetry" data-retry>' + esc(ui('me.ap.retry')) + '</button>' +
        '<a class="btn btn-ghost btn-sm" data-link href="/me/applications">' + esc(ui('me.ap.myApps')) + '</a></div></div>';
    const r = document.getElementById('appRetry');
    if (r) r.addEventListener('click', function () { r.disabled = true; applicationPage(ctx); });
    return;
  }
  const job = app.job || {};
  const company = app.company || {};
  const timeline = (app.timeline || []).slice().reverse();
  const canWithdraw = ['hired', 'withdrawn'].indexOf(app.status) === -1;
  // عرض العمل والمقابلة بتاعين الطلب ده: كانوا في صفحات تانية والطلب نفسه مش بيقول حاجة عنهم
  let myOffer = null;
  let myInterview = null;
  try {
    const od = await api('/offers');
    myOffer = (od.offers || []).filter(function (o) { return o.applicationId === app.id; })
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); })[0] || null;
  } catch (e) { myOffer = null; }
  try {
    const iv = await api('/interviews');
    myInterview = (iv.interviews || []).filter(function (i) { return i.applicationId === app.id; })
      .sort(function (a, b) { return String(a.when).localeCompare(String(b.when)); })[0] || null;
  } catch (e) { myInterview = null; }
  const offerStatusText = { pending: ui('me.of.stPending'), sent: ui('me.of.stPending'), accepted: ui('me.of.stAccepted'), declined: ui('me.of.stDeclined'), cancelled: ui('me.of.stCancelled'), expired: ui('me.ap.offerExpired'), signed: ui('me.ap.offerSigned') };

  main().innerHTML =
    '<div class="row-between mb-2"><div>' +
      '<a class="small muted" data-link href="/me/applications">&larr; ' + esc(ui('me.ap.backAll')) + '</a>' +
      '<h1 class="mb-0">' + esc(job.title || ui('me.ap.appFallback')) + '</h1>' +
      '<p class="muted mb-0">' + esc(company.name || '') + (job.city ? ' · ' + esc(job.city) : '') +
        ' · ' + esc(ui('me.ap.appliedAgo', { when: fmtRelative(app.createdAt) })) + '</p>' +
    '</div><div class="row no-print">' + badge(app.status) +
      '<button class="btn btn-outline btn-sm" id="copyAppLink">' + esc(ui('me.ap.copyLink')) + '</button>' +
      '<button class="btn btn-outline btn-sm" id="printApp">' + esc(ui('me.ap.print')) + '</button></div></div>' +

    '<div class="grid grid-3 mb-2" style="gap:10px">' +
      '<div class="stat"><div class="label">' + esc(ui('me.ap.kpiStage')) + '</div><div class="value" style="font-size:1.05rem">' + esc(app.statusLabel || '') + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('me.ap.kpiMatch')) + '</div><div class="value" style="font-size:1.05rem">' + (app.match && typeof app.match.total === 'number' ? app.match.total + '%' : '—') + '</div></div>' +
      '<div class="stat"><div class="label">' + esc(ui('me.ap.kpiUpdated')) + '</div><div class="value" style="font-size:1.05rem">' + fmtRelative(app.updatedAt || app.createdAt) + '</div></div>' +
    '</div>' +

    (myInterview ? '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('me.ap.ivTitle')) + '</h3>' +
      '<p class="small mb-1"><strong>' + esc(fmtDateTime(myInterview.when)) + '</strong>' +
        (myInterview.durationMin ? ' · ' + esc(ui('me.ap.ivMinutes', { n: myInterview.durationMin })) : '') + '</p>' +
      '<p class="small mb-1">' + esc(myInterview.mode === 'onsite' ? ui('me.ap.ivOnsite') : ui('me.ap.ivOnline')) +
        (myInterview.location ? ' — ' + esc(myInterview.location) : '') + '</p>' +
      (myInterview.link ? '<p class="small mb-1" dir="ltr" style="text-align:start">' + esc(myInterview.link) + '</p>' : '') +
      '<a class="btn btn-outline btn-sm no-print" data-link href="/me/interviews">' + esc(ui('me.ap.ivAll')) + '</a></div>' : '') +
    (myOffer ? '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('me.ap.offerTitle')) + '</h3>' +
      '<p class="small mb-1">' + esc(offerStatusText[myOffer.status] || myOffer.status || ui('me.of.stOther')) +
        (myOffer.salary ? ' · ' + esc(ui('me.of.salaryLabel')) + ' ' + esc(String(myOffer.salary)) : '') + '</p>' +
      '<a class="btn btn-outline btn-sm no-print" data-link href="/me/offers">' + esc(ui('me.ap.offerOpen')) + '</a></div>' : '') +
    '<div class="grid grid-2 mb-2" style="align-items:start">' +
      '<div class="card"><h3 class="mt-0">' + esc(ui('me.ap.timelineTitle')) + '</h3>' +
        (timeline.length ? '<ul class="timeline">' + timeline.map(function (t) {
          return '<li><strong>' + esc(LABELS.stage[t.status] || t.status) + '</strong>' +
            (t.note ? '<div class="small muted">' + esc(t.note) + '</div>' : '') +
            '<span class="when">' + fmtDateTime(t.at) + '</span></li>';
        }).join('') + '</ul>' : '<p class="small muted mb-0">' + esc(ui('me.ap.noUpdates')) + '</p>') + '</div>' +

      '<div class="card"><h3 class="mt-0">' + esc(ui('me.ap.detailsTitle')) + '</h3>' +
        '<p class="small mb-1">' + esc(ui('me.ap.jobLabel')) + ' <a data-link href="/jobs/' + esc(app.jobId) + '">' + esc(job.title || '') + '</a></p>' +
        '<p class="small mb-1">' + esc(ui('me.ap.companyLabel')) + ' ' + esc(company.name || '—') + '</p>' +
        '<p class="small mb-1">' + esc(ui('me.ap.cvAttached')) + ' ' + (app.cvFile ? '<span class="filename" dir="ltr">' + esc(app.cvFile) + '</span>' : esc(ui('me.ap.noCv'))) + '</p>' +
        '<p class="small mb-1">' + esc(ui('me.ap.sourceLabel')) + ' ' + esc(sourceLabel(app.source)) + '</p>' +
        (app.match && app.match.matchedSkills && app.match.matchedSkills.length
          ? '<p class="small mb-1">' + esc(ui('me.ap.matchedSkills')) + '</p><div class="chips">' + app.match.matchedSkills.map(function (s) { return '<span class="chip chip-ok">' + esc(s) + '</span>'; }).join('') + '</div>'
          : '') +
        (app.match && app.match.missingSkills && app.match.missingSkills.length
          ? '<p class="small mb-1 mt-2">' + esc(ui('me.ap.missingSkills')) + '</p><div class="chips">' + app.match.missingSkills.map(function (s) { return '<span class="chip">' + esc(s) + '</span>'; }).join('') + '</div>'
          : '') +
        (canWithdraw ? '<div class="row mt-2 no-print"><button class="btn btn-ghost btn-sm" id="withdrawApp" style="color:var(--danger)">' + esc(ui('me.ap.withdraw')) + '</button></div>' : '') +
      '</div>' +
    '</div>' +

    // المرفقات اللي اتبعتت مع الطلب: الباحث مكانش بيشوفها خالص، ولو الرفع فشل وقت التقديم مكانش فيه طريقة يصلّحها
    '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('me.ap.attTitle')) + '</h3>' +
      ((app.attachments || []).length
        ? (app.attachments || []).map(function (f, i) {
            return '<div class="small"><a href="/api/applications/' + esc(app.id) + '/attachments/' + i + '" target="_blank" rel="noopener">' + esc(f.name) + '</a></div>';
          }).join('')
        : '<p class="small muted mb-1">' + esc(ui('me.ap.attNone')) + '</p>') +
      '<div class="row mt-2 no-print"><label class="btn btn-outline btn-sm">' + esc(ui('me.ap.attAdd')) +
        '<input type="file" id="appAttachInput" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt" hidden /></label>' +
        '<span class="small muted">' + esc(ui('me.ap.attRules')) + '</span></div>' +
    '</div>' +
    (app.coverLetter ? '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('me.ap.coverTitle')) + '</h3><p class="mb-0" style="white-space:pre-wrap">' + esc(app.coverLetter) + '</p></div>' : '') +
    ((app.answers || []).length ? '<div class="card mb-2"><h3 class="mt-0">' + esc(ui('me.ap.answersTitle')) + '</h3>' +
      app.answers.map(function (a) {
        return '<div class="mb-2"><p class="small muted mb-1">' + esc(a.question || a.q || '') + '</p><p class="mb-0">' + esc(a.answer || a.a || '') + '</p></div>';
      }).join('') + '</div>' : '');

  document.getElementById('printApp').addEventListener('click', function () { window.print(); });
  document.getElementById('copyAppLink').addEventListener('click', async function () {
    const url = location.origin + '/me/applications/' + app.id;
    try {
      await navigator.clipboard.writeText(url);
      toast(ui('me.ap.linkCopied'), 'success');
    } catch (e) {
      // المتصفح رفض الحافظة: بنعرض اللينك في مربع محدد بدل ما نرميه في توست من غير سياق
      openModal({
        title: ui('me.ap.linkTitle'),
        body: '<p class="small muted">' + esc(ui('me.ap.linkBody')) + '</p>' +
          '<input class="input" id="appLinkBox" readonly value="' + esc(url) + '" dir="ltr" />',
        footer: '<button class="btn btn-primary btn-sm" data-close>' + esc(ui('common.close')) + '</button>',
        onMount: function (root) {
          const box = root.querySelector('#appLinkBox');
          if (box) { box.focus(); box.select(); }
        }
      });
    }
  });
  // رفع مرفق على الطلب بعد الإرسال (نفس قواعد التقديم: ٣ ملفات، ٢ ميجا للملف)
  const attInput = document.getElementById('appAttachInput');
  if (attInput) attInput.addEventListener('change', async function () {
    const files = Array.from(attInput.files || []).slice(0, 3);
    if (!files.length) return;
    const payload = [];
    try {
      for (const f of files) {
        if (f.size > 2 * 1024 * 1024) throw new Error(ui('me.ap.attTooBig', { name: f.name }));
        const data = await new Promise(function (resolve, reject) {
          const fr = new FileReader();
          fr.onload = function () { resolve(fr.result); };
          fr.onerror = function () { reject(new Error(f.name)); };
          fr.readAsDataURL(f);
        });
        payload.push({ name: f.name, type: f.type, data: data });
      }
      await api('/applications/' + encodeURIComponent(app.id) + '/attachments', { method: 'POST', body: { files: payload } });
    } catch (err) {
      const msg = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('me.ap.attachFail'), 'error');
      attInput.value = '';
      return;
    }
    toast(ui('me.ap.attachOk'), 'success');
    applicationPage(ctx);
  });

  const wd = document.getElementById('withdrawApp');
  if (wd) wd.addEventListener('click', async function () {
    if (wd.disabled) return; // دبل كليك كان بيبعت السحب مرتين
    const ok = await confirmDialog(ui('me.ap.withdrawTitle'), ui('me.ap.withdrawBody'), ui('me.ap.withdrawOk'));
    if (!ok) return;
    wd.disabled = true;
    try {
      await api('/applications/' + encodeURIComponent(app.id) + '/withdraw', { method: 'POST', body: {} });
      toast(ui('me.ap.withdrawnToast'), 'success');
      applicationPage(ctx);
    } catch (err) {
      // الفشل كان بيطلع زي النجاح بالظبط (من غير نوع) — بقى أحمر وواضح
      const msg = String((err && err.message) || '');
      toast(/[\u0600-\u06FF]/.test(msg) ? msg : ui('me.ap.withdrawFail'), 'error');
      wd.disabled = false;
    }
  });
}
