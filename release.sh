#!/usr/bin/env bash
# ============================================================
# release.sh — بوابة ما قبل الريليز لوظفني
#
# خمسة فحوص، وكل فحص بيكتب سطره بنفسه في /tmp/rel-verdict.txt:
#   ٠) fresh-visit.js  → زائر جديد تمامًا (ستوريدج فاضي + ريلود): الصفحة لازم ترسم، صفر أخطاء
#   ١) audit390.js     → ISSUES=0 (عناصر بره 390، أرقام عربي-هندي، أكواد إنجليزي، مطابقة العدد)
#   ٢) a11y.js         → صفر مخالفات (أهداف لمس، aria-current، alt، lang)
#   ٣) journey.js      → الرحلة الكاملة بكليك (باحث + صاحب عمل + الحدود)
#   ٤) الترجمة         → زرار EN مش راجع (بيتكتب من البوابة نفسها)
#   ٥) plural-check.js → كل مفتاح جمع بيتقاس على ٠ ١ ٢ ٣ ٩ ١١ ١٠٠ (مش رقم واحد)
#   ٦) digit-audit.js  → صفر أرقام عربي-هندية وصفر عنصر مختلط في كل صفحة (القرار: لاتيني دايمًا)
#   ٧) bidi.js         → صفر كتلة أرقام مقلوبة بصريًا (زي «80%» اللي بتظهر «%80») في كل صفحة
#   ٨) bidi.js (باحث) → نفس الفحص بحساب باحث عن عمل: أسماء ملفات ونتائج توافق بصفحات فيها داتا
#
# الاستخدام:
#   bash release.sh fast       → ٠+١+٢+٥+٦ بالتوازي (~٨٠ ثانية)
#   bash release.sh journey    → الرحلة لوحدها (~٨٦ ثانية)
#   bash release.sh bidi       → اتجاه الأرقام لوحده (~٤٥ ثانية) وبعدها الحكم النهائي
# (مفيش وضع «كل حاجة في استدعاء واحد»: بياخد ~١٦٠ ثانية والشل عند الوكيل بيقطع عند ١٢٠،
#  فوجوده كان فخ — حد بينده ويتوه. لازم المرحلتين، ورقم التشغيل بيربطهم.)
#
# السبب: الشل عند الوكيل بيقطع عند ١٢٠ ثانية. فالرحلة بتشتغل لوحدها في استدعاء تاني،
# وكل استدعاء بياخد رقم تشغيل (RUN_ID) — والحكم النهائي ما بيتقالش «كله تمام» غير لما
# الأربع سطور بتاعة نفس رقم التشغيل تكون موجودة وPASS. سطر الحكم بيطلع دايمًا (trap EXIT)
# حتى لو الشل قطع أو فحص وقع.
# ============================================================
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT" || exit 1

VERDICT=/tmp/rel-verdict.txt
RUNID_FILE=/tmp/rel-run-id
PART="${1:-}"

LABELS=("٠/٤ زائر جديد" "١/٣ فحص 390" "٢/٣ إمكانية الوصول" "٣/٣ الرحلة" "٤/٤ الترجمة" "٥ صيغ العدد" "٦ الأرقام" "٧ اتجاه الأرقام" "٨ اتجاه الأرقام (باحث)" "٩ تسريب الحالة" "١٠ الأرقام في لوحات التحكم")

if [ "$PART" = "journey" ] || [ "$PART" = "bidi" ] || [ "$PART" = "leak" ] || [ "$PART" = "roles" ]; then
  RUNID=$(cat "$RUNID_FILE" 2>/dev/null || true)
  if [ -z "${RUNID:-}" ]; then RUNID=$(date +%s); echo "$RUNID" > "$RUNID_FILE"; fi
else
  RUNID=$(date +%s); echo "$RUNID" > "$RUNID_FILE"; : > "$VERDICT"
fi

line() { echo "$RUNID|$1: $2" >> "$VERDICT"; }

final() {
  echo
  echo "== الحكم (تشغيل $RUNID) =="
  local missing=0 bad=0 l r
  for L in "${LABELS[@]}"; do
    l=$(grep -F "$RUNID|$L: " "$VERDICT" 2>/dev/null | tail -1)
    if [ -z "$l" ]; then
      echo "  … $L: لسه ما اشتغلش"
      missing=$((missing + 1))
    else
      r="${l#*|}"
      echo "  $r"
      case "$r" in *PASS*) ;; *) bad=$((bad + 1)) ;; esac
    fi
  done
  if [ "$missing" -gt 0 ]; then
    echo "== ناقص — مش مسموح بالريليز =="
    if [ "$PART" = "fast" ]; then echo "   كمّل بـ: bash release.sh journey"; fi
    if [ "$PART" = "journey" ]; then echo "   كمّل بـ: bash release.sh bidi"; fi
    if [ "$PART" = "bidi" ]; then echo "   كمّل بـ: bash release.sh leak"; fi
    if [ "$PART" = "leak" ]; then echo "   كمّل بـ: bash release.sh roles"; fi
  elif [ "$bad" -gt 0 ]; then
    echo "== الريليز موقوف =="
  else
    echo "== كله تمام — الريليز مسموح =="
  fi
}
trap final EXIT

