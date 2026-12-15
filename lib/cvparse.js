// ============================================================
// cvparse.js — استخراج نص السيرة وبياناتها من ملف المستخدم نفسه
// بيدعم PDF (نصي، مش صور) و DOCX و TXT، من غير أي مكتبة خارجية.
// الاستخراج مقترح بس: الواجهة بتوريه للمستخدم يعدّله قبل أي حفظ.
// ============================================================

const zlib = require('node:zlib');

// ---------- PDF ----------

// فك ضغط ستريم واحد لو كان FlateDecode، وإلا بنرجّعه زي ما هو
function inflateMaybe(buf) {
  try { return zlib.inflateSync(buf); } catch (e) { /* مش مضغوط */ }
  try { return zlib.inflateRawSync(buf); } catch (e) { /* مش مضغوط */ }
  return null;
}

function decodePdfString(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== '\\') { out += ch; continue; }
    const next = raw[i + 1];
    if (next === 'n') { out += '\n'; i++; }
    else if (next === 'r') { out += '\r'; i++; }
    else if (next === 't') { out += '\t'; i++; }
    else if (next === 'b') { out += '\b'; i++; }
    else if (next === 'f') { out += '\f'; i++; }
    else if (next === '(' || next === ')' || next === '\\') { out += next; i++; }
    else if (next >= '0' && next <= '7') {
      let oct = '';
      let j = i + 1;
      while (j < raw.length && oct.length < 3 && raw[j] >= '0' && raw[j] <= '7') { oct += raw[j]; j++; }
      out += String.fromCharCode(parseInt(oct, 8));
      i = j - 1;
    } else { i++; }
  }
  return out;
}

