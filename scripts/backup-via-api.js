/**
 * تفريغ كل سجلات sick_leaves من إنتاج Vercel عبر /api/inquire
 * باستخدام التقسيم بالرموز الشهرية GSL+YYMMDD (رمز 2612xx مثلاً)
 * الناتج: download/backup-db-<date>/production-records.json + keys-snapshot.json
 */
const fs = require("fs");
const path = require("path");
const BASE = "https://almoqeesehh.vercel.app";

async function search(q) {
  const r = await fetch(`${BASE}/api/inquire?limit=100&q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(`inquire ${q}: HTTP ${r.status}`);
  const j = await r.json();
  return j.records || [];
}

(async () => {
  const all = new Map();

  // 1) التقسيم بالأشهر: GSL+YYMM من 2601 حتى 2612 (السنة 2026 كاملة) + 25 السابقة
  const prefixes = [];
  for (const yy of ["26", "25"]) for (let mm = 1; mm <= 12; mm++) prefixes.push(`GSL${yy}${String(mm).padStart(2, "0")}`);

  for (const p of prefixes) {
    let rows = [];
    try { rows = await search(p); } catch (e) { console.log("خطأ", p, e.message); continue; }
    if (rows.length === 0) continue;
    for (const rec of rows) all.set(rec.gslCode || rec.id, rec);
    console.log(`${p}: ${rows.length} صف (المجموع ${all.size})`);
    // إن امتلأت الصفحة 100 نقسم على الأيام
    if (rows.length >= 100) {
      for (let dd = 1; dd <= 31; dd++) {
        const day = `${p}${String(dd).padStart(2, "0")}`;
        try {
          const drows = await search(day);
          for (const rec of drows) all.set(rec.gslCode || rec.id, rec);
          if (drows.length) console.log(`  ${day}: ${drows.length}`);
        } catch (_) {}
      }
    }
  }

  // 3) تمريرة إضافية: تقسيم بأرقام الهوية — وتنقيط تلقائي لأي استعلام مكتظ (≥100)
  const addRows = (rows, tag) => {
    let added = 0;
    for (const rec of rows) {
      const k = rec.gslCode || rec.identityNumber || rec.id;
      if (!all.has(k)) { all.set(k, rec); added++; }
      else if (!rec.gslCode && all.get(k).gslCode) all.set(k, rec);
    }
    if (rows.length) console.log(`${tag}: ${rows.length} صف (+${added} جديدة، المجموع ${all.size})`);
    return rows.length >= 100;
  };
  const digSearch = async (prefix, depth) => {
    let capped = false;
    try { capped = addRows(await search(prefix), " ".repeat(depth) + `هوية ${prefix}`); } catch (_) { return; }
    if (capped && depth < 4) for (const d of "0123456789") await digSearch(prefix + d, depth + 1);
  };
  for (let p = 10; p <= 29; p++) await digSearch(String(p), 0);
  // 4) إن ما زال ناقصاً: تقسيم بأشهر التاريخ (dateFrom 26-01 .. 26-12) عبر حرف الاسم الأول الشائع
  // 5) تقسيم ببادئات أسماء عربية شائعة
  const nameQs = ["محمد م", "محمد ع", "محمد ا", "محمد س", "محمد ف", "محمد خ", "محمد ح", "محمد ن",
    "احمد", "أحمد", "عبد", "فهد", "خالد", "سلطان", "سعود", "نواف", "بندر", "ماجد"];
  for (const nq of nameQs) {
    try { addRows(await search(nq), `اسم ${nq}`); } catch (_) {}
  }

  // 6) لقطة المفاتيح من لوحة الأدمن (بدون كلمات — غير قابلة للاستعادة أصلاً)
  let keys = null;
  try {
    const login = await fetch(`${BASE}/api/admin/login`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: "2000" }),
    });
    const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
    const kr = await fetch(`${BASE}/api/admin/keys`, { headers: { Cookie: cookie } });
    keys = (await kr.json()).keys;
  } catch (e) { console.log("لقطة المفاتيح فشلت:", e.message); }

  const outDir = path.join("/home/z/my-project/download", "backup-db-" + new Date().toISOString().slice(0, 10));
  fs.mkdirSync(outDir, { recursive: true });
  const records = [...all.values()];
  fs.writeFileSync(path.join(outDir, "production-records.json"), JSON.stringify({ dumpedAt: new Date().toISOString(), source: BASE, count: records.length, records }, null, 1));
  fs.writeFileSync(path.join(outDir, "keys-snapshot.json"), JSON.stringify({ dumpedAt: new Date().toISOString(), keys }, null, 1));
  console.log(`\nالإجمالي المستخرج: ${records.length} سجل → ${outDir}`);
  console.log(`المفاتيح: ${keys ? keys.length : 0}`);
})().catch(e => { console.error("فشل:", e.message); process.exit(1); });
