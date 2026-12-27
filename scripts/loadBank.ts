/**
 * Consolida el banco verificado (/home/ubuntu/bank_build/verified/*.json), elimina duplicados,
 * baraja opciones y lo carga en la base de datos por paquetes de ~150 preguntas.
 * Uso: npx tsx scripts/loadBank.ts [--dry]
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import mysql from "mysql2/promise";

const VER = process.env.BANK_VERIFIED ?? "/home/ubuntu/bank_build/verified";
const DRY = process.argv.includes("--dry");
const PACKAGE = 150;

type Q = {
  category: string;
  difficulty: "facil" | "media" | "dificil" | "muy_dificil" | "experto";
  context: "bolivia" | "internacional";
  type: "multiple" | "verdadero_falso" | "abierta";
  prompt: string;
  correctAnswer: string;
  options: string[];
  explanation: string;
  source: string;
  verdict?: string;
  reviewStatus?: string;
  reviewNotes?: string;
};

const norm = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const tokens = (t: string) => new Set(norm(t).split(" ").filter(w => w.length > 3));
const jaccard = (a: Set<string>, b: Set<string>) => {
  let i = 0;
  a.forEach(x => { if (b.has(x)) i++; });
  return i / (a.size + b.size - i || 1);
};
const rnd = (seed: string) => {
  const h = crypto.createHash("sha256").update(seed).digest();
  return h.readUInt32BE(0) / 0xffffffff;
};

async function main() {
  const files = fs.existsSync(VER) ? fs.readdirSync(VER).filter(f => f.endsWith(".json")) : [];
  const rejected: Q[] = [];
  let fixed = 0;
  let pool: Q[] = [];
  for (const f of files.sort()) {
    const qs: Q[] = JSON.parse(fs.readFileSync(path.join(VER, f), "utf8"));
    for (const q of qs) {
      if (q.verdict === "reject") rejected.push(q);
      else {
        if (q.verdict === "fix") fixed++;
        pool.push(q);
      }
    }
  }
  // Validación estructural.
  const structural: Q[] = [];
  pool = pool.filter(q => {
    q.prompt = q.prompt.trim();
    q.options = (q.options ?? []).map(o => o.trim());
    if (q.type === "abierta") {
      if (!q.correctAnswer) return false;
      q.options = [];
      return true;
    }
    if (q.type === "verdadero_falso") q.options = ["Verdadero", "Falso"];
    const ci = q.options.findIndex(o => norm(o) === norm(q.correctAnswer));
    if (ci < 0 || new Set(q.options.map(norm)).size !== q.options.length || q.options.length !== 4) {
      structural.push(q);
      return false;
    }
    q.correctAnswer = q.options[ci];
    return true;
  });
  // Duplicados exactos y casi duplicados.
  const seen = new Map<string, Q>();
  const kept: Q[] = [];
  let dupExact = 0;
  let dupNear = 0;
  for (const q of pool.sort((a, b) => (a.category + a.difficulty).localeCompare(b.category + b.difficulty))) {
    const key = norm(q.prompt);
    if (seen.has(key)) { dupExact++; continue; }
    const toks = tokens(q.prompt);
    const near = kept.some(k => k.category === q.category && norm(k.correctAnswer) === norm(q.correctAnswer) && jaccard(tokens(k.prompt), toks) > 0.6);
    if (near) { dupNear++; continue; }
    seen.set(key, q);
    kept.push(q);
  }
  // La categoría Bolivia solo admite contexto Bolivia.
  for (const q of kept) if (q.category === "bolivia") q.context = "bolivia";
  // Tope de 12 por casilla respetando las cuotas de contexto de tasks.json (600 Bolivia / 900 internacional).
  const tasksFile = process.env.BANK_TASKS ?? "/home/ubuntu/bank_build/tasks.json";
  const quotas = new Map<string, number>();
  if (fs.existsSync(tasksFile)) {
    for (const t of JSON.parse(fs.readFileSync(tasksFile, "utf8")) as { slug: string; difficulty: string; bolivia: number }[]) {
      quotas.set(t.slug + "-" + t.difficulty, t.bolivia);
    }
  }
  const CAP = 12;
  const byCell = new Map<string, Q[]>();
  for (const q of kept) {
    const k = q.category + "-" + q.difficulty;
    byCell.set(k, [...(byCell.get(k) ?? []), q]);
  }
  const final: Q[] = [];
  let capped = 0;
  for (const [k, cell] of [...byCell.entries()].sort()) {
    if (cell.length <= CAP) { final.push(...cell); continue; }
    const bol = cell.filter(q => q.context === "bolivia");
    const intl = cell.filter(q => q.context === "internacional");
    const quota = quotas.has(k) ? quotas.get(k)! : Math.round((bol.length / cell.length) * CAP);
    const nb = Math.min(bol.length, quota, CAP);
    final.push(...bol.slice(0, nb), ...intl.slice(0, CAP - nb));
    capped += cell.length - CAP;
  }
  // Barajar opciones de forma determinista (por pregunta).
  for (const q of final) {
    if (q.options.length === 4) {
      const sorted = [...q.options].sort((a, b) => rnd(q.prompt + "|" + a) - rnd(q.prompt + "|" + b));
      q.options = sorted;
    }
  }
  const stats = new Map<string, number>();
  const report = { categories: {} as Record<string, Record<string, number>>, difficulty: {} as Record<string, number>, context: { bolivia: 0, internacional: 0 }, total: final.length };
  for (const q of final) {
    stats.set(q.category + "-" + q.difficulty, (stats.get(q.category + "-" + q.difficulty) ?? 0) + 1);
    report.categories[q.category] ??= {};
    report.categories[q.category][q.difficulty] = (report.categories[q.category][q.difficulty] ?? 0) + 1;
    report.difficulty[q.difficulty] = (report.difficulty[q.difficulty] ?? 0) + 1;
    report.context[q.context]++;
  }
  console.log(`archivos ${files.length} · aceptadas ${pool.length} · fijas ${fixed} · exactas ${dupExact} · casi ${dupNear} · estructura inválida ${structural.length} · rechazadas ${rejected.length} · cargables ${kept.length} · recortadas por tope ${capped} · finales ${final.length}`);
  const low = [...stats.entries()].filter(([, n]) => n < 12);
  console.log("celdas con menos de 12:", low.length, low.slice(0, 30));
  console.log(JSON.stringify({ ...report, exactas: dupExact, casi: dupNear, rechazadas: rejected.length, estructura: structural.length, fijadas: fixed }, null, 1));
  fs.writeFileSync("/home/ubuntu/bank_build/consolidated.json", JSON.stringify({ kept: final, rejected, structural, report: { ...report, exactas: dupExact, casi: dupNear, rechazadas: rejected.length, estructura: structural.length, fijadas: fixed } }, null, 1));
  if (DRY) return;

  const conn = await mysql.createConnection(process.env.DATABASE_URL!);
  const [cats] = await conn.query<any[]>("select id, slug from categories");
  const catId = new Map(cats.map(c => [c.slug, c.id]));
  const rows = final.map(q => {
    const hash = crypto.createHash("sha1").update(q.category + "|" + q.prompt).digest("hex").slice(0, 10);
    return {
      uid: `b-${hash}-${crypto.createHash("sha1").update(q.prompt).digest("hex").slice(0, 8)}`,
      categoryId: catId.get(q.category)!,
      difficulty: q.difficulty,
      type: q.type,
      prompt: q.prompt,
      correctAnswer: q.correctAnswer,
      options: JSON.stringify(q.options),
      explanation: q.explanation?.slice(0, 1000) || null,
      source: q.source?.slice(0, 500) || null,
      context: q.context,
      reviewStatus: q.reviewStatus ?? "verificada",
      reviewNotes: q.reviewNotes?.slice(0, 480) || null,
    };
  }).filter(r => r.categoryId);
  let pkg = 0;
  for (let i = 0; i < rows.length; i += PACKAGE) {
    pkg++;
    const batch = rows.slice(i, i + PACKAGE);
    const values = batch.map(r => [r.uid, r.categoryId, r.difficulty, r.type, r.prompt, r.correctAnswer, r.options, r.explanation, r.source, r.context, r.reviewStatus, r.reviewNotes, false, true, 1]);
    const [res]: any = await conn.query(
      `insert into questions (uid, categoryId, difficulty, type, prompt, correctAnswer, options, explanation, source, context, reviewStatus, reviewNotes, isDemo, active, multiplier)
       values ? on duplicate key update prompt=values(prompt), correctAnswer=values(correctAnswer), options=values(options), explanation=values(explanation),
       source=values(source), context=values(context), reviewStatus=values(reviewStatus), reviewNotes=values(reviewNotes), isDemo=false, active=true`,
      [values],
    );
    const uids = batch.map(r => r.uid);
    const [chk] = await conn.query<any[]>("select count(*) n, count(distinct prompt) p from questions where uid in (?) and isDemo=false", [uids]);
    console.log(`paquete ${pkg}: enviadas ${batch.length} · afectadas ${res.affectedRows} · en BD ${chk[0].n} (textos únicos ${chk[0].p})`);
    if (Number(chk[0].n) !== batch.length) throw new Error(`paquete ${pkg} incompleto`);
  }
  await conn.end();
  console.log("carga terminada");
}

main().catch(e => { console.error(e); process.exit(1); });
