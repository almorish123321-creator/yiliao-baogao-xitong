/**
 * /api/admin/blob-token — نقطة مؤقتة لترحيل الخدمة: تُعيد قيمة توكن Blob
 * للأدمن فقط، وتُحذف فور انتهاء الترحيل.
 */
import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const t = process.env.BLOB_READ_WRITE_TOKEN || "";
  return NextResponse.json({ ok: t.length > 0, token: t });
}
