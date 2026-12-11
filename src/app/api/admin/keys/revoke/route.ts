/**
 * POST /api/admin/keys/revoke — إلغاء كلمة سر (للأدمن فقط).
 * الإلغاء فوري: أي جهاز يحمل كوكيها يُرفض من المسارات المحمية (فحص المخزن).
 */

import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";
import { listAccessKeys, saveAccessKey } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  key.revoked = true;
  await saveAccessKey(key);
  return NextResponse.json({ success: true, message: "تم إلغاء الكلمة" });
}
