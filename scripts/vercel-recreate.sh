#!/usr/bin/env bash
# إعادة إنشاء خدمة almoqeesehh على Vercel من الصفر — يتطلب:
#   VERCEL_TOKEN=<توكن من vercel.com/account/tokens>      (إلزامي)
#   DATABASE_URL=<رابط Postgres من لوحة Vercel → Storage> (إلزامي — غير موجود في المستودع)
# الاستخدام: VERCEL_TOKEN=... DATABASE_URL=... bash scripts/vercel-recreate.sh
set -euo pipefail

: "${VERCEL_TOKEN:?ناقص VERCEL_TOKEN — أنشئه من vercel.com/account/tokens}"
: "${DATABASE_URL:?ناقص DATABASE_URL — انسخه من لوحة Vercel قبل حذف المشروع القديم!}"

TEAM_ARG=""
[ -n "${VERCEL_TEAM:-}" ] && TEAM_ARG="--scope $VERCEL_TEAM"
PROJ="${NEW_NAME:-almoqeesehh}"
API="https://api.vercel.com/v9/projects"

echo "1) حذف المشروع القديم almoqeesehh ..."
curl -s -o /dev/null -w "%{http_code}\n" -X DELETE \
  -H "Authorization: Bearer $VERCEL_TOKEN" "$API/almoqeesehh$TEAM_ARG" || true

echo "2) إنشاء مشروع جديد باسم $PROJ ..."
curl -s -X POST -H "Authorization: Bearer $VERCEL_TOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"$PROJ\",\"framework\":\"nextjs\"}" \
  "$API$TEAM_ARG" | head -c 200; echo

echo "3) ضبط متغيرات البيئة ..."
for ENV_NAME in DATABASE_URL; do
  curl -s -o /dev/null -w "$ENV_NAME: %{http_code}\n" -X POST \
    -H "Authorization: Bearer $VERCEL_TOKEN" -H "Content-Type: application/json" \
    -d "{\"target\":[\"production\",\"preview\"],\"type\":\"encrypted\",\"value\":\"$DATABASE_URL\"}" \
    "$API/$PROJ/env$TEAM_ARG"
done

echo "4) النشر الفوري من الكود المحلي ..."
cd /home/z/my-project
npx --yes vercel@latest deploy --prod --yes --token "$VERCEL_TOKEN" $TEAM_ARG --name "$PROJ"

echo "5) فحص الصحة ..."
sleep 20
NEW_URL="https://$PROJ.vercel.app"
curl -s "$NEW_URL/api/version" | head -c 120; echo
curl -s -o /dev/null -w "login: %{http_code}\n" "$NEW_URL/login"
curl -s -o /dev/null -w "استعلام سجل حقيقي: %{http_code}\n" "$NEW_URL/api/inquire?gsl=GSL26121793493"

echo "6) استعادة البيانات إن كانت القاعدة جديدة فارغة (اختياري):"
echo "   cd download/backup-db-2026-12-17 && psql \"\$DATABASE_URL\" -f schema.sql && npm i pg && DATABASE_URL=... node restore-db.js production-records.json"
