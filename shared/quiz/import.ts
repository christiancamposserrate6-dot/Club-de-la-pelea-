// Parser de importación de preguntas en CSV o JSON (compartido cliente/servidor).
import type { Difficulty, QuestionType } from "./types";

export interface ParsedQuestion {
  categorySlug: string;
  categoryName: string;
  difficulty: Difficulty;
  type: QuestionType;
  prompt: string;
  correctAnswer: string;
  options: string[];
  explanation: string | null;
  source: string | null;
  imageUrl: string | null;
  multiplier: number;
  context: "bolivia" | "internacional" | null;
}

const CONTEXT_MAP: Record<string, "bolivia" | "internacional"> = {
  bolivia: "bolivia",
  bo: "bolivia",
  nacional: "bolivia",
  internacional: "internacional",
  int: "internacional",
  mundo: "internacional",
  world: "internacional",
};

export interface ParseResult {
  questions: ParsedQuestion[];
  errors: { row: number; message: string }[];
}

const DIFF_MAP: Record<string, Difficulty> = {
  facil: "facil",
  "fácil": "facil",
  easy: "facil",
  media: "media",
  medio: "media",
  medium: "media",
  dificil: "dificil",
  "difícil": "dificil",
  hard: "dificil",
  "muy dificil": "muy_dificil",
  "muy_difícil": "muy_dificil",
  "muy difícil": "muy_dificil",
  muy_dificil: "muy_dificil",
  "muy-dificil": "muy_dificil",
  very_hard: "muy_dificil",
  experto: "experto",
  expert: "experto",
};

const TYPE_MAP: Record<string, QuestionType> = {
  multiple: "multiple",
  "opcion multiple": "multiple",
  "opción múltiple": "multiple",
  mc: "multiple",
  vf: "verdadero_falso",
  "verdadero_falso": "verdadero_falso",
  "verdadero o falso": "verdadero_falso",
  verdadero_falso_: "verdadero_falso",
  abierta: "abierta",
  open: "abierta",
  visual: "visual",
};

export function slugifyCategory(name: string) {
  return name
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim());
}

const HEADER_ALIASES: Record<string, string> = {
  categoria: "category",
  "categoría": "category",
  category: "category",
  dificultad: "difficulty",
  difficulty: "difficulty",
  enunciado: "prompt",
  pregunta: "prompt",
  prompt: "prompt",
  question: "prompt",
  respuesta: "answer",
  respuesta_correcta: "answer",
  correcta: "answer",
  answer: "answer",
  correct: "answer",
  opciones: "options",
  alternatives: "options",
  alternativas: "options",
  options: "options",
  explicacion: "explanation",
  "explicación": "explanation",
  explanation: "explanation",
  fuente: "source",
  source: "source",
  tipo: "type",
  type: "type",
  multiplicador: "multiplier",
  multiplier: "multiplier",
  imagen: "imageUrl",
  image: "imageUrl",
  imageurl: "imageUrl",
  contexto: "context",
  context: "context",
  ambito: "context",
  "ámbito": "context",
};

