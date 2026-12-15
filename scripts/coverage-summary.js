// ملخص تغطية التدقيق: بيلم كل ملفات coverage.json من /downloads،
// وبيجمّع شرائح نفس المسار (START_AT) في صف واحد بدل ما آخر شريحة تمسح اللي قبلها.
const fs = require('fs');
const path = require('path');
const rank = { live: 5, testcopy: 4, isolated: 3, field: 2, unverified: 1 };
const acc = new Map();
for (const root of fs.readdirSync('/downloads')) {
  if (!root.startsWith('wz-acceptance') && !root.startsWith('wz-testcopy')) continue;
  const base = path.join('/downloads', root);
  let entries = [];
  try { entries = fs.readdirSync(base, { withFileTypes: true }); } catch (e) { continue; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const f = path.join(base, e.name, 'coverage.json');
    if (!fs.existsSync(f)) continue;
    let c; try { c = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (err) { continue; }
    if (!c.route) continue;
    const mode = root.startsWith('wz-testcopy') ? 'testcopy' : 'live';
    const key = mode + ' ' + c.role + ' ' + c.route;
    const cur = acc.get(key) || { mode, route: c.route, role: c.role, discovered: 0, rows: new Map() };
    cur.discovered = Math.max(cur.discovered, c.discovered || 0);
    for (const r of c.rows || []) {
      const prev = cur.rows.get(r.i);
      if (!prev || (rank[r.status] || 0) > (rank[prev.status] || 0)) cur.rows.set(r.i, r);
    }
    acc.set(key, cur);
  }
}
const rows = [...acc.values()].map(r => {
  const list = [...r.rows.values()];
  const n = s => list.filter(x => x.status === s).length;
  return { mode: r.mode, route: r.route, role: r.role, discovered: r.discovered, live: n('live'), isolated: n('isolated'), testCopy: n('testcopy'), fields: n('field'), unverified: n('unverified') };
}).sort((a, b) => (a.mode + a.role + a.route).localeCompare(b.mode + b.role + b.route));
console.log('mode\troute\trole\tdiscovered\tlive\tisolated\ttestCopy\tfields\tunverified');
for (const r of rows) console.log([r.mode, r.route, r.role, r.discovered, r.live, r.isolated, r.testCopy, r.fields, r.unverified].join('\t'));
for (const mode of ['live', 'testcopy']) {
  const sub = rows.filter(r => r.mode === mode);
  const t = sub.reduce((a, r) => { for (const k of ['discovered', 'live', 'isolated', 'testCopy', 'fields', 'unverified']) a[k] += r[k]; return a; }, { discovered: 0, live: 0, isolated: 0, testCopy: 0, fields: 0, unverified: 0 });
  console.log(['TOTAL-' + mode, sub.length + ' routes', '', t.discovered, t.live, t.isolated, t.testCopy, t.fields, t.unverified].join('\t'));
}