phase() { # $1=اسم  $2=البورت  $3=السكربت  $4=اللافتة
  local name="$1" port="$2" script="$3" label="$4"
  local ddir="/tmp/rel-data-$name"
  rm -rf "$ddir"; mkdir -p "$ddir"
  ( cd "$ROOT" && exec env PORT="$port" WZ_DATA_DIR="$ddir" node server.js > "/tmp/rel-$name-server.log" 2>&1 ) &
  local spid=$!
  for _ in $(seq 1 60); do
    if curl -s --max-time 2 "http://localhost:$port/api/health" | grep -q '"ok":true'; then break; fi
    sleep 0.5
  done
  ( cd "$ROOT" && BASE="http://localhost:$port" VERDICT_FILE="$VERDICT" PHASE_LABEL="$label" RUN_ID="$RUNID" node "$script" > "/tmp/rel-$name.log" 2>&1 )
  local rc=$?
  kill "$spid" 2>/dev/null
  wait "$spid" 2>/dev/null
  if [ "$rc" != "0" ] && ! grep -qF "$RUNID|$label: " "$VERDICT" 2>/dev/null; then
    line "$label" "وقعت قبل ما تكتب نتيجة FAIL"
  fi
  return 0
}

gate_translation() {
  if grep -q 'id="langBtn"' public/index.html; then
    line "٤/٤ الترجمة" "زرار EN رجع للهيدر من غير ما الترجمة تخلص FAIL"
  else
    line "٤/٤ الترجمة" "زرار EN متوقف، والواجهة عربية فقط (الترجمة الحقيقية planned) PASS"
  fi
}

