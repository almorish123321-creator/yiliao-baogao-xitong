/**
 * مصادقة لوحة الأدمن — بدون حالة (stateless) لتوافق Serverless.
 *
 * التوكن = HMAC-SHA256("sld-admin-v1", ADMIN_PASSWORD) — يُكتب في كوكي
 * httpOnly ويُتحقق منه بإعادة الحساب عند كل طلب. تغيير ADMIN_PASSWORD
 * يُبطل كل الجلسات السابقة فوراً (المطلوب).
 *
 * كلمة المرور: متغير البيئة ADMIN_PASSWORD، وإن غاب استُخدم الافتراضي
 * (يُنصح بضبطه من Vercel → Settings → Environment Variables).
 */

import crypto from "crypto";
import { NextRequest } from "next/server";

export const ADMIN_COOKIE = "sld_admin";

/** كلمة مرور الأدمن — الافتراضي يُستخدم فقط إن لم يُضبط متغير البيئة */
export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || "Seha@Admin-2026";
}

/** توكن الجلسة المشتق من كلمة المرور (يتغير تلقائياً عند تغييرها) */
export function adminSessionToken(): string {
  return crypto
    .createHmac("sha256", adminPassword())
    .update("sld-admin-v1")
    .digest("hex");
}

/** هل الطلب يحمل كوكي جلسة أدمن صالحة؟ (مقارنة زمن-ثابت) */
export function isAdminRequest(req: NextRequest): boolean {
  const token = req.cookies.get(ADMIN_COOKIE)?.value || "";
  const expected = adminSessionToken();
  if (token.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(token, "utf8"),
      Buffer.from(expected, "utf8"),
    );
  } catch {
    return false;
  }
}

export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: !!process.env.VERCEL, // الإنتاج https — محلي http
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // أسبوع
  };
}
