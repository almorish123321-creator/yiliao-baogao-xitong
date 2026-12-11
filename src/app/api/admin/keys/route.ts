/**
 * /api/admin/keys — إدارة كلمات سر دخول المستخدمين (للأدمن فقط).
 *  GET  : سرد كل الكلمات (بلا بيانات حساسة — الهاش لا يعاد أبداً).
 *  POST : إصدار كلمة جديدة {duration_months: 1|2|3, label?} — الكلمة
 *         الصريحة تُعاد مرة واحدة فقط في رد الإصدار ثم لا تُعرض مجدداً.
 */

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { isAdminRequest } from "@/lib/admin";
import { listAccessKeys, saveAccessKey, AccessKeyRecord } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// حروف بلا ارتباك بصري (بلا 0/O/1/I/L) لتسهيل النقل اليدوي
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generatePassword(): string {
  const pick = () =>
    ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  const a = Array.from({ length: 4 }, pick).join("");
  const b = Array.from({ length: 4 }, pick).join("");
  return `${a}-${b}`;
}

function statusOf(k: AccessKeyRecord): string {
  if (k.revoked) return "revoked";
  if (!k.activated_at || !k.expires_at) return "pending";
  if (new Date(k.expires_at).getTime() < Date.now()) return "expired";
  return "active";
}

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ success: false, message: "غير مصرح" }, { status: 401 });
  }
  const keys = await listAccessKeys();
  return NextResponse.json({
    success: true,
    keys: keys
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .map((k) => ({
        id: k.id,
        mask: k.password_mask,
        label: k.label,
        duration_months: k.duration_months,
        device: (k.device_id || "").slice(0, 8) || null,
        activated_at: k.activated_at,
        expires_at: k.expires_at,
        status: statusOf(k),
        created_at: k.created_at,
      })),
  });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ success: false, message: "غير مصرح" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const duration = Number(body?.duration_months);
  if (![1, 2, 3].includes(duration)) {
    return NextResponse.json(
      { success: false, message: "المدة يجب أن تكون 1 أو 2 أو 3 أشهر" },
      { status: 400 },
    );
  }
  const label = String(body?.label || "")
    .replace(/[\r\n<>]/g, "")
    .trim()
    .slice(0, 60);

  const password = generatePassword();
  const record: AccessKeyRecord = {
    id: `k_${crypto.randomBytes(6).toString("hex")}`,
    password_hash: crypto.createHash("sha256").update(password, "utf8").digest("hex"),
    password_mask: `${password.slice(0, 2)}••••••`,
    label,
    duration_months: duration,
    device_id: null,
    activated_at: null,
    expires_at: null,
    revoked: false,
    created_at: new Date().toISOString(),
  };
  await saveAccessKey(record);

  return NextResponse.json({
    success: true,
    // الكلمة الصريحة تُعرض مرة واحدة هنا فقط
    password,
    key: { id: record.id, label, duration_months: duration, created_at: record.created_at },
  });
}
