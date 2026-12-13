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

phase() { # $1=اسم المرحلة  $2=البورت  $3=السكربت  $4=اللافتة في ملف النتيجة
  local name="$1" port="$2" script="$3" label="$4"
  local ddir="/tmp/rel-data-$name"
  rm -rf "$ddir"; mkdir -p "$ddir"
  ( cd "$ROOT" && exec env PORT="$port" WZ_DATA_DIR="$ddir" node server.js > "/tmp/rel-$name-server.log" 2>&1 ) &
  local spid=$!
  for _ in $(seq 1 60); do
    if curl -s --max-time 2 "http://localhost:$port/api/health" | grep -q '"ok":true'; then break; fi
    sleep 0.5
  done
  ( cd "$ROOT" && BASE="http://localhost:$port" VERDICT_FILE="$VERDICT" PHASE_LABEL="$label" node "$script" > "/tmp/rel-$name.log" 2>&1 )
  local rc=$?
  kill "$spid" 2>/dev/null
  wait "$spid" 2>/dev/null
  return $rc
}

check_phase() { # $1=اللافتة
  local line; line=$(grep -F "$1: " "$VERDICT" 2>/dev/null | tail -1)
  if [ -z "$line" ]; then
    say "$1: ما كتبش نتيجة ✗"; FAILED=1
  elif printf '%s' "$line" | grep -q "PASS"; then
    echo "$line"
  else
    say "$line ✗"; FAILED=1
  fi
}

echo "== وظفني: بوابة الريليز =="
echo "— ٠/٤ زائر جديد، وبعده ١/٣ فحص 390، ٢/٣ إمكانية الوصول، ٣/٣ الرحلة (بالتوازي) —"

phase fresh 3123 scripts/fresh-visit.js "٠/٤ زائر جديد" & P0=$!
phase audit 3124 scripts/audit390.js "١/٣ فحص 390" & P1=$!
phase a11y 3125 scripts/a11y.js "٢/٣ إمكانية الوصول" & P2=$!
phase journey 3126 scripts/journey.js "٣/٣ الرحلة" & P3=$!
wait "$P0" || true; check_phase "٠/٤ زائر جديد"
wait "$P1" || true; check_phase "١/٣ فحص 390"
wait "$P2" || true; check_phase "٢/٣ إمكانية الوصول"
wait "$P3" || true; check_phase "٣/٣ الرحلة"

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
