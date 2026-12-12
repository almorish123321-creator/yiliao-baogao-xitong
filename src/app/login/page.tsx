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
  const [showPrices, setShowPrices] = useState(false);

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

        {/* زر أسعار الاشتراكات */}
        <button
          type="button"
          onClick={() => setShowPrices(!showPrices)}
          className="w-full mt-4 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-sm font-semibold py-2.5 transition-colors"
        >
          {showPrices ? "إخفاء الأسعار" : "معلومات وأسعار الاشتراكات"}
        </button>
        {showPrices && (
          <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
            <p className="font-bold text-gray-900 mb-2">أسعار الاشتراكات</p>
            <ul className="space-y-1.5">
              <li className="flex justify-between"><span>الاشتراك الشهري</span><span className="font-semibold text-gray-900">100 ريال</span></li>
              <li className="flex justify-between"><span>اشتراك شهرين</span><span className="font-semibold text-gray-900">150 ريال</span></li>
              <li className="flex justify-between"><span>اشتراك ثلاثة أشهر</span><span className="font-semibold text-gray-900">200 ريال</span></li>
              <li className="flex justify-between border-t border-gray-200 pt-1.5"><span>اشتراك 5 ملفات</span><span className="font-semibold text-gray-900">20 ريال</span></li>
              <li className="flex justify-between"><span>اشتراك 10 ملفات</span><span className="font-semibold text-gray-900">35 ريال</span></li>
            </ul>
            <p className="text-xs text-gray-400 mt-3 leading-5">
              اشتراكات الملفات بلا مدة زمنية — تُستهلك بعدد الملفات الصادرة،
              وإعادة طباعة ملف محفوظ لا تُحتسب.
            </p>
          </div>
        )}

        {/* زر الواتساب — لمن لا يملك كلمة سر (استخدام الرابط لأول مرة) */}
        <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-center">
          <p className="text-sm text-gray-700 leading-5 mb-2">
            لتفعيل الاشتراك والحصول على كلمة السر — الرجاء التواصل معنا
          </p>
          <a
            href="https://wa.me/967738473371"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "#075E54", backgroundColor: "#25D366" }}
            className="inline-flex items-center justify-center gap-2 rounded-lg hover:opacity-90 font-bold px-5 py-2.5 transition-colors"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
            </svg>
            تواصل واتساب
          </a>
        </div>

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
