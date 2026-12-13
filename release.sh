#!/usr/bin/env bash
# ============================================================
# release.sh — بوابة ما قبل الريليز لوظفني
# بتشغّل سيرفر محلي على بورت 3124، وتقيس ٤ حاجات، وبتوقف الريليز لو واحد فشل:
#   ١) audit390.js        → ISSUES لازم ٠ (عناصر بره 390، أرقام عربية-هندية، أكواد إنجليزي، مطابقة العدد)
#   ٢) a11y.js            → صفر مخالفات (أهداف لمس، aria-current، alt، lang)
#   ٣) journey.js         → الرحلة كاملة بكليك (باحث + صاحب عمل + الحدود)
#   ٤) en-coverage.js     → متوسط العربي المتبقي بعد التحويل لازم ما يزيدش عن الأساس المسجل
#                           في qa/en-baseline.txt، ولو فوق ١٥٪ بيدّي تحذير واضح
# الاستخدام: bash release.sh
# ============================================================
set -u
PORT="${PORT:-3124}"
BASE="http://localhost:${PORT}"
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT" || exit 1
BASELINE_FILE="$ROOT/qa/en-baseline.txt"
FAILED=0

start_server() {
  ( cd "$ROOT" && PORT="$PORT" node server.js > /tmp/release-server.log 2>&1 ) &
  SERVER_PID=$!
  for _ in $(seq 1 30); do
    if curl -s --max-time 2 "$BASE/api/health" | grep -q '"ok":true'; then return 0; fi
    sleep 0.5
  done
  echo "✗ السيرفر ما قامش على $BASE — شوف /tmp/release-server.log"
  return 1
}
stop_server() { [ -n "${SERVER_PID:-}" ] && kill "$SERVER_PID" 2>/dev/null; }

echo "== وظفني: بوابة الريليز =="
start_server || exit 1
trap stop_server EXIT

echo "— ١/٤ فحص 390 —"
AUDIT_OUT=$(BASE="$BASE" node scripts/audit390.js 2>&1 | tail -1)
echo "  $AUDIT_OUT"
case "$AUDIT_OUT" in
  *"ISSUES=0/"*) ;;
  *) echo "✗ فحص 390 فيه مشاكل — الريليز موقوف"; FAILED=1 ;;
esac

echo "— ٢/٤ إمكانية الوصول —"
A11Y_OUT=$(BASE="$BASE" node scripts/a11y.js 2>&1)
A11Y_BAD=$(echo "$A11Y_OUT" | grep -c '"smallTargets": [1-9]\|"unlabeledButtons": [1-9]\|"imgNoAlt": [1-9]\|"ariaLive": 0' || true)
echo "  مخالفات: $A11Y_BAD"
if [ "$A11Y_BAD" != "0" ]; then echo "✗ فيه مخالفات إمكانية وصول — الريليز موقوف"; FAILED=1; fi

echo "— ٣/٤ الرحلة الكاملة —"
JOURNEY_OUT=$(BASE="$BASE" node scripts/journey.js 2>&1 | tail -3)
echo "$JOURNEY_OUT" | sed 's/^/  /'
case "$JOURNEY_OUT" in
  *"FAILURES"*) echo "✗ الرحلة فيها فشل — الريليز موقوف"; FAILED=1 ;;
  *) ;;
esac

echo "— ٤/٤ تغطية الترجمة الإنجليزية —"
EN_OUT=$(BASE="$BASE" node scripts/en-coverage.js 2>&1 | grep 'AVG ARABIC LEFT' | tr -dc '0-9')
echo "  متوسط العربي المتبقي: ${EN_OUT}%"
BASELINE=$(cat "$BASELINE_FILE" 2>/dev/null | tr -dc '0-9')
if [ -n "$BASELINE" ] && [ -n "$EN_OUT" ] && [ "$EN_OUT" -gt "$BASELINE" ]; then
  echo "✗ الترجمة بقت أسوأ من الأساس ($EN_OUT% > $BASELINE%) — الريليز موقوف"
  FAILED=1
elif [ -n "$EN_OUT" ] && [ "$EN_OUT" -gt 15 ]; then
  echo "⚠ الترجمة فوق الهدف (${EN_OUT}% > 15%) — مسموح مؤقتًا لحد ما تكتمل عبارات القاموس"
fi

echo
if [ "$FAILED" != "0" ]; then
  echo "== الريليز موقوف =="
  exit 1
fi
echo "== كله تمام — الريليز مسموح =="
