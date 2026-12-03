// تشخيص فرق اليوم في التحويل الهجري — مقارنة متغيرات التقويم الإسلامي في Intl
const dates = ["2026-11-30", "2026-11-29", "2026-12-03", "2026-01-01", "2025-09-20"];

function fmt(cal, d) {
  const parts = new Intl.DateTimeFormat(`en-GB-u-ca-${cal}`, {
    day: "2-digit", month: "2-digit", year: "numeric",
  }).formatToParts(d);
  let day = "", month = "", year = "";
  for (const p of parts) {
    if (p.type === "day") day = p.value;
    if (p.type === "month") month = p.value;
    if (p.type === "year") year = p.value.replace(/\D/g, "");
  }
  return `${day}-${month}-${year}`;
}

for (const ds of dates) {
  const midday = new Date(`${ds}T12:00:00Z`); // نفس أسلوب الكود الحالي
  console.log(`\n=== ${ds} (T12:00Z) ===`);
  for (const cal of ["islamic", "islamic-civil", "islamic-tbla", "islamic-umalqura"]) {
    try {
      console.log(`  ${cal.padEnd(16)}: ${fmt(cal, midday)}`);
    } catch (e) {
      console.log(`  ${cal.padEnd(16)}: غير مدعوم`);
    }
  }
}
