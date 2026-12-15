#!/usr/bin/env bash
# نسخة تجريبية قابلة للتصفير: نفس الكود المنشور، بيانات مزروعة، ومجلد بيانات جديد كل تشغيل.
# مفيش أي نقطة إعادة تصفير في الكود نفسه — التصفير هو إعادة تشغيل بمجلد فاضي.
set -euo pipefail
PORT="${PORT:-3710}"
PLAN="${PLAN:?PLAN مطلوب}"
SHOTS="${SHOTS:?SHOTS مطلوب}"
DATA_DIR="$(mktemp -d)"
cleanup() { kill "${SRV:-0}" 2>/dev/null || true; wait "${SRV:-0}" 2>/dev/null || true; rm -rf "$DATA_DIR"; }
trap cleanup EXIT
PORT="$PORT" WZ_DATA_DIR="$DATA_DIR" node server.js >"/tmp/wz-testcopy-$PORT.log" 2>&1 &
SRV=$!
for _ in $(seq 1 30); do curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null && break; sleep 1; done
BASE="http://127.0.0.1:$PORT" PLAN="$PLAN" SHOTS="$SHOTS" node scripts/live-acceptance-audit.js
