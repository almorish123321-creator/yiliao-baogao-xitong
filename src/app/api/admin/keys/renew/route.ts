/**
 * POST /api/admin/keys/renew — تجديد اشتراك (للأدمن فقط).
 *  زمني  : {id, months:1|2|3} — لم تُفعّل بعد → تُمدَّد المدة؛ منتهية → تبدأ
 *          من الآن؛ نشطة → تُمدَّد من تاريخ الانتهاء الحالي.
 *  ملفات : {id, files:5|10} — تُضاف للحصة المتبقية (الملفات الصادرة تبقى).
 */

import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { listAccessKeys, saveAccessKey, AccessKeyRecord } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function addMonths(iso: string, months: number): string {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ success: false, message: "غير مصرح" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const id = String(body?.id || "");
  if (!/^k_[a-f0-9]{12}$/.test(id)) {
    return NextResponse.json({ success: false, message: "معرّف غير صالح" }, { status: 400 });
  }

  const keys = await listAccessKeys();
  const key = keys.find((k) => k.id === id);
  if (!key) {
    return NextResponse.json({ success: false, message: "الكلمة غير موجودة" }, { status: 404 });
  }
  if (key.revoked) {
    return NextResponse.json(
      { success: false, message: "الكلمة ملغاة — لا يمكن تجديدها" },
      { status: 400 },
    );
  }

  const kind = key.kind || "time";

  if (kind === "time") {
    const months = Number(body?.months);
    if (![1, 2, 3].includes(months)) {
      return NextResponse.json(
        { success: false, message: "التجديد يجب أن يكون 1 أو 2 أو 3 أشهر" },
        { status: 400 },
      );
    }
    if (!key.activated_at || !key.expires_at) {
      // لم تُفعّل بعد — تُمدَّد المدة فقط (تبدأ عند أول استخدام)
      key.duration_months = key.duration_months + months;
    } else if (new Date(key.expires_at).getTime() < Date.now()) {
      // منتهية — تبدأ فترة جديدة من الآن (نفس الجهاز المرتبط يبقى)
      key.expires_at = addMonths(new Date().toISOString(), months);
    } else {
      // نشطة — تُمدَّد من تاريخ الانتهاء الحالي
      key.expires_at = addMonths(key.expires_at, months);
    }
    await saveAccessKey(key);
    return NextResponse.json({
      success: true,
      message: "تم تجديد الاشتراك الزمني",
      expires_at: key.expires_at,
    });
  }

  // اشتراك ملفات — تُضاف للحصة
  const files = Number(body?.files);
  if (![5, 10].includes(files)) {
    return NextResponse.json(
      { success: false, message: "الإضافة يجب أن تكون 5 أو 10 ملفات" },
      { status: 400 },
    );
  }
  key.max_files = (key.max_files || 0) + files;
  await saveAccessKey(key);
  return NextResponse.json({
    success: true,
    message: "تم تجديد اشتراك الملفات",
    max_files: key.max_files,
    remaining: key.max_files - (key.used_files || 0),
  });
}

// نوع مساعد مستقبلاً (يمنع تحذير عدم الاستخدام في بناء بعض الأدوات)
export type RenewedKey = AccessKeyRecord;
