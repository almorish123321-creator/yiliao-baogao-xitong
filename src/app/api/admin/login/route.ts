/**
 * POST /api/admin/login — دخول الأدمن بكلمة المرور.
 * عند التطابق: يُضبط كوكي جلسة httpOnly صالح أسبوعاً.
 */

import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, adminPassword, adminSessionToken, cookieOptions } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const password = String(body?.password || "");

  if (password && password === adminPassword()) {
    const res = NextResponse.json({ success: true });
    res.cookies.set(ADMIN_COOKIE, adminSessionToken(), cookieOptions());
    return res;
  }

  // مهلة قصيرة عند الفشل لإبطاء محاولات التخمين
  await new Promise((r) => setTimeout(r, 400));
  return NextResponse.json(
    { success: false, message: "كلمة المرور غير صحيحة" },
    { status: 401 },
  );
}
