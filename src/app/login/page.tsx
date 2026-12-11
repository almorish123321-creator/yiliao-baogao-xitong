"use client";

/**
 * /login — دخول المستخدمين بكلمة السر الصادرة من الأدمن.
 * كلمة واحدة = جهاز واحد، والفترة (شهر/شهرين/ثلاثة) تبدأ من أول دخول،
 * والجلسة تبقى مفتوحة حتى الانتهاء دون إعادة إدخال.
 */

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function getDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = window.localStorage.getItem("sld_device_id");
    if (!id) {
      id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem("sld_device_id", id);
    }
    return id;
  } catch {
    return "";
  }
}

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);

  // لو الجلسة قائمة أصلاً — انتقل مباشرة للوحة
  useEffect(() => {
    fetch("/api/access/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.authed) router.replace(search.get("next") || "/");
        else setChecking(false);
      })
      .catch(() => setChecking(false));
  }, [router, search]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/access/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, device_id: getDeviceId() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setError(data?.message || "تعذر الدخول — أعد المحاولة");
        return;
      }
      router.replace(search.get("next") || "/");
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <p className="text-gray-500">جارٍ التحقق…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4" dir="rtl">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-sm bg-white rounded-2xl shadow-lg border border-gray-200 p-6"
      >
        <h1 className="text-xl font-bold text-gray-900 mb-1">الدخول إلى لوحة الإدخال</h1>
        <p className="text-sm text-gray-500 mb-5">
          أدخل كلمة السر التي حصلت عليها من المسؤول
        </p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="كلمة السر"
          autoFocus
          className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 mb-3"
        />
        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password}
          className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-2.5 transition-colors"
        >
          {busy ? "جارٍ التحقق…" : "دخول"}
        </button>
        <p className="text-xs text-gray-400 mt-4 leading-5">
          الكلمة تعمل على جهاز واحد فقط، وتنتهي صلاحيتها بعد المدة المحددة
          (شهر أو شهرين أو ثلاثة أشهر من أول استخدام).
        </p>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-100">
          <p className="text-gray-500">جارٍ التحميل…</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
