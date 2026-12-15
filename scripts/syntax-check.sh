#!/bin/bash
# فحص صياغة لكل ملفات الواجهة كـESM — `node --check` على ملف .js العادي بيعدّي ملفات فيها غلط
# (زي فاصلة ناقصة بين مفتاحين في i18n-keys.js) فبننسخها .mjs قبل الفحص.
set -u
fail=0
for f in public/js/*.js; do
  cp "$f" "/tmp/_chk.mjs"
  if ! out=$(node --check /tmp/_chk.mjs 2>&1); then
    echo "FAIL $f"
    echo "$out" | head -4
    fail=1
  fi
done
rm -f /tmp/_chk.mjs
if [ "$fail" = "0" ]; then echo "كل ملفات الواجهة سليمة"; else echo "فيه ملفات فيها أخطاء صياغة"; fi
exit $fail
