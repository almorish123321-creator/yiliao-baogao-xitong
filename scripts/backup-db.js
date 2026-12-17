/**
 * نسخة احتياطية كاملة من قاعدة بيانات الإنتاج (DATABASE_URL من .env)
 * تنتج: download/backup-<date>/database-full.json  + restore-db.js جاهز
 */
const fs = require("fs");
const path = require("path");

const root = "/home/z/my-project";
const envPath = path.join(root, ".env");
const envText = fs.readFileSync(envPath, "utf8");
const m = envText.match(/^DATABASE_URL=(.*)$/m);
if (!m) { console.error("DATABASE_URL غير موجودة في .env"); process.exit(1); }
const dbUrl = m[1].trim().replace(/^["']|["']$/g, "");

const { Client } = require("pg");
const TABLES = ["users", "nationalities", "hospitals", "doctors", "sick_leaves"];
const outDir = path.join(root, "download", "backup-db-" + new Date().toISOString().slice(0, 10));

(async () => {
  const c = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const dump = { dumpedAt: new Date().toISOString(), source: "production", tables: {} };
  for (const t of TABLES) {
    try {
      const r = await c.query(`SELECT * FROM ${t} ORDER BY 1`);
      dump.tables[t] = r.rows;
      console.log(`${t}: ${r.rows.length} صف`);
    } catch (e) {
      console.log(`${t}: خطأ — ${String(e.message).slice(0, 80)}`);
      dump.tables[t] = null;
    }
  }
  await c.end();
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "database-full.json"), JSON.stringify(dump, null, 1));
  fs.copyFileSync(path.join(root, "schema.sql"), path.join(outDir, "schema.sql"));
  // سكربت استعادة جاهز: يقرأ JSON ويعيد الإدخال بمعاملات آمنة
  fs.writeFileSync(
    path.join(outDir, "restore-db.js"),
    `// الاستعادة: DATABASE_URL=... node restore-db.js database-full.json
const fs=require("fs");const {Client}=require("pg");
const f=process.argv[2]||"database-full.json";
const dump=JSON.parse(fs.readFileSync(f,"utf8"));
(async()=>{
 const c=new Client({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false}});
 await c.connect();
 for(const [t,rows] of Object.entries(dump.tables)){
   if(!rows||!rows.length)continue;
   let n=0;
   for(const row of rows){
     const cols=Object.keys(row);
     const vals=cols.map(k=>row[k]);
     const ph=cols.map((_,i)=>"$"+(i+1)).join(",");
     try{await c.query(\`INSERT INTO \${t} (\${cols.join(",")}) VALUES (\${ph}) ON CONFLICT DO NOTHING\`,vals);n++;}
     catch(e){console.log(t,"تخطي صف:",String(e.message).slice(0,60));}
   }
   console.log(\`\${t}: أُعيد إدخال \${n}/\${rows.length}\`);
 }
 await c.end();
})();`
  );
  console.log("تم الحفظ في:", outDir);
})().catch(e => { console.error("فشل:", String(e && e.stack || e && e.message || e).slice(0, 500)); process.exit(1); });
