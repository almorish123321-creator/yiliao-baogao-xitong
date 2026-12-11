/**
 * حاجب الوصول — يحمي لوحة الإدخال (/) وواجهات الكتابة الأربعة:
 * بلا كوكي جلسة مستخدم صالح → تحويل إلى /login (صفحات) أو 401 (API).
 * التحقق هنا حسابي فقط (توقيع+انتهاء) — والتحقق المخزني (إلغاء الأدمن)
 * يتم داخل مسارات Node عبر hasValidAccessKey.
 * مسارات عامة لا تمسها: /login، /admin، /inquiry، واجهات الاستعلام.
 */

import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE, verifyAccessCookie } from "@/lib/access";

export async function middleware(req: NextRequest) {
  const raw = req.cookies.get(ACCESS_COOKIE)?.value || "";
  const valid = raw ? !!(await verifyAccessCookie(raw)) : false;
  if (valid) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { success: false, message: "غير مصرح — الموقع يتطلب كلمة سر" },
      { status: 401 },
    );
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/",
    "/api/generate-pdf",
    "/api/generate-native-report",
    "/api/upload-leave",
    "/api/download-native-pdf",
  ],
};