function textFromContent(content) {
  let out = '';
  const n = content.length;
  let i = 0;
  let x = 0;
  let y = 0;
  let prevEnd = null; // {x, y}
  let lastFontSize = 11;
  let pendingArray = false;

  const pushText = function (str) {
    if (!str) return;
    if (prevEnd) {
      const dy = Math.abs(y - prevEnd.y);
      const dx = x - prevEnd.x;
      if (dy > 2) out += '\n';
      else if (dx > Math.max(1, lastFontSize * 0.18) && out && !/\s$/.test(out)) out += ' ';
    }
    out += str;
    const avg = lastFontSize * 0.5;
    prevEnd = { x: x + str.length * avg, y: y };
  };

  while (i < n) {
    const ch = content[i];
    if (ch === '(') {
      let depth = 1;
      let j = i + 1;
      let raw = '';
      while (j < n && depth > 0) {
        const c = content[j];
        if (c === '\\') { raw += c + (content[j + 1] || ''); j += 2; continue; }
        if (c === '(') depth++;
        else if (c === ')') { depth--; if (!depth) break; }
        raw += c;
        j++;
      }
      pushText(decodePdfString(raw));
      i = j + 1;
      continue;
    }
    if (ch === '[') {
      // مصفوفة TJ: نصوص + أرقام؛ الرقم السالب الكبير معناه مسافة
      let j = i + 1;
      let depth = 1;
      while (j < n && depth > 0) {
        const c = content[j];
        if (c === '\\') { j += 2; continue; }
        if (c === '[') depth++;
        else if (c === ']') { depth--; if (!depth) break; }
        if (c === '(') {
          let d2 = 1;
          let k = j + 1;
          let raw = '';
          while (k < n && d2 > 0) {
            const cc = content[k];
            if (cc === '\\') { raw += cc + (content[k + 1] || ''); k += 2; continue; }
            if (cc === '(') d2++;
            else if (cc === ')') { d2--; if (!d2) break; }
            raw += cc;
            k++;
          }
          pushText(decodePdfString(raw));
          j = k + 1;
          continue;
        }
        const num = /^-?\d+(?:\.\d+)?/.exec(content.slice(j, j + 12));
        if (num) {
          if (Number(num[0]) <= -120 && out && !/\s$/.test(out)) out += ' ';
          j += num[0].length;
          continue;
        }
        j++;
      }
      i = j + 1;
      pendingArray = true;
      continue;
    }
    // Tm: الأرقام بتيجي قبل الكلمة «a b c d e f Tm» — لازم نقراها من اللي قبلها
    if (ch === 'T' && content[i + 1] === 'm') {
      const before = content.slice(Math.max(0, i - 90), i);
      const m = /(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*$/.exec(before);
      if (m) {
        lastFontSize = Math.abs(Number(m[4])) || lastFontSize;
        const nx = Number(m[5]);
        const ny = Number(m[6]);
        if (prevEnd && Math.abs(ny - y) > 2) out += '\n';
        x = nx; y = ny;
        if (!prevEnd) prevEnd = { x: x, y: y };
      }
      i += 2;
      continue;
    }
    // Td / TD
    if (ch === 'T' && (content[i + 1] === 'd' || content[i + 1] === 'D')) {
      const m = /^T[Dd]\s+(-?[\d.]+)\s+(-?[\d.]+)/.exec(content.slice(i, i + 40));
      if (m) {
        const dx = Number(m[1]);
        const dy = Number(m[2]);
        x += dx; y += dy;
        if (Math.abs(dy) > 2) out += '\n';
        else if (dx > 0) out += ' ';
      }
      i += 2;
      continue;
    }
    if (ch === 'T' && content[i + 1] === '*') {
      out += '\n';
      prevEnd = null;
      i += 2;
      continue;
    }
    if (ch === 'T' && content[i + 1] === 'f') {
      const m = /^Tf\s*\/([^\s]+)\s+(-?[\d.]+)/.exec(content.slice(i, i + 40));
      if (m) lastFontSize = Number(m[2]) || lastFontSize;
      i += 2;
      continue;
    }
    if (ch === 'B' && content[i + 1] === 'T') { prevEnd = null; x = 0; y = 0; i += 2; continue; }
    i++;
  }
  return out;
}

// بعض ملفات الـPDF بتحط الصفحة كلها في سطر واحد (مواضع مطلقة) — بنفكّها لعناوين أقسام وتواريخ
const SECTION_WORDS = ['PROFESSIONAL SUMMARY', 'SUMMARY', 'TECHNICAL SKILLS', 'SKILLS', 'WORK EXPERIENCE', 'PROFESSIONAL EXPERIENCE',
  'EXPERIENCE', 'EMPLOYMENT', 'EDUCATION', 'PROJECTS', 'CERTIFICATIONS', 'LANGUAGES', 'AWARDS', 'VOLUNTEER', 'INTERESTS', 'REFERENCES',
  'الملخص', 'المهارات', 'الخبرة', 'التعليم', 'المشاريع', 'الشهادات', 'اللغات', 'الخبرات'];

function addLineBreaks(text) {
  let t = text;
  SECTION_WORDS.forEach(function (w) {
    const re = new RegExp('\\s*' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'g');
    t = t.replace(re, '\n' + w + '\n');
  });
  // تاريخ يبدأ سطر جديد زي «Feb 2024 - Jul 2026» أو «2018 - 2020»
  t = t.replace(/([^\n])\s*((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s?(?:19|20)\d{2}\s*[-–—]\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s?)?(?:(?:19|20)\d{2}|Present))/g, '$1\n$2');
  // دومين بروفايل ملزوق بالإيميل أو بغيره: «...@gmail.comlinkedin.com»
  t = t.replace(/([a-z0-9])(linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com)/gi, '$1 $2');
  // نقط bullets
  t = t.replace(/\u0015/g, '-').replace(/\u0016/g, '|').replace(/[\u001c\u001d\u001e]/g, ' ');
  t = t.replace(/[ \t]{2,}/g, ' ');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t;
}

function textFromPdf(buf) {
  const latin = buf.toString('latin1');
  const chunks = [];
  let idx = 0;
  while (true) {
    const s = latin.indexOf('stream', idx);
    if (s === -1) break;
    let start = s + 6;
    if (latin[start] === '\r') start++;
    if (latin[start] === '\n') start++;
    const e = latin.indexOf('endstream', start);
    if (e === -1) break;
    const raw = buf.subarray(start, e);
    idx = e + 9;
    const inflated = inflateMaybe(raw);
    if (!inflated) continue;
    const content = inflated.toString('latin1');
    if (content.indexOf('BT') === -1 && content.indexOf('Tj') === -1) continue;
    chunks.push(textFromContent(content));
  }
  return addLineBreaks(chunks.join('\n'));
}

// ---------- DOCX ----------

function textFromDocx(buf) {
  // بنقرا الـcentral directory بتاع الـzip ونفك word/document.xml
  let xml = null;
  // local file headers: ندوّر على اسم الملف جوه البيانات
  const sig = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
  let pos = 0;
  while (true) {
    const at = buf.indexOf(sig, pos);
    if (at === -1) break;
    const nameLen = buf.readUInt16LE(at + 26);
    const extraLen = buf.readUInt16LE(at + 28);
    const compSize = buf.readUInt32LE(at + 18);
    const method = buf.readUInt16LE(at + 8);
    const nameStart = at + 30;
    const name = buf.subarray(nameStart, nameStart + nameLen).toString('utf8');
    const dataStart = nameStart + nameLen + extraLen;
    if (name === 'word/document.xml' && compSize > 0) {
      const data = buf.subarray(dataStart, dataStart + compSize);
      xml = method === 0 ? data.toString('utf8') : (inflateMaybe(data) || Buffer.alloc(0)).toString('utf8');
      break;
    }
    pos = dataStart + (compSize || 0) + 4;
  }
  if (!xml) return '';
  return xml
    .replace(/<w:p[ >]/g, '\n<w:p ')
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(Number(d)); })
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// بعض الملفات بخطوط مدمجة بترجّع رموز مش نص — بنرفضها بدل ما نعرض للمستخدم طلاسم
function looksLikeText(text) {
  let t = String(text || '');
  if (!t.trim()) return false;
  // رموز التحكم اللي بتطلع من بعض ملفات الـPDF مش نص — بنشيلها قبل القياس
  t = t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ');
  const tokens = t.split(/\s+/).filter(Boolean);
  if (tokens.length < 40) return false;
  const plausible = tokens.filter(function (x) { return /^[\p{L}\p{N}][\p{L}\p{N}'’.,\-]{1,}$/u.test(x); }).length;
  const letters = (t.match(/\p{L}/gu) || []).length;
  const letterRatio = letters / t.length;
  const plausibleRatio = plausible / tokens.length;
  // ملفات بخطوط مدمجة (CID) بترجّع رموز بدل حروف: الحروف قليلة والكلمات غير معقولة
  return letterRatio >= 0.40 && plausibleRatio >= 0.15;
}

// ---------- النص الكامل ----------

function extractText(buf, filename, mime) {
  const name = String(filename || '').toLowerCase();
  const head = buf.subarray(0, 5).toString('latin1');
  const finish = function (kind, text) {
    if (!looksLikeText(text)) return { kind: kind, text: '' };
    return { kind: kind, text: String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ') };
  };
  if (head.startsWith('%PDF') || /\.pdf$/.test(name)) return finish('pdf', textFromPdf(buf));
  if (head.startsWith('PK') || /\.docx$/.test(name)) return finish('docx', textFromDocx(buf));
  if (/\.txt$|\.md$/.test(name) || /^text\//.test(String(mime || ''))) return finish('txt', buf.toString('utf8'));
  if (head.startsWith('{\\rtf')) {
    return finish('rtf', buf.toString('latin1').replace(/\\'[0-9a-f]{2}/gi, ' ').replace(/\\[a-z]+\d* ?/gi, ' ').replace(/[{}]/g, ' '));
  }
  return { kind: 'unknown', text: '' };
}

// ---------- استخراج الحقول ----------

const TECH_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'React Native', 'Next.js', 'Node.js', 'Express', 'NestJS', 'Vue', 'Angular', 'Svelte',
  'HTML', 'CSS', 'Sass', 'Tailwind', 'Bootstrap', 'Redux', 'GraphQL', 'REST', 'API', 'Python', 'Django', 'Flask', 'FastAPI',
  'Java', 'Spring', 'Kotlin', 'Swift', 'Flutter', 'Dart', 'PHP', 'Laravel', 'C#', '.NET', 'C++', 'Go', 'Rust', 'Ruby',
  'SQL', 'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'SQLite', 'Firebase', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP',
  'CI/CD', 'Git', 'GitHub', 'Jira', 'Selenium', 'Cypress', 'Playwright', 'Jest', 'Testing', 'QA', 'Figma', 'Photoshop',
  'Excel', 'Power BI', 'Tableau', 'Machine Learning', 'Data Analysis', 'Pandas', 'NumPy', 'TensorFlow', 'PyTorch',
  'SEO', 'Content Writing', 'Marketing', 'Sales', 'Accounting', 'HR', 'Logistics', 'DevOps', 'Linux', 'Nginx', 'Webpack'
];

const TITLE_WORDS = /(developer|engineer|designer|manager|analyst|architect|consultant|specialist|intern|lead|officer|accountant|marketer|writer|مطور|مهندس|مصمم|مدير|محلل|أخصائي|مسؤول|محاسب|كاتب|متدرب)/i;

const CITY_HINTS = ['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'طنطا', 'أسيوط', 'الرياض', 'جدة', 'دبي', 'عن بعد',
  'Cairo', 'Giza', 'Alexandria', 'Mansoura', 'Tanta', 'Assiut', 'Riyadh', 'Jeddah', 'Dubai', 'Remote'];

function cleanLine(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function extractFields(text) {
  const raw = String(text || '');
  const lines = raw.split(/\r?\n/).map(cleanLine).filter(Boolean);
  const joined = lines.join('\n');

  const email = (joined.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [])[0] || '';
  const phoneRaw = (joined.match(/(\+?\d[\d\s().-]{7,}\d)/) || [])[0] || '';
  const phone = phoneRaw.replace(/[^\d+]/g, '');
  const links = [];
  const linkRe = /((?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com)\/[A-Za-z0-9._\-/]+)/gi;
  let m;
  while ((m = linkRe.exec(joined))) links.push(m[1].replace(/[.,;]$/, ''));
  const headPart = joined.slice(0, 400);
  const siteRe = /((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|io|me|dev|app|co|org)(?:\/[A-Za-z0-9._\-/]*)?)/gi;
  const mailDomain = (email.split('@')[1] || '').toLowerCase();
  while ((m = siteRe.exec(headPart))) {
    const cand = m[1].replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[.,;]$/, '');
    if (/@/.test(cand)) continue;
    if (mailDomain && cand.toLowerCase() === mailDomain) continue;
    if (links.some(function (l) { return l === cand || l.indexOf(cand) === 0 || cand.indexOf(l) === 0; })) continue;
    links.push(cand);
    if (links.length > 3) break;
  }

  // الاسم: غالبًا في أول ٣٠٠ حرف قبل أي مسمى وظيفي (وبعض الملفات بتلزق الاسم بالمسمى)
  let name = '';
  const head = joined.slice(0, 300);
  // لو الاسم مكتوب كابيتال (PRAKASH AGRAHARI) وبعده المسمى ملزوق: نفصل عند أول كلمة Title-case
  let capsBoundary = -1;
  if (/^[A-Z]{2,}/.test(head)) {
    const tc = /[A-Z][a-z]/.exec(head);
    if (tc && tc.index >= 3) capsBoundary = tc.index;
  }
  const titleHit = TITLE_WORDS.exec(head);
  if (capsBoundary > 0) {
    name = head.slice(0, capsBoundary).replace(/[|,·•\-–—\s]+$/, '').trim();
  } else if (titleHit && titleHit.index >= 2) {
    name = head.slice(0, titleHit.index).replace(/[|,·•\-–—\s]+$/, '').trim();
    if (name.length > 60 || /@|https?:|\d/.test(name)) name = '';
  }
  if (!name) {
    for (const line of lines.slice(0, 6)) {
      if (/@|https?:|\d{3}/.test(line)) continue;
      const words = line.split(' ').filter(Boolean);
      if (words.length >= 2 && words.length <= 5 && line.length <= 48) { name = line; break; }
    }
  }

  // المسمى: الجزء اللي بعد الاسم لحد أول فاصل، أو أول سطر فيه كلمة وظيفية
  let title = '';
  if (capsBoundary > 0) {
    title = head.slice(capsBoundary).split(/[|·•\n]/)[0].replace(/\s{2,}/g, ' ').trim().slice(0, 70);
  } else if (titleHit && titleHit.index >= 0) {
    title = head.slice(titleHit.index).split(/[|·•\n]/)[0].replace(/\s{2,}/g, ' ').trim().slice(0, 70);
  }
  if (!title) {
    const titleLine = lines.find(function (l) { return TITLE_WORDS.test(l) && l.length <= 90 && !/@/.test(l); });
    if (titleLine) title = cleanLine(titleLine).split(/[|·•]/)[0].trim().slice(0, 70);
  }

  // المدينة
  let city = '';
  for (const hint of CITY_HINTS) {
    const re = new RegExp('(^|[^\\p{L}])' + hint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'iu');
    if (re.test(joined)) { city = hint; break; }
  }

  // سنين الخبرة
  let years = null;
  const yearsRe = /(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?|سنوات|سنة)/i;
  const ym = joined.match(yearsRe);
  if (ym) years = Math.round(Number(ym[1]));
  if (years === null) {
    // من نطاقات التواريخ: أقدم سنة لآخر سنة
    const dates = (joined.match(/\b(19|20)\d{2}\b/g) || []).map(Number).filter(function (y) { return y >= 1980 && y <= 2035; });
    if (dates.length >= 2) {
      const oldest = Math.min.apply(null, dates);
      const newest = Math.max.apply(null, dates);
      if (newest - oldest >= 0 && newest - oldest <= 40) years = newest - oldest;
    }
  }

  // المهارات
  const lower = joined.toLowerCase();
  const skills = [];
  TECH_SKILLS.forEach(function (s) {
    const needle = s.toLowerCase();
    let hit = false;
    if (/^[\w+#.]+$/.test(needle)) {
      hit = new RegExp('(^|[^\\w+#.])' + needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\w+#.])').test(lower);
    } else {
      hit = lower.indexOf(needle) !== -1;
    }
    if (hit) skills.push(s);
  });

  // التعليم
  const edu = [];
  const eduRe = /(bachelor|master|phd|b\.?sc|m\.?sc|b\.?a\b|m\.?a\b|diploma|university|college|institute|بكالوريوس|ماجستير|دكتوراه|دبلوم|جامعة|كلية|معهد)/i;
  lines.forEach(function (l, i) {
    if (!eduRe.test(l) || l.length > 120) return;
    if (edu.some(function (e) { return e.indexOf(l) !== -1 || l.indexOf(e) !== -1; })) return;
    edu.push(l.replace(/(\D)((?:19|20)\d{2})\s*$/, '$1 $2').slice(0, 110));
  });

  // الخبرة: سطور فيها شركة/مسمى + تاريخ
  const experience = [];
  const dateRange = /((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2})\s*[-–—]\s*((?:[A-Za-z]{3,9}\.?\s*)?(?:19|20)\d{2}|present|now|الحالي|الآن)/i;
  lines.forEach(function (l, i) {
    const dm = l.match(dateRange);
    if (!dm) return;
    const before = l.slice(0, dm.index).replace(/[|,·•\-–—\s]+$/, '').trim();
    const prev = lines[i - 1] || '';
    const title = before.length >= 6 ? before : (prev.length <= 110 ? prev : '');
    if (!title) return;
    // سطور التعليم مش خبرة عمل حتى لو فيها سنين
    if (eduRe.test(title)) return;
    const yFrom = (dm[1].match(/(19|20)\d{2}/) || [dm[1]])[0];
    const yToRaw = /present|now|الحالي|الآن/i.test(dm[2]) ? 'current' : ((dm[2].match(/(19|20)\d{2}/) || [dm[2]])[0]);
    experience.push({ title: title.slice(0, 90), period: dm[0].trim(), from: yFrom, to: yToRaw });
  });

  const chars = joined.replace(/\s/g, '').length;
  return {
    name: name, title: title, email: email, phone: phone, city: city,
    years: years, skills: skills.slice(0, 25), education: edu.slice(0, 4),
    links: links.slice(0, 4), experience: experience.slice(0, 6),
    stats: {
      chars: chars,
      lines: lines.length,
      found: [name, title, email, phone, city, years !== null ? 'years' : '', skills.length ? 'skills' : ''].filter(Boolean).length
    }
  };
}

module.exports = { extractText, extractFields, textFromPdf, textFromDocx };
