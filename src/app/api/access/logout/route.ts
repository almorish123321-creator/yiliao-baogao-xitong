/**
 * POST /api/access/logout — مسح كوكي جلسة المستخدم (يبقى مرتبطاً بجهازه
 * ويستطيع العودة بنفس كلمة السر حتى انتهاء صلاحيتها).
 */

import { NextResponse } from "next/server";
import { ACCESS_COOKIE } from "@/lib/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(ACCESS_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
