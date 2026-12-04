"use client";

/**
 * لوحة الأدمن — /admin
 * مراقبة: إجمالي الملفات المصدرة، عدد الأجهزة المستخدمة، تفاصيل كل جهاز،
 * آخر 20 ملفاً، والعدد اليومي لآخر 14 يوماً.
 * الحماية: كلمة مرور الأدمن (ADMIN_PASSWORD) → كوكي httpOnly أسبوع.
 */

import { useCallback, useEffect, useState } from "react";

interface DeviceRow {
  device: string;
  files: number;
  first_seen: string;
  last_seen: string;
}
interface RecentRow {
  code: string;
  name: string;
  type: string;
  device: string;
  created_at: string;
}
interface DailyRow {
  day: string;
  files: number;
}
interface Stats {
  totals: { files: number; devices: number; today: number };
  devices: DeviceRow[];
  recent: RecentRow[];
  daily: DailyRow[];
}

const TYPE_LABELS: Record<string, string> = {
  sickleave: "إجازة مرضية",
  companion: "مرافقة مريض",
  companion_review: "مشهد مراجعة",
  visit_review: "مراجعة زيارة",
};

const fmtDateTime = new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
  timeZone: "Asia/Riyadh",
  dateStyle: "short",
  timeStyle: "short",
});

function fmt(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return fmtDateTime.format(d);
}

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);

  const loadStats = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/api/admin/stats", { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      if (!data?.success) return false;
      setStats(data as Stats);
      return true;
    } catch {
      return false;
    }
  }, []);

  // عند الفتح: جرّب تحميل الإحصائيات — إن نجحت فالجلسة قائمة
  useEffect(() => {
    (async () => {
      const ok = await loadStats();
      setAuthed(ok);
      setChecking(false);
    })();
  }, [loadStats]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setLoginError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setLoginError(data?.message || "كلمة المرور غير صحيحة");
        return;
      }
      const ok = await loadStats();
      if (ok) setAuthed(true);
      else setLoginError("فشل تحميل الإحصائيات — أعد المحاولة");
    } catch {
      setLoginError("تعذر الاتصال بالخادم");
    } finally {
      setBusy(false);
      setPassword("");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    setAuthed(false);
    setStats(null);
  };

  // ==================== شاشة الدخول ====================
  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-gray-500">جارٍ التحقق…</p>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-white rounded-2xl shadow-lg border border-gray-200 p-6"
        >
          <h1 className="text-xl font-bold text-gray-900 mb-1">لوحة الأدمن</h1>
          <p className="text-sm text-gray-500 mb-5">
            هذه اللوحة محمية — للمسؤول فقط
          </p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="كلمة مرور الأدمن"
            autoFocus
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 mb-3"
          />
          {loginError && (
            <p className="text-sm text-red-600 mb-3">{loginError}</p>
          )}
          <button
            type="submit"
            disabled={busy || !password}
            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-2.5 transition-colors"
          >
            {busy ? "جارٍ التحقق…" : "دخول"}
          </button>
        </form>
      </div>
    );
  }

  // ==================== لوحة الإحصائيات ====================
  const totals = stats?.totals;

  return (
    <div className="min-h-screen bg-gray-100 p-4 md:p-8" dir="rtl">
      <div className="max-w-5xl mx-auto">
        {/* الترويسة */}
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              لوحة الأدمن — مراقبة الإصدارات
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              بيانات حية بتوقيت الرياض — مرئية للمسؤول فقط
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            خروج
          </button>
        </div>

        {/* بطاقات الإجماليات */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
            <p className="text-sm text-gray-500">إجمالي الملفات المصدرة</p>
            <p className="text-3xl font-extrabold text-gray-900 mt-2">
              {totals?.files ?? "—"}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
            <p className="text-sm text-gray-500">عدد الأجهزة المستخدمة</p>
            <p className="text-3xl font-extrabold text-gray-900 mt-2">
              {totals?.devices ?? "—"}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
            <p className="text-sm text-gray-500">ملفات اليوم</p>
            <p className="text-3xl font-extrabold text-emerald-600 mt-2">
              {totals?.today ?? "—"}
            </p>
          </div>
        </div>

        {/* جدول الأجهزة */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm mb-8 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200">
            <h2 className="font-bold text-gray-900">الأجهزة المستخدمة</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500">
                  <th className="text-right px-5 py-3 font-medium">معرّف الجهاز</th>
                  <th className="text-right px-5 py-3 font-medium">عدد الملفات</th>
                  <th className="text-right px-5 py-3 font-medium">أول ظهور</th>
                  <th className="text-right px-5 py-3 font-medium">آخر نشاط</th>
                </tr>
              </thead>
              <tbody>
                {stats?.devices.map((d) => (
                  <tr key={d.device} className="border-t border-gray-100">
                    <td className="px-5 py-3 font-mono text-gray-800" title="معرّف عشوائي يُنشأ لكل جهاز">
                      {d.device}
                    </td>
                    <td className="px-5 py-3 font-bold text-gray-900">{d.files}</td>
                    <td className="px-5 py-3 text-gray-600">{fmt(d.first_seen)}</td>
                    <td className="px-5 py-3 text-gray-600">{fmt(d.last_seen)}</td>
                  </tr>
                ))}
                {!stats?.devices.length && (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-gray-400">
                      لا توجد سجلات بعد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* آخر الملفات */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm mb-8 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200">
            <h2 className="font-bold text-gray-900">آخر 20 ملفاً مصدراً</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-gray-500">
                  <th className="text-right px-5 py-3 font-medium">الرمز</th>
                  <th className="text-right px-5 py-3 font-medium">الاسم</th>
                  <th className="text-right px-5 py-3 font-medium">النوع</th>
                  <th className="text-right px-5 py-3 font-medium">الجهاز</th>
                  <th className="text-right px-5 py-3 font-medium">وقت الحفظ</th>
                </tr>
              </thead>
              <tbody>
                {stats?.recent.map((r, i) => (
                  <tr key={`${r.code}-${i}`} className="border-t border-gray-100">
                    <td className="px-5 py-3 font-mono text-gray-800">{r.code}</td>
                    <td className="px-5 py-3 text-gray-800">{r.name}</td>
                    <td className="px-5 py-3 text-gray-600">
                      {TYPE_LABELS[r.type] || r.type}
                    </td>
                    <td className="px-5 py-3 font-mono text-gray-600">{r.device}</td>
                    <td className="px-5 py-3 text-gray-600">{fmt(r.created_at)}</td>
                  </tr>
                ))}
                {!stats?.recent.length && (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-gray-400">
                      لا توجد ملفات مصدرة بعد
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* العد اليومي */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm mb-8 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-200">
            <h2 className="font-bold text-gray-900">
              الإصدارات اليومية — آخر 14 يوماً
            </h2>
          </div>
          <div className="p-5 space-y-2">
            {stats?.daily.map((d) => {
              const max = Math.max(...(stats?.daily.map((x) => x.files) || [1]));
              return (
                <div key={d.day} className="flex items-center gap-3">
                  <span className="font-mono text-xs text-gray-500 w-24 shrink-0">
                    {d.day}
                  </span>
                  <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${Math.round((d.files / max) * 100)}%` }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-gray-800 w-14 text-left">
                    {d.files} ملف
                  </span>
                </div>
              );
            })}
            {!stats?.daily.length && (
              <p className="text-center text-gray-400 py-4">لا توجد إصدارات بعد</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
