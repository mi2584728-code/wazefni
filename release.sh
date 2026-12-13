#!/usr/bin/env bash
# ============================================================
# release.sh — بوابة ما قبل الريليز لوظفني
# بتشغّل ٣ فحوص بالتوازي (كل واحد على بورت وبيانات لوحدها)، وبعدين فحص الترجمة:
#   ١) audit390.js        → ISSUES لازم ٠ (عناصر بره 390، أرقام عربية-هندية، أكواد إنجليزي، مطابقة العدد)
#   ٢) a11y.js            → صفر مخالفات (أهداف لمس، aria-current، alt، lang)
#   ٣) journey.js         → الرحلة كاملة بكليك (باحث + صاحب عمل + الحدود)
#   ٤) حالة الترجمة       → زرار EN مش راجع، والواجهة عربية فقط
# التوازي مقصود: الفحوص الثلاثة بتاخد ~٢٠٠ ثانية ورا بعضها، و~١٠٠ ثانية مع بعض.
# كل مرحلة ليها WZ_DATA_DIR في /tmp عشان ما تتخانقش على نفس ملف البيانات.
# النتيجة بتتكتب سطر بسطر في /tmp/rel-verdict.txt عشان تفضل موجودة لو الشل قُطع.
# الاستخدام: bash release.sh
# ============================================================
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT" || exit 1
VERDICT=/tmp/rel-verdict.txt
: > "$VERDICT"
FAILED=0
say() { echo "$1"; echo "$1" >> "$VERDICT"; }

phase() { # $1=اسم المرحلة  $2=البورت  $3=السكربت
  local name="$1" port="$2" script="$3"
  local ddir="/tmp/rel-data-$name"
  rm -rf "$ddir"; mkdir -p "$ddir"
  ( cd "$ROOT" && exec env PORT="$port" WZ_DATA_DIR="$ddir" node server.js > "/tmp/rel-$name-server.log" 2>&1 ) &
  local spid=$!
  for _ in $(seq 1 60); do
    if curl -s --max-time 2 "http://localhost:$port/api/health" | grep -q '"ok":true'; then break; fi
    sleep 0.5
  done
  ( cd "$ROOT" && BASE="http://localhost:$port" node "$script" > "/tmp/rel-$name.log" 2>&1 )
  local rc=$?
  kill "$spid" 2>/dev/null
  wait "$spid" 2>/dev/null
  return $rc
}

eval_audit() {
  local out; out=$(tail -1 /tmp/rel-audit.log 2>/dev/null)
  case "$out" in
    *"ISSUES=0/"*) say "١/٣ فحص 390: $out ✓" ;;
    *) say "١/٣ فحص 390: $out ✗"; FAILED=1 ;;
  esac
}
eval_a11y() {
  local bad; bad=$(grep -c '"smallTargets": [1-9]\|"unlabeledButtons": [1-9]\|"imgNoAlt": [1-9]\|"ariaLive": 0' /tmp/rel-a11y.log 2>/dev/null || true)
  if [ "$bad" = "0" ]; then say "٢/٣ إمكانية الوصول: مخالفات=0 ✓"; else say "٢/٣ إمكانية الوصول: مخالفات=$bad ✗"; FAILED=1; fi
}
eval_journey() {
  local out; out=$(tail -3 /tmp/rel-journey.log 2>/dev/null)
  case "$out" in
    *"ALL JOURNEY CHECKS PASSED"*) say "٣/٣ الرحلة: كل الفحوص عدّت ✓" ;;
    *"FAILURES"*) say "٣/٣ الرحلة: $(echo "$out" | tr '\n' ' ') ✗"; FAILED=1 ;;
    *) say "٣/٣ الرحلة: ما خلصتش ✗"; FAILED=1 ;;
  esac
}

echo "== وظفني: بوابة الريليز =="
echo "— بشغّل ١/٣ فحص 390، ٢/٣ إمكانية الوصول، ٣/٣ الرحلة (بالتوازي) —"

phase audit 3124 scripts/audit390.js & P1=$!
phase a11y 3125 scripts/a11y.js & P2=$!
phase journey 3126 scripts/journey.js & P3=$!
wait "$P1" || true; eval_audit
wait "$P2" || true; eval_a11y
wait "$P3" || true; eval_journey

# ٤) حالة الترجمة: زرار EN متوقف مؤقتًا لحد ما النصوص الثابتة تتنقل لمفاتيح i18n
#    (شوف README وqa/DEFECTS.md). البوابة بتتأكد إن الزرار مش راجع بالغلط.
if grep -q 'id="langBtn"' public/index.html; then
  say "٤/٤ الترجمة: زرار EN رجع للهيدر من غير ما الترجمة تخلص ✗"
  FAILED=1
else
  say "٤/٤ الترجمة: زرار EN متوقف، والواجهة عربية فقط (الترجمة الحقيقية planned) ✓"
fi

echo
if [ "$FAILED" != "0" ]; then
  say "== الريليز موقوف =="
  echo "(سجلات المراحل: /tmp/rel-audit.log /tmp/rel-a11y.log /tmp/rel-journey.log)"
  exit 1
fi
say "== كله تمام — الريليز مسموح =="