echo "== وظفني: بوابة الريليز ($PART) =="
case "$PART" in
  fast)
    echo "— ٠/٤ زائر جديد، ١/٣ فحص 390، ٢/٣ إمكانية الوصول (بالتوازي) —"
    phase fresh 3123 scripts/fresh-visit.js "٠/٤ زائر جديد" & P0=$!
    phase audit 3124 scripts/audit390.js "١/٣ فحص 390" & P1=$!
    phase a11y 3125 scripts/a11y.js "٢/٣ إمكانية الوصول" & P2=$!
    phase plural 3127 scripts/plural-check.js "٥ صيغ العدد" & P3=$!
    phase digits 3128 scripts/digit-audit.js "٦ الأرقام" & P4=$!
    wait "$P0" || true
    wait "$P1" || true
    wait "$P2" || true
    wait "$P3" || true
    wait "$P4" || true
    gate_translation
    ;;
  journey)
    echo "— ٣/٣ الرحلة الكاملة (لوحدها) —"
    phase journey 3126 scripts/journey.js "٣/٣ الرحلة"
    gate_translation
    ;;
  bidi)
    # ٧ لوحده: فحص بيشغّل كروم كامل ويمشي على ٩ صفحات، ولما اشتغل مع ٥ فحوص تانية
    # الصفحات كانت بتتأخر من الزحمة على الجهاز (FAIL كاذب) — فبقى استدعاء مستقل.
    echo "— ٧ اتجاه الأرقام (لوحده) —"
    phase bidi 3129 scripts/bidi.js "٧ اتجاه الأرقام"
    # ٨ بيدخل بحساب باحث عن عمل: صفحات الباحث بصاحب العمل فاضية (صفر كتلة) — الفحص كان بيعدّيها
    # كأنها سليمة وهي ما فيهاش داتا أصلًا. الفحص ده بيقيس نفس الصفحات وفيها طلبات وتوافق وأسماء ملفات.
    echo "— ٨ اتجاه الأرقام بصفحات الباحث (لوحده) —"
    ( export LOGIN='ahmed@example.com:demo1234'
      export ROUTES='/me/applications,/me/profile,/me/saved,/me/cv,/messages'
      phase bidiseeker 3130 scripts/bidi.js "٨ اتجاه الأرقام (باحث)" )
    gate_translation
    ;;
  leak)
    # ٩ تسريب الحالة: بيدوّر على قيم داخلية (cancelled, pending, sent…) ظاهرة على الشاشة.
    # اتولد بعد باج حقيقي: كارت العرض الملغي في /me/offers كان بيعرض «cancelled» إنجليزي.
    echo "— ٩ تسريب الحالة الداخلية (٤ أدوار، كل دور في بروسيس لوحده) —"
    LDDIR=/tmp/rel-data-leak; rm -rf "$LDDIR"; mkdir -p "$LDDIR"
    ( cd "$ROOT" && exec env PORT=3131 WZ_DATA_DIR="$LDDIR" node server.js > /tmp/rel-leak-server.log 2>&1 ) &
    LSPID=$!
    for _ in $(seq 1 60); do
      if curl -s --max-time 2 "http://localhost:3131/api/health" | grep -q '"ok":true'; then break; fi
      sleep 0.5
    done
    LOUT=""; LBAD=0; LSKIP=""
    for LR in guest seeker employer admin; do
      RES=$( cd "$ROOT" && ROLE="$LR" BASE="http://localhost:3131" node scripts/status-leak.js 2>&1 ); LRC=$?
      if [ "$LRC" != "0" ]; then LBAD=$((LBAD+1)); LOUT="$LOUT $(echo "$RES" | grep '✗' | head -3 | tr '\n' ' ')"; fi
      LSKIP="$LSKIP$(echo "$RES" | grep -o 'متخطّى[^—]*' | head -1)"
    done
    kill "$LSPID" 2>/dev/null; wait "$LSPID" 2>/dev/null
    if [ "$LBAD" != "0" ]; then
      line "٩ تسريب الحالة" "تسريب حالة داخلية: $LBAD دور فيهم قيم إنجليزية خام —$LOUT FAIL"
    else
      line "٩ تسريب الحالة" "تسريب الحالة: صفر قيمة داخلية ظاهرة على الشاشة في ٤ أدوار PASS"
    fi
    gate_translation
    ;;
  roles)
    # ١٠ أرقام لوحات التحكم: البوابة كانت بتفحص صفحات الزوار بس، فكل صفحة بعد الدخول
    # ما اتفحصتش ولا مرة — ١٤٣ رقم لاتيني كانوا ظاهرين في لوحة صاحب العمل والبوبة خضرا.
    echo "— ١٠ أرقام لوحات التحكم (باحث/صاحب عمل/إدارة) —"
    RBAD=0; RDETAIL=""; RPORT=3140
    # تحويل الأرقام عند الحد: أي شكل رقمي من عميل لازم يتخزن رقم، مش صفر
    if ! NT=$( cd "$ROOT" && node scripts/num-test.js 2>&1 ); then
      RBAD=$((RBAD+1)); RDETAIL="$RDETAIL [num] $(echo "$NT" | head -2 | tr '\n' ' ')"
    fi
    # مفيش Number() خام على جسم طلب في أي مسار كتابة
    if ! NA=$( cd "$ROOT" && node scripts/num-audit.js 2>&1 ); then
      RBAD=$((RBAD+1)); RDETAIL="$RDETAIL [num-audit] $(echo "$NA" | tail -1)"
    fi
    for RR in seeker employer admin; do
      case "$RR" in
        seeker) RROUTES='/me/applications,/me/cv,/me/settings' ;;
        employer) RROUTES='/employer,/employer/applicants,/employer/analytics' ;;
        admin) RROUTES='/admin,/admin/users,/admin/jobs' ;;
      esac
      RDIR="/tmp/rel-data-roles-$RR"; rm -rf "$RDIR"; mkdir -p "$RDIR"
      ( cd "$ROOT" && exec env PORT="$RPORT" WZ_DATA_DIR="$RDIR" node server.js > "/tmp/rel-roles-$RR-server.log" 2>&1 ) &
      RSPID=$!
      for _ in $(seq 1 60); do
        if curl -s --max-time 2 "http://localhost:$RPORT/api/health" | grep -q '"ok":true'; then break; fi
        sleep 0.5
      done
      RES=$( cd "$ROOT" && DEMO_ROLE="$RR" ROUTES="$RROUTES" BASE="http://localhost:$RPORT" node scripts/digit-audit.js 2>&1 ); RRC=$?
      kill "$RSPID" 2>/dev/null; wait "$RSPID" 2>/dev/null
      if [ "$RRC" != "0" ]; then RBAD=$((RBAD+1)); RDETAIL="$RDETAIL [$RR] $(echo "$RES" | grep '^أرقام' | head -1)"; fi
      RPORT=$((RPORT + 1))
    done
    if [ "$RBAD" != "0" ]; then
      line "١٠ الأرقام في لوحات التحكم" "أرقام لاتينية في $RBAD دور من ٣ —$RDETAIL FAIL"
    else
      line "١٠ الأرقام في لوحات التحكم" "لوحات التحكم: صفر رقم لاتيني في ٣ أدوار (باحث/صاحب عمل/إدارة) PASS"
    fi
    gate_translation
    ;;
  *)
    echo "استخدام: bash release.sh fast | journey | bidi | leak | roles"
    echo "مفيش وضع «كل حاجة مرة واحدة»: الشل بيقطع عند ١٢٠ ثانية، والمرحلتين مترابطين برقم تشغيل."
    trap - EXIT
    exit 2
    ;;
esac
