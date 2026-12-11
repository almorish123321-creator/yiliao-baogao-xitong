/**
 * GET /api/access/status — هل جلسة المستخدم الحالية صالحة؟
 * تستخدمها صفحة /login للانتقال مباشرة إن كانت الجلسة قائمة،
 * وللتحقق العام من حالة الوصول (بلا تسريب أي بيانات).
 */

import { NextRequest, NextResponse } from "next/server";
import { hasValidAccessKey } from "@/lib/access-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authed = await hasValidAccessKey(req);
  return NextResponse.json({ authed });
}
