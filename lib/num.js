// num.js — تحويل أي قيمة رقمية جاية من عميل لرقم حقيقي.
// العميل ممكن يبعت «٣٠٠٠٠» أو «١٥٬٠٠٠» أو 15000 — كله بيتحوّل لرقم قبل التخزين،
// عشان الترتيب والفلترة على الرواتب ما يتكسروش في سكوت.
const AR_INDIC = /[\u0660-\u0669]/g;
const AR_EXT = /[\u06F0-\u06F9]/g;
const SEP = /[\u066C\u066B,\s]/g;

function toNum(v, dflt) {
  const fallback = dflt === undefined ? 0 : dflt;
  if (typeof v === 'number') return isFinite(v) ? v : fallback;
  const s = String(v == null ? '' : v)
    .replace(AR_INDIC, function (d) { return String(d.charCodeAt(0) - 0x0660); })
    .replace(AR_EXT, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
    .replace(SEP, function (d) { return d === '\u066B' ? '.' : ''; });
  if (s === '' || s === '.' || s === '-') return fallback;
  const n = Number(s);
  return isFinite(n) ? n : fallback;
}

module.exports = { toNum };
