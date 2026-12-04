/**
 * GET /api/admin/stats — إحصائيات المراقبة (للأدمن فقط).
 *
 * يعيد: الإجمالي (ملفات/أجهزة/اليوم)، تفاصيل كل جهاز (عدد الملفات،
 * أول ظهور، آخر نشاط)، آخر 20 ملفاً، والعدد اليومي لآخر 14 يوماً.
 *
 * يعمل في الوضعين:
 *  - DEMO/Blob: تجميع في الذاكرة من demoAllLeaves()
 *  - Vercel Postgres: استعلامات SQL مجمّعة — وعند غياب الاتصال يتراجع
 *    تلقائياً إلى تجميع Blob (نفس منطق upload-leave الاحتياطي)
 * التوقيت المعروض بتوقيت الرياض (Asia/Riyadh).
 */

import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { isDemoMode, demoAllLeaves, sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEVICE_UNKNOWN = "legacy-unknown";

function shortDevice(d: string | null | undefined): string {
  const s = (d || DEVICE_UNKNOWN).replace(/[^a-zA-Z0-9_-]/g, "");
  return s ? s.slice(0, 8) : DEVICE_UNKNOWN;
}

/** تاريخ YYYY-MM-DD بتوقيت الرياض من طابع زمني */
function riyadhDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function riyadhToday(): string {
  return riyadhDate(new Date().toISOString());
}

/** تجميع من مخزن Blob/JSON (وضع DEMO والوضع الاحتياطي) */
async function demoStats() {
  const all = await demoAllLeaves();
  const today = riyadhToday();

  const deviceMap = new Map<
    string,
    { files: number; first_seen: string; last_seen: string }
  >();
  let todayCount = 0;
  const dailyMap = new Map<string, number>();

  for (const r of all) {
    const key = shortDevice((r as any).device_id);
    const prev = deviceMap.get(key);
    const first =
      prev && prev.first_seen < r.created_at ? prev.first_seen : r.created_at;
    const last =
      prev && prev.last_seen > r.created_at ? prev.last_seen : r.created_at;
    deviceMap.set(key, { files: (prev?.files || 0) + 1, first_seen: first, last_seen: last });
    const day = riyadhDate(r.created_at);
    if (day) dailyMap.set(day, (dailyMap.get(day) || 0) + 1);
    if (day === today) todayCount++;
  }

  const devices = [...deviceMap.entries()]
    .map(([device, v]) => ({ device, ...v }))
    .sort((a, b) => b.files - a.files);

  const recent = [...all]
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .slice(0, 20)
    .map((r) => ({
      code: r.gsl_code,
      name: r.name_ar,
      type: r.leave_type,
      device: shortDevice((r as any).device_id),
      created_at: r.created_at,
    }));

  const daily = [...dailyMap.entries()]
    .map(([day, files]) => ({ day, files }))
    .sort((a, b) => (a.day < b.day ? 1 : -1))
    .slice(0, 14);

  return NextResponse.json({
    success: true,
    mode: "demo",
    totals: { files: all.length, devices: devices.length, today: todayCount },
    devices,
    recent,
    daily,
  });
}

/** تجميع من Vercel Postgres */
async function postgresStats() {
  const totalsRes = await sql`
    SELECT COUNT(*)::int AS files,
           COUNT(DISTINCT COALESCE(device_id, ${DEVICE_UNKNOWN}))::int AS devices,
           COUNT(*) FILTER (WHERE DATE(created_at AT TIME ZONE 'Asia/Riyadh') = DATE(NOW() AT TIME ZONE 'Asia/Riyadh'))::int AS today
    FROM sick_leaves
  `;
  const devicesRes = await sql`
    SELECT COALESCE(device_id, ${DEVICE_UNKNOWN}) AS device,
           COUNT(*)::int AS files,
           MIN(created_at)::text AS first_seen,
           MAX(created_at)::text AS last_seen
    FROM sick_leaves
    GROUP BY 1
    ORDER BY files DESC
  `;
  const recentRes = await sql`
    SELECT gsl_code, name_ar, leave_type,
           COALESCE(device_id, ${DEVICE_UNKNOWN}) AS device,
           created_at::text AS created_at
    FROM sick_leaves
    ORDER BY created_at DESC
    LIMIT 20
  `;
  const dailyRes = await sql`
    SELECT to_char(created_at AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') AS day,
           COUNT(*)::int AS files
    FROM sick_leaves
    GROUP BY 1
    ORDER BY 1 DESC
    LIMIT 14
  `;

  const t = totalsRes.rows[0] || {};
  return NextResponse.json({
    success: true,
    mode: "postgres",
    totals: {
      files: Number(t.files || 0),
      devices: Number(t.devices || 0),
      today: Number(t.today || 0),
    },
    devices: (devicesRes.rows || []).map((r: any) => ({
      device: shortDevice(r.device),
      files: Number(r.files),
      first_seen: r.first_seen,
      last_seen: r.last_seen,
    })),
    recent: (recentRes.rows || []).map((r: any) => ({
      code: r.gsl_code,
      name: r.name_ar,
      type: r.leave_type,
      device: shortDevice(r.device),
      created_at: r.created_at,
    })),
    daily: (dailyRes.rows || []).map((r: any) => ({
      day: r.day,
      files: Number(r.files),
    })),
  });
}

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { success: false, message: "غير مصرح — سجّل الدخول كأدمن" },
      { status: 401 },
    );
  }

  try {
    if (!isDemoMode()) {
      try {
        return await postgresStats();
      } catch (dbErr: unknown) {
        const msg = String((dbErr as Error)?.message || dbErr || "");
        // لا اتصال بقاعدة البيانات → تجميع Blob (نفس تراجع upload-leave)
        if (
          msg.includes("missing_connection_string") ||
          msg.includes("connect") ||
          msg.includes("connection")
        ) {
          return await demoStats();
        }
        throw dbErr;
      }
    }
    return await demoStats();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "فشل جمع الإحصائيات";
    console.error("[admin/stats] Error:", err);
    return NextResponse.json(
      { success: false, message },
      { status: 500 },
    );
  }
}