function buildFromRecord(rec: Record<string, string>, row: number, res: ParseResult) {
  const catName = (rec.category ?? "").trim();
  const prompt = (rec.prompt ?? "").trim();
  const answer = (rec.answer ?? "").trim();
  const diff = DIFF_MAP[(rec.difficulty ?? "").trim().toLocaleLowerCase()];
  const rawType = (rec.type ?? "multiple").trim().toLocaleLowerCase();
  let options = (rec.options ?? "")
    .split("|")
    .map(s => s.trim())
    .filter(Boolean);
  let type = TYPE_MAP[rawType] ?? TYPE_MAP[rawType.replace(/\s+/g, " ")] ?? "multiple";
  if (type === "verdadero_falso" && options.length === 0) options = ["Verdadero", "Falso"];
  if (options.length >= 2 && !answer) {
    res.errors.push({ row, message: "Falta la respuesta correcta" });
    return;
  }
  if (!catName || !prompt || !answer) {
    res.errors.push({ row, message: "Faltan campos obligatorios (categoría, enunciado o respuesta)" });
    return;
  }
  if (!diff) {
    res.errors.push({ row, message: `Dificultad inválida: «${rec.difficulty ?? ""}» (usa facil, media, dificil, muy_dificil o experto)` });
    return;
  }
  if (type === "multiple" && options.length < 2) {
    res.errors.push({ row, message: "Opción múltiple requiere al menos 2 opciones (separadas con |)" });
    return;
  }
  if (type === "multiple" && !options.some(o => o.toLocaleLowerCase() === answer.toLocaleLowerCase())) {
    res.errors.push({ row, message: "La respuesta correcta debe ser una de las opciones" });
    return;
  }
  if (type === "verdadero_falso" && !/^(verdadero|falso)$/i.test(answer)) {
    res.errors.push({ row, message: "Verdadero/falso debe responder «Verdadero» o «Falso»" });
    return;
  }
  const rawCtx = (rec.context ?? "").trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let context: "bolivia" | "internacional" | null = rawCtx ? CONTEXT_MAP[rawCtx] ?? null : null;
  if (rawCtx && !context) {
    res.errors.push({ row, message: `Contexto inválido: «${rec.context}» (usa Bolivia o Internacional)` });
    return;
  }
  if (!context) context = "bolivia" === slugifyCategory(catName) ? "bolivia" : null;
  const mult = Math.max(1, Math.min(10, parseInt(rec.multiplier ?? "1", 10) || 1));
  res.questions.push({
    categorySlug: slugifyCategory(catName),
    categoryName: catName,
    difficulty: diff,
    type,
    prompt,
    correctAnswer: type === "verdadero_falso" ? (answer.toLowerCase() === "verdadero" ? "Verdadero" : "Falso") : answer,
    options: type === "multiple" || type === "verdadero_falso" ? options : [],
    explanation: rec.explanation?.trim() || null,
    source: rec.source?.trim() || null,
    imageUrl: rec.imageUrl?.trim() || null,
    multiplier: mult,
    context,
  });
}

export function parseImport(text: string, format: "auto" | "csv" | "json" = "auto"): ParseResult {
  const trimmed = text.trim();
  const res: ParseResult = { questions: [], errors: [] };
  if (!trimmed) return res;
  const isJson = format === "json" || (format === "auto" && (trimmed.startsWith("[") || trimmed.startsWith("{")));
  if (isJson) {
    try {
      const data = JSON.parse(trimmed);
      const list: unknown[] = Array.isArray(data) ? data : Array.isArray(data.questions) ? data.questions : [];
      if (list.length === 0) res.errors.push({ row: 0, message: "El JSON debe ser una lista de preguntas" });
      list.forEach((item, i) => {
        const o = item as Record<string, unknown>;
        const rec: Record<string, string> = {};
        for (const [k, v] of Object.entries(o ?? {})) {
          const key = HEADER_ALIASES[k.toLocaleLowerCase()] ?? HEADER_ALIASES[k];
          if (!key) continue;
          rec[key] = Array.isArray(v) ? v.join("|") : v === null || v === undefined ? "" : String(v);
        }
        buildFromRecord(rec, i + 1, res);
      });
    } catch (e) {
      res.errors.push({ row: 0, message: `JSON inválido: ${(e as Error).message}` });
    }
    return res;
  }
  const lines = trimmed.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) {
    res.errors.push({ row: 0, message: "El CSV necesita una fila de encabezados y al menos una pregunta" });
    return res;
  }
  const delimiter = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const headers = splitCsvLine(lines[0], delimiter).map(h => HEADER_ALIASES[h.toLocaleLowerCase()] ?? h.toLocaleLowerCase());
  if (!headers.includes("prompt") || !headers.includes("answer") || !headers.includes("category")) {
    res.errors.push({ row: 1, message: "Encabezados requeridos: categoria, dificultad, enunciado, respuesta, opciones, explicacion, fuente, tipo, multiplicador" });
    return res;
  }
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    const rec: Record<string, string> = {};
    headers.forEach((h, j) => (rec[h] = cells[j] ?? ""));
    buildFromRecord(rec, i + 1, res);
  }
  return res;
}
