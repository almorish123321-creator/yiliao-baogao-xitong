/**
 * التحقق المخزني الكامل لجلسات المستخدمين — وحدة Node فقط.
 * منفصلة عن access.ts لأن middleware يعمل على Edge ولا يجوز أن يصل
 * إلى وحدات fs/Blob حتى عند التحليل الساكن أثناء البناء.
 * تُستورد من مسارات API (Node runtime) حصراً.
 */

import { NextRequest } from "next/server";
import { getAccessCookie, verifyAccessCookie } from "@/lib/access";
import { listAccessKeys, saveAccessKey, AccessKeyRecord } from "@/lib/db";

export const QUOTA_MESSAGE =
  "انتهت حصة الملفات في اشتراكك — يمكنك إعادة طباعة الملفات المحفوظة فقط، أو تواصل مع المسؤول للتجديد";

/** رسالة الحصر الموحدة للمسارات */

/** التحقق الكامل مع إعادة سجل الكلمة: توقيع + سجل حي غير ملغى.
 *  الزمني: يشترط عدم انتهاء المدة — اشتراك الملفات: بلا مدة زمنية. */
export async function getValidAccessKey(req: NextRequest): Promise<AccessKeyRecord | null> {
  const raw = getAccessCookie(req);
  if (!raw) return null;
  const v = await verifyAccessCookie(raw);
  if (!v) return null;
  const key = (await listAccessKeys()).find((k) => k.id === v.id);
  if (!key || key.revoked) return null;
  if ((key.kind || "time") === "time") {
    if (!key.expires_at || new Date(key.expires_at).getTime() < Date.now()) return null;
  }
  return key;
}

/** غلاف منطقي بسيط */
export async function hasValidAccessKey(req: NextRequest): Promise<boolean> {
  return !!(await getValidAccessKey(req));
}

/** هل انتهت حصة الملفات لهذا الطلب؟ (رمز محفوظ مسبقاً يُعاد طباعته لا يُحتسب) */
export function fileQuotaExceeded(key: AccessKeyRecord, leaveId: string): boolean {
  if ((key.kind || "time") !== "files") return false;
  const ids = key.issued_ids || [];
  const isNew = !leaveId || !ids.includes(leaveId);
  return isNew && ids.length >= (key.max_files || 0);
}

/** تسجيل ملف صادر فعلاً في اشتراك الملفات (بعد نجاح الحفظ) */
export async function registerIssuedFile(key: AccessKeyRecord, leaveId: string): Promise<void> {
  if ((key.kind || "time") !== "files" || !leaveId) return;
  if (!key.issued_ids) key.issued_ids = [];
  if (key.issued_ids.includes(leaveId)) return;
  key.issued_ids.push(leaveId);
  key.used_files = key.issued_ids.length;
  await saveAccessKey(key);
}
