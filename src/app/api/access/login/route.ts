/**
 * POST /api/access/login — دخول المستخدم بكلمة السر الصادرة من الأدمن.
 * القواعد:
 *  - كلمة واحدة جهاز واحد: تُربط بأول معرّف جهاز يدخل بها، وترفض غيره.
 *  - الفترة تبدأ من أول دخول (تفعيل): شهر/شهرين/ثلاثة أشهر تقويمية.
 *  - دخول واحد لكل فترة: الكوكي يبقى صالحاً حتى الانتهاء دون إعادة إدخال.
 */

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createAccessCookieValue, ACCESS_COOKIE, accessCookieOptions } from "@/lib/access";
import { listAccessKeys, saveAccessKey } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}

function addMonths(iso: string, months: number): string {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const password = String(body?.password || "").trim();
  const deviceId =
    String(body?.device_id || "")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 80) || null;

  if (!password || !deviceId) {
    return NextResponse.json(
      { success: false, message: "كلمة السر ومعرّف الجهاز مطلوبان" },
      { status: 400 },
    );
  }

  const keys = await listAccessKeys();
  const key = keys.find((k) => k.password_hash === sha256(password));

  if (!key) {
    await new Promise((r) => setTimeout(r, 400)); // إبطاء التخمين
    return NextResponse.json(
      { success: false, message: "كلمة السر غير صحيحة" },
      { status: 401 },
    );
  }
  if (key.revoked) {
    return NextResponse.json(
      { success: false, message: "تم إلغاء هذه الكلمة من المسؤول" },
      { status: 401 },
    );
  }
  if (key.expires_at && new Date(key.expires_at).getTime() < Date.now()) {
    return NextResponse.json(
      { success: false, message: "انتهت صلاحية هذه الكلمة" },
      { status: 401 },
    );
  }
  // جهاز واحد فقط لكل كلمة
  if (key.device_id && key.device_id !== deviceId) {
    return NextResponse.json(
      {
        success: false,
        message: "هذه الكلمة مرتبطة بجهاز آخر — يُسمح بجهاز واحد لكل كلمة",
      },
      { status: 403 },
    );
  }

  // التفعيل عند أول دخول: تُثبَّت المدة من هذه اللحظة
  // التفعيل عند أول دخول: الزمني تُثبَّت مدته من هذه اللحظة،
  // واشتراك الملفات بلا مدة زمنية (يُستهلك بعدد الملفات الصادرة)
  const kind = key.kind || "time";
  if (!key.device_id) {
    key.device_id = deviceId;
    key.activated_at = new Date().toISOString();
    if (kind === "time") {
      key.expires_at = addMonths(key.activated_at, key.duration_months);
    }
    await saveAccessKey(key);
  }

  const expEpochSec =
    kind === "time" && key.expires_at
      ? Math.floor(new Date(key.expires_at).getTime() / 1000)
      : Math.floor(Date.now() / 1000) + 365 * 86400; // الملفات: كوكي سنة — الحصر الفعلي من المخزن
  const remainingSec = Math.max(60, expEpochSec - Math.floor(Date.now() / 1000));
  const res = NextResponse.json({
    success: true,
    message: "تم الدخول بنجاح",
    expires_at: key.expires_at,
  });
  res.cookies.set(
    ACCESS_COOKIE,
    await createAccessCookieValue(key.id, expEpochSec),
    accessCookieOptions(remainingSec),
  );
  return res;
}
