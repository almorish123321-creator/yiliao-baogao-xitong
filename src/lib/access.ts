/**
 * نظام كلمات سر الدخول للوحة الإدخال — edge-safe (بدون node:crypto أو fs
 * في الاستيرادات العلوية) حتى يعمل داخل middleware على Edge runtime.
 *
 * الكوكي: access_key = "{keyId}.{expEpochSec}.{HMAC-SHA256(keyId.exp, secret)}"
 * — التحقق الحسابي هنا (middleware + المسارات)، والتحقق المخزني (إلغاء/انتهاء
 * فعلي من Blob) في hasValidAccessKey — تُستدعى فقط من مسارات Node.
 *
 * ملاحظة: السر مشتق من ADMIN_PASSWORD — تغييرها يُبطل كل جلسات المستخدمين.
 */

import { NextRequest } from "next/server";

export const ACCESS_COOKIE = "access_key";

/** نفس كلمة الأدمن كأساس لتوقيع الجلسات (مزامنة مع src/lib/admin.ts) */
function accessSecret(): string {
  return `${process.env.ADMIN_PASSWORD || "2000"}::access-v1`;
}

async function hmacHex(msg: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(accessSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** بناء قيمة الكوكي لجلسة مستخدم */
export async function createAccessCookieValue(
  keyId: string,
  expEpochSec: number,
): Promise<string> {
  const payload = `${keyId}.${expEpochSec}`;
  return `${payload}.${await hmacHex(payload)}`;
}

/** التحقق من التوقيع والصلاحية الزمنية (بدون لمس المخزن — edge-safe) */
export async function verifyAccessCookie(
  value: string,
): Promise<{ id: string; exp: number } | null> {
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  if (!/^k_[a-f0-9]{12}$/.test(id)) return null;
  const expNum = Number(exp);
  if (!Number.isInteger(expNum) || expNum * 1000 < Date.now()) return null;
  const expected = await hmacHex(`${id}.${exp}`);
  // مقارنة بزمن ثابت
  if (sig.length !== expected.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return null;
  return { id, exp: expNum };
}

export function getAccessCookie(req: NextRequest): string {
  return req.cookies.get(ACCESS_COOKIE)?.value || "";
}

export function accessCookieOptions(maxAgeSec: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: !!process.env.VERCEL,
    path: "/",
    maxAge: Math.max(60, Math.floor(maxAgeSec)),
  };
}

/** التحقق الكامل (Node فقط): توقيع + سجل حي غير ملغى وغير منتهٍ */
export async function hasValidAccessKey(req: NextRequest): Promise<boolean> {
  const raw = getAccessCookie(req);
  if (!raw) return false;
  const v = await verifyAccessCookie(raw);
  if (!v) return false;
  const { listAccessKeys } = await import("./db");
  const key = (await listAccessKeys()).find((k) => k.id === v.id);
  if (!key || key.revoked) return false;
  if (!key.expires_at || new Date(key.expires_at).getTime() < Date.now()) return false;
  return true;
}
