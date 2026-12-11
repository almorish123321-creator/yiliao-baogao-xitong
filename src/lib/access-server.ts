/**
 * التحقق المخزني الكامل لجلسات المستخدمين — وحدة Node فقط.
 * منفصلة عن access.ts لأن middleware يعمل على Edge ولا يجوز أن يصل
 * إلى وحدات fs/Blob حتى عند التحليل الساكن أثناء البناء.
 * تُستورد من مسارات API (Node runtime) حصراً.
 */

import { NextRequest } from "next/server";
import { getAccessCookie, verifyAccessCookie } from "@/lib/access";
import { listAccessKeys } from "@/lib/db";

/** التحقق الكامل: توقيع الكوكي + سجل حي غير ملغى وغير منتهٍ */
export async function hasValidAccessKey(req: NextRequest): Promise<boolean> {
  const raw = getAccessCookie(req);
  if (!raw) return false;
  const v = await verifyAccessCookie(raw);
  if (!v) return false;
  const key = (await listAccessKeys()).find((k) => k.id === v.id);
  if (!key || key.revoked) return false;
  if (!key.expires_at || new Date(key.expires_at).getTime() < Date.now()) return false;
  return true;
}
